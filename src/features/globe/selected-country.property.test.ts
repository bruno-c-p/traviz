import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createSelectionStore } from "@/features/globe/selected-country";

type Action =
  | { readonly kind: "select"; readonly code: string }
  | { readonly kind: "search"; readonly code: string }
  | { readonly kind: "take" }
  | { readonly kind: "close" };

const codeArbitrary = fc.constantFrom("FRA", "UNK", "JPN");

const actionArbitrary: fc.Arbitrary<Action> = fc.oneof(
  codeArbitrary.map((code) => ({ kind: "select" as const, code })),
  codeArbitrary.map((code) => ({ kind: "search" as const, code })),
  fc.constant({ kind: "take" as const }),
  fc.constant({ kind: "close" as const }),
);

describe("dc1a4fa: a search made before the globe is ready flies exactly once", () => {
  test("each search's fly is handed out once, and a later pick or close drops it", () => {
    fc.assert(
      fc.property(fc.array(actionArbitrary, { maxLength: 30 }), (actions) => {
        const store = createSelectionStore();
        let pendingFly: string | null = null;

        for (const action of actions) {
          const state = store.getState();

          if (action.kind === "select") {
            state.select(action.code);
            pendingFly = null;
          }

          if (action.kind === "search") {
            state.selectAndFly(action.code);
            pendingFly = action.code;
          }

          if (action.kind === "close") {
            state.clearSelection();
            pendingFly = null;
          }

          if (action.kind === "take") {
            expect(state.takePendingFly()).toBe(pendingFly);
            pendingFly = null;
          }
        }

        expect(store.getState().takePendingFly()).toBe(pendingFly);
        expect(store.getState().takePendingFly()).toBeNull();
      }),
    );
  });
});
