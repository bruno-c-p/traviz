import { describe, expect, test } from "bun:test";
import type { Marks } from "@/features/marks/colors";
import { createMarksOwner, type MarksOwner } from "@/features/marks/marks-owner";
import {
  applyChange,
  visibleMarks,
  type MarkChange,
  type MarkChangeResult,
  type MarksSnapshot,
  type MarksSyncState,
} from "@/features/marks/marks-sync";
import { seededRandom, type SeededRandom } from "@/shared/testing/seeded-random";

const OWNER = "user_a";
const FIRST_MARKS: Marks = { DEU: "visited" };
const MAX_TAPS = 4;
const RUNS = Number(process.env.MODEL_RUNS ?? 4000);

const TAPS: readonly MarkChange[] = [
  { kind: "set", code: "DEU", state: "want" },
  { kind: "set", code: "DEU", state: "visited" },
  { kind: "clear", code: "DEU" },
  { kind: "set", code: "FRA", state: "visited" },
  { kind: "reset" },
];

type ApplyCall = {
  readonly change: MarkChange;
  readonly resolve: (result: MarkChangeResult) => void;
  readonly reject: (cause: unknown) => void;
  stage: "arrived" | "answered" | "done";
  result: MarkChangeResult | null;
};

type ReadCall = {
  readonly resolve: (snapshot: MarksSnapshot) => void;
  readonly reject: (cause: unknown) => void;
  stage: "arrived" | "answered" | "done";
  snapshot: MarksSnapshot | null;
};

type World = {
  readonly owner: MarksOwner;
  readonly applyCalls: ApplyCall[];
  readonly readCalls: ReadCall[];
  readonly deadlines: { readonly expire: () => void; fired: boolean }[];
  server: Marks;
  taps: number;
  firstSnapshotDelivered: boolean;
  readonly trace: string[];
};

type Step = { readonly label: string; readonly run: () => void };

const settleMicrotasks = async () => {
  for (let turn = 0; turn < 12; turn += 1) await Promise.resolve();
};

function createWorld(): World {
  const applyCalls: ApplyCall[] = [];
  const readCalls: ReadCall[] = [];
  const deadlines: World["deadlines"] = [];

  const owner = createMarksOwner(
    {
      applyMarkChange: (_expectedOwnerId, change) =>
        new Promise((resolve, reject) => {
          applyCalls.push({ change, resolve, reject, stage: "arrived", result: null });
        }),
      readMarks: () =>
        new Promise((resolve, reject) => {
          readCalls.push({ resolve, reject, stage: "arrived", snapshot: null });
        }),
    },
    (onExpired) => {
      deadlines.push({ expire: onExpired, fired: false });
    },
  );

  owner.startSession(OWNER);

  return {
    owner,
    applyCalls,
    readCalls,
    deadlines,
    server: FIRST_MARKS,
    taps: 0,
    firstSnapshotDelivered: false,
    trace: [],
  };
}

function applySteps(world: World): Step[] {
  return world.applyCalls.flatMap((call, index): Step[] => {
    if (call.stage === "arrived") {
      return [
        {
          label: `server saves change ${index}`,
          run: () => {
            world.server = applyChange(world.server, call.change);
            call.result = { ok: true };
            call.stage = "answered";
          },
        },
        {
          label: `server refuses change ${index}`,
          run: () => {
            call.result = { ok: false, reason: "rejected" };
            call.stage = "answered";
          },
        },
        {
          label: `change ${index} is lost before the server`,
          run: () => {
            call.stage = "done";
            call.reject(new Error("offline"));
          },
        },
      ];
    }

    if (call.stage === "answered" && call.result !== null) {
      const { result } = call;

      return [
        {
          label: `reply ${index} arrives`,
          run: () => {
            call.stage = "done";
            call.resolve(result);
          },
        },
        {
          label: `reply ${index} is lost after the server answered`,
          run: () => {
            call.stage = "done";
            call.reject(new Error("connection reset"));
          },
        },
      ];
    }

    return [];
  });
}

function readSteps(world: World): Step[] {
  return world.readCalls.flatMap((call, index): Step[] => {
    if (call.stage === "arrived") {
      return [
        {
          label: `server reads snapshot ${index}`,
          run: () => {
            call.snapshot = { ok: true, ownerId: OWNER, marks: world.server };
            call.stage = "answered";
          },
        },
        {
          label: `server refuses snapshot ${index}`,
          run: () => {
            call.snapshot = { ok: false, ownerId: OWNER };
            call.stage = "answered";
          },
        },
        {
          label: `snapshot ${index} is lost`,
          run: () => {
            call.stage = "done";
            call.reject(new Error("offline"));
          },
        },
      ];
    }

    if (call.stage === "answered" && call.snapshot !== null) {
      const { snapshot } = call;

      return [
        {
          label: `snapshot ${index} arrives`,
          run: () => {
            call.stage = "done";
            call.resolve(snapshot);
          },
        },
      ];
    }

    return [];
  });
}

function steps(world: World, isQuiescing: boolean): Step[] {
  const tapSteps: Step[] =
    isQuiescing || world.taps >= MAX_TAPS
      ? []
      : TAPS.map((change) => ({
          label: `tap ${JSON.stringify(change)}`,
          run: () => {
            world.taps += 1;
            world.owner.requestChange(change);
          },
        }));

  const firstSnapshot: Step[] = world.firstSnapshotDelivered
    ? []
    : [
        {
          label: "page snapshot arrives",
          run: () => {
            world.firstSnapshotDelivered = true;
            world.owner.receiveSnapshot({ ok: true, ownerId: OWNER, marks: FIRST_MARKS });
          },
        },
      ];

  const deadlineSteps: Step[] = isQuiescing
    ? []
    : world.deadlines.flatMap((deadline, index) =>
        deadline.fired
          ? []
          : [
              {
                label: `deadline ${index} expires`,
                run: () => {
                  deadline.fired = true;
                  deadline.expire();
                },
              },
            ],
      );

  const network = isQuiescing
    ? [...applySteps(world), ...readSteps(world)].filter((step) => !step.label.includes("lost"))
    : [...applySteps(world), ...readSteps(world)];

  return [
    ...tapSteps,
    ...firstSnapshot,
    ...deadlineSteps,
    ...(isQuiescing ? network.filter((step) => !step.label.includes("refuses")) : network),
  ];
}

function queuePhases(state: MarksSyncState): string {
  const letters = { saved: "S", sending: "X", waiting: "W" } as const;

  return state.pending.map((entry) => letters[entry.phase]).join("");
}

function checkSafety(world: World) {
  const state = world.owner.getState();
  const ids = state.pending.map((entry) => entry.id);
  const unanswered = world.applyCalls.filter((call) => call.stage !== "done").length;

  return [
    /^S*X?W*$/.test(queuePhases(state)),
    ids.every((id, index) => index === 0 || id > (ids[index - 1] ?? 0)),
    unanswered <= 1,
    state.pending.filter((entry) => entry.phase === "sending").length <= unanswered,
  ];
}

async function runOnce(random: SeededRandom): Promise<World> {
  const world = createWorld();

  for (let move = 0; move < 30; move += 1) {
    const choices = steps(world, false);

    if (choices.length === 0) break;

    const step = random.pick(choices);
    world.trace.push(step.label);
    step.run();
    await settleMicrotasks();

    if (!checkSafety(world).every(Boolean)) return world;
  }

  for (let choices = steps(world, true); choices.length > 0; choices = steps(world, true)) {
    const step = random.pick(choices);
    world.trace.push(`(settling) ${step.label}`);
    step.run();
    await settleMicrotasks();
  }

  return world;
}

function sortedMarks(marks: Marks): [string, string][] {
  return Object.entries(marks).sort(([left], [right]) => left.localeCompare(right));
}

function verdict(world: World) {
  const state = world.owner.getState();
  const shown = sortedMarks(visibleMarks(state));
  const server = sortedMarks(world.server);

  return {
    trace: world.trace,
    queueIsWellFormed: checkSafety(world).every(Boolean),
    unsavedChanges: state.pending.filter((entry) => entry.phase !== "saved").length,
    screenMatchesServerOrWarns:
      JSON.stringify(shown) === JSON.stringify(server) ||
      state.problems.some((problem) => problem.scope === "snapshot"),
  };
}

describe("the marks owner, explored over random interleavings of taps, replies, reads and deadlines", () => {
  test("keeps its queue well formed, and once the network settles shows the server's marks or says it could not load them", async () => {
    const random = seededRandom(20261204);

    for (let run = 0; run < RUNS; run += 1) {
      const world = await runOnce(random);

      expect(verdict(world)).toEqual({
        trace: world.trace,
        queueIsWellFormed: true,
        unsavedChanges: 0,
        screenMatchesServerOrWarns: true,
      });
    }
  }, 120_000);
});
