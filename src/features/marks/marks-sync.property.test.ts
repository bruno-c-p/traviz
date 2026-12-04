import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import type { CountryState } from "@/features/marks/colors";
import {
  changeScope,
  INITIAL_MARKS_SYNC_STATE,
  reduceMarksSync,
  type MarkChange,
  type MarkChangeFailure,
  type MarksSyncEvent,
  type MarksSyncState,
} from "@/features/marks/marks-sync";

const CODES = ["DEU", "FRA", "ITA"] as const;
const STATES: readonly CountryState[] = ["visited", "want", "not_interested"];

const FAILURES: readonly MarkChangeFailure[] = [
  "signed-out",
  "other-account",
  "rejected",
  "unavailable",
];

const changeArbitrary: fc.Arbitrary<MarkChange> = fc.oneof(
  fc.record({
    kind: fc.constant("set" as const),
    code: fc.constantFrom(...CODES),
    state: fc.constantFrom(...STATES),
  }),
  fc.record({ kind: fc.constant("clear" as const), code: fc.constantFrom(...CODES) }),
  fc.constant({ kind: "reset" as const }),
);

const eventArbitrary: fc.Arbitrary<MarksSyncEvent> = fc.oneof(
  changeArbitrary.map((change) => ({ type: "change-requested" as const, change })),
  fc.integer({ min: 1, max: 12 }).map((id) => ({ type: "change-sent" as const, id })),
  fc
    .tuple(fc.integer({ min: 1, max: 12 }), fc.option(fc.constantFrom(...FAILURES)))
    .map(([id, failure]) => ({
      type: "change-settled" as const,
      id,
      result: failure === null ? { ok: true as const } : { ok: false as const, reason: failure },
    })),
  fc.constant({
    type: "snapshot-received" as const,
    snapshot: { ok: false as const, ownerId: "user_a" },
  }),
  fc.constant({
    type: "snapshot-received" as const,
    snapshot: { ok: true as const, ownerId: "user_a", marks: {} },
  }),
);

const stateArbitrary: fc.Arbitrary<MarksSyncState> = fc
  .array(eventArbitrary, { maxLength: 30 })
  .map((events) =>
    events.reduce(
      reduceMarksSync,
      reduceMarksSync(INITIAL_MARKS_SYNC_STATE, { type: "session-started", ownerId: "user_a" }),
    ),
  );

function sendOldest(state: MarksSyncState): MarksSyncState {
  const oldest = state.pending.find((entry) => entry.phase !== "saved");

  return oldest ? reduceMarksSync(state, { type: "change-sent", id: oldest.id }) : state;
}

describe("F5.1: a reply only touches the problem of its own country", () => {
  test("a saved change keeps every other country's problem", () => {
    fc.assert(
      fc.property(stateArbitrary, changeArbitrary, (reached, change) => {
        const requested = reduceMarksSync(reached, { type: "change-requested", change });
        const sending = sendOldest(requested);
        const entry = sending.pending.find((candidate) => candidate.phase === "sending");

        fc.pre(entry !== undefined);

        const settled = reduceMarksSync(sending, {
          type: "change-settled",
          id: entry?.id ?? 0,
          result: { ok: true },
        });

        const scope = entry ? changeScope(entry.change) : "";

        const kept = (problem: { scope: string }) =>
          scope === "all-marks" ? problem.scope === "snapshot" : problem.scope !== scope;

        expect(settled.problems).toEqual(sending.problems.filter(kept));
      }),
    );
  });

  test("a failed change adds exactly one problem, for its own scope", () => {
    fc.assert(
      fc.property(
        stateArbitrary,
        changeArbitrary,
        fc.constantFrom(...FAILURES),
        (reached, change, reason) => {
          const sending = sendOldest(
            reduceMarksSync(reached, { type: "change-requested", change }),
          );

          const entry = sending.pending.find((candidate) => candidate.phase === "sending");

          fc.pre(entry !== undefined);

          const scope = entry ? changeScope(entry.change) : "";

          const settled = reduceMarksSync(sending, {
            type: "change-settled",
            id: entry?.id ?? 0,
            result: { ok: false, reason },
          });

          expect(settled.problems).toEqual([
            ...sending.problems.filter((problem) => problem.scope !== scope),
            { scope, reason },
          ]);
        },
      ),
    );
  });
});
