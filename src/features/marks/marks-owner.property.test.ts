import { describe, expect, test } from "bun:test";
import { isDeepStrictEqual } from "node:util";
import fc from "fast-check";
import type { CountryState, Marks } from "@/features/marks/colors";
import { createMarksOwner, type MarksOwner } from "@/features/marks/marks-owner";
import {
  applyChange,
  visibleMarks,
  type MarkChange,
  type MarkChangeResult,
  type MarksSnapshot,
} from "@/features/marks/marks-sync";

const OWNERS = ["user_a", "user_b"] as const;
const CODES = ["DEU", "FRA"] as const;
const STATES: readonly CountryState[] = ["visited", "want", "not_interested"];

type Owner = (typeof OWNERS)[number];

type WriteOutcome = "saved" | "unavailable" | "rejected" | "thrown";

type Command =
  | { readonly kind: "tap"; readonly change: MarkChange }
  | { readonly kind: "answer"; readonly outcome: WriteOutcome }
  | { readonly kind: "expire" }
  | { readonly kind: "answer-read"; readonly pick: number; readonly outcome: "fresh" | "failed" }
  | { readonly kind: "deliver-page-snapshot" }
  | { readonly kind: "switch-account"; readonly owner: Owner; readonly lastWrite: WriteOutcome };

type ApplyCall = {
  readonly index: number;
  readonly expectedOwnerId: string;
  readonly change: MarkChange;
  readonly resolve: (result: MarkChangeResult) => void;
  readonly reject: (cause: unknown) => void;
};

type ReadCall = {
  readonly expectedOwnerId: string;
  readonly marksWhenRead: Marks;
  readonly resolve: (snapshot: MarksSnapshot) => void;
  readonly reject: (cause: unknown) => void;
};

const changeArbitrary: fc.Arbitrary<MarkChange> = fc.oneof(
  fc.record({
    kind: fc.constant("set" as const),
    code: fc.constantFrom(...CODES),
    state: fc.constantFrom(...STATES),
  }),
  fc.record({ kind: fc.constant("clear" as const), code: fc.constantFrom(...CODES) }),
  fc.constant({ kind: "reset" as const }),
);

const marksArbitrary: fc.Arbitrary<Marks> = fc.dictionary(
  fc.constantFrom(...CODES),
  fc.constantFrom(...STATES),
);

const writeOutcomeArbitrary: fc.Arbitrary<WriteOutcome> = fc.constantFrom(
  "saved",
  "unavailable",
  "rejected",
  "thrown",
);

const commandArbitrary: fc.Arbitrary<Command> = fc.oneof(
  { weight: 4, arbitrary: changeArbitrary.map((change) => ({ kind: "tap" as const, change })) },
  {
    weight: 3,
    arbitrary: writeOutcomeArbitrary.map((outcome) => ({ kind: "answer" as const, outcome })),
  },
  { weight: 3, arbitrary: fc.constant({ kind: "expire" as const }) },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.nat(), fc.constantFrom("fresh", "failed"))
      .map(([pick, outcome]) => ({ kind: "answer-read" as const, pick, outcome })),
  },
  { weight: 1, arbitrary: fc.constant({ kind: "deliver-page-snapshot" as const }) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(fc.constantFrom(...OWNERS), writeOutcomeArbitrary)
      .map(([owner, lastWrite]) => ({ kind: "switch-account" as const, owner, lastWrite })),
  },
);

const settle = async () => {
  for (let tick = 0; tick < 20; tick += 1) await Promise.resolve();
};

function takeAt<T>(items: T[], pick: number): T | undefined {
  if (items.length === 0) return undefined;

  return items.splice(pick % items.length, 1)[0];
}

function createWorld(initialServer: Readonly<Record<Owner, Marks>>) {
  const server = new Map<string, Marks>(Object.entries(initialServer));
  const applyCalls: ApplyCall[] = [];
  const readCalls: ReadCall[] = [];
  const deadlines: { readonly expire: () => void; readonly callIndex: number }[] = [];
  const answeredCalls = new Set<number>();
  const stuckAfterDeadline: string[] = [];
  const outOfStepWhenQuiet: string[] = [];
  let createdCalls = 0;
  const requesters = new Map<MarkChange, string>();
  const misdirected: string[] = [];
  let signedIn: Owner = OWNERS[0];
  let pageSnapshot: MarksSnapshot | null = null;
  let mostInFlight = 0;

  const serverMarks = (ownerId: string) => server.get(ownerId) ?? {};

  const owner: MarksOwner = createMarksOwner(
    {
      applyMarkChange: (expectedOwnerId, change) => {
        if (requesters.get(change) !== expectedOwnerId) {
          misdirected.push(`${requesters.get(change) ?? "?"} -> ${expectedOwnerId}`);
        }

        const index = createdCalls;

        createdCalls += 1;

        return new Promise((resolve, reject) => {
          applyCalls.push({ index, expectedOwnerId, change, resolve, reject });
          mostInFlight = Math.max(mostInFlight, applyCalls.length);
        });
      },
      readMarks: (expectedOwnerId) =>
        new Promise((resolve, reject) => {
          readCalls.push({
            expectedOwnerId,
            marksWhenRead: serverMarks(expectedOwnerId),
            resolve,
            reject,
          });
        }),
    },
    (onExpired) => {
      deadlines.push({ expire: onExpired, callIndex: createdCalls });
    },
  );

  const openSession = (ownerId: Owner) => {
    signedIn = ownerId;
    pageSnapshot = { ok: true, ownerId, marks: serverMarks(ownerId) };
    owner.startSession(ownerId);
  };

  const answerApply = (call: ApplyCall, outcome: WriteOutcome) => {
    answeredCalls.add(call.index);

    if (outcome === "thrown") return call.reject(new Error("network down"));

    if (outcome !== "saved") return call.resolve({ ok: false, reason: outcome });

    if (call.expectedOwnerId !== signedIn) {
      return call.resolve({ ok: false, reason: "other-account" });
    }

    server.set(call.expectedOwnerId, applyChange(serverMarks(call.expectedOwnerId), call.change));

    return call.resolve({ ok: true });
  };

  const answerRead = (call: ReadCall, outcome: "fresh" | "failed") => {
    if (outcome === "failed") return call.reject(new Error("read failed"));

    return call.resolve({
      ok: true,
      ownerId: call.expectedOwnerId,
      marks: call.marksWhenRead,
    });
  };

  const tap = (change: MarkChange) => {
    requesters.set(change, owner.getState().ownerId ?? "nobody");
    owner.requestChange(change);
  };

  const answerOldest = (outcome: WriteOutcome) => {
    const call = applyCalls.shift();

    if (call) answerApply(call, outcome);
  };

  const expireAll = () => {
    for (const deadline of deadlines.splice(0)) {
      deadline.expire();

      const isStillSending = owner.getState().pending.some((entry) => entry.phase === "sending");

      if (!answeredCalls.has(deadline.callIndex) && isStillSending) {
        stuckAfterDeadline.push(JSON.stringify(owner.getState().pending));
      }
    }
  };

  const answerReadAt = (pick: number, outcome: "fresh" | "failed") => {
    const call = takeAt(readCalls, pick);

    if (call) answerRead(call, outcome);
  };

  const deliverPageSnapshot = () => {
    if (pageSnapshot) owner.receiveSnapshot(pageSnapshot);

    pageSnapshot = null;
  };

  const switchAccount = async (nextOwner: Owner, lastWrite: WriteOutcome) => {
    owner.endSession();
    answerOldest(lastWrite);
    await settle();
    openSession(nextOwner);
  };

  const perform = (command: Command) => {
    switch (command.kind) {
      case "tap":
        return tap(command.change);
      case "answer":
        return answerOldest(command.outcome);
      case "expire":
        return expireAll();
      case "answer-read":
        return answerReadAt(command.pick, command.outcome);
      case "deliver-page-snapshot":
        return deliverPageSnapshot();
      case "switch-account":
        return switchAccount(command.owner, command.lastWrite);
    }
  };

  const checkQuietState = () => {
    const isQuiet =
      pageSnapshot === null &&
      applyCalls.length === 0 &&
      owner.getState().pending.every((entry) => entry.phase === "saved");

    if (isQuiet && !isDeepStrictEqual(visibleMarks(owner.getState()), serverMarks(signedIn))) {
      outOfStepWhenQuiet.push(JSON.stringify(visibleMarks(owner.getState())));
    }
  };

  const run = async (command: Command) => {
    await perform(command);
    await settle();
    checkQuietState();
  };

  const drain = async () => {
    for (let round = 0; round < 200; round += 1) {
      if (pageSnapshot) {
        await run({ kind: "deliver-page-snapshot" });
      } else if (applyCalls.length > 0) {
        await run({ kind: "answer", outcome: "saved" });
      } else if (readCalls.length > 0) {
        await run({ kind: "answer-read", pick: 0, outcome: "fresh" });
      } else {
        return;
      }
    }
  };

  return {
    owner,
    openSession,
    run,
    drain,
    signedIn: () => signedIn,
    serverMarks,
    misdirected: () => misdirected,
    stuckAfterDeadline: () => stuckAfterDeadline,
    outOfStepWhenQuiet: () => outOfStepWhenQuiet,
    mostInFlight: () => mostInFlight,
  };
}

const scenario = fc.record({
  server: fc.record({ user_a: marksArbitrary, user_b: marksArbitrary }),
  commands: fc.array(commandArbitrary, { maxLength: 60, size: "max" }),
});

describe("marks owner under any interleaving of taps, replies, deadlines and reads", () => {
  test("shows exactly the signed-in account's saved marks once every request settles", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ server, commands }) => {
        const world = createWorld(server);

        world.openSession(OWNERS[0]);

        for (const command of commands) await world.run(command);

        await world.drain();

        expect(world.owner.getState().ownerId).toBe(world.signedIn());
        expect(visibleMarks(world.owner.getState())).toEqual(world.serverMarks(world.signedIn()));
      }),
      { numRuns: 1000 },
    );
  });

  test("matches the server whenever nothing is unsaved or on the wire", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ server, commands }) => {
        const world = createWorld(server);

        world.openSession(OWNERS[0]);

        for (const command of commands) await world.run(command);

        expect(world.outOfStepWhenQuiet()).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  });

  test("never sends a change for an account other than the one it was made in", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ server, commands }) => {
        const world = createWorld(server);

        world.openSession(OWNERS[0]);

        for (const command of commands) await world.run(command);

        await world.drain();

        expect(world.misdirected()).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  });

  test("keeps at most one change on the wire", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ server, commands }) => {
        const world = createWorld(server);

        world.openSession(OWNERS[0]);

        for (const command of commands) await world.run(command);

        await world.drain();

        expect(world.mostInFlight()).toBeLessThanOrEqual(1);
      }),
      { numRuns: 1000 },
    );
  });

  test("rolls a change back when its deadline passes without a reply", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ server, commands }) => {
        const world = createWorld(server);

        world.openSession(OWNERS[0]);

        for (const command of commands) await world.run(command);

        expect(world.stuckAfterDeadline()).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  });
});
