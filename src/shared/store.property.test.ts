import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { createStore } from "@/shared/store";

type Tally = { readonly step: number; readonly count: number };

type ListenerRule = {
  readonly updatesWhenCountModulo: number;
  readonly throwsWhenCountModulo: number;
};

const COUNT_LIMIT = 40;

const ruleArbitrary: fc.Arbitrary<ListenerRule> = fc.record({
  updatesWhenCountModulo: fc.integer({ min: 2, max: 5 }),
  throwsWhenCountModulo: fc.integer({ min: 2, max: 7 }),
});

const nextTally = (count: number) => (state: Tally) => ({ step: state.step + 1, count });

describe("29cab10 and 8fb74c8: a store update is never lost or heard out of order", () => {
  test("each listener hears every state in order, except those a listener before it threw on", () => {
    fc.assert(
      fc.property(
        fc.array(ruleArbitrary, { minLength: 1, maxLength: 4 }),
        fc.array(fc.integer({ min: 0, max: COUNT_LIMIT }), { minLength: 1, maxLength: 6 }),
        (rules, outsideCounts) => {
          const store = createStore<Tally>(() => ({ step: 0, count: 0 }));
          const heardSteps: number[][] = rules.map(() => []);
          const thrownOnSteps = new Set<number>();
          const throwerIndexBySteps = new Map<number, number>();
          let throwing = true;

          rules.forEach((rule, index) => {
            store.subscribe((state, previousState) => {
              expect(previousState.step).toBe(state.step - 1);
              heardSteps[index]?.push(state.step);

              const isLatest = store.getState().step === state.step;

              if (
                isLatest &&
                state.count < COUNT_LIMIT &&
                state.count % rule.updatesWhenCountModulo === 0
              )
                store.setState(nextTally(state.count + 1));

              if (throwing && state.count % rule.throwsWhenCountModulo === 0) {
                thrownOnSteps.add(state.step);
                throwerIndexBySteps.set(state.step, index);
                throw new Error("listener failed");
              }
            });
          });

          for (const count of outsideCounts) {
            const throwsBefore = thrownOnSteps.size;

            const threw = (() => {
              try {
                store.setState(nextTally(count));

                return false;
              } catch {
                return true;
              }
            })();

            expect(threw).toBe(thrownOnSteps.size > throwsBefore);
          }

          throwing = false;
          store.setState(nextTally(COUNT_LIMIT + 1));

          const finalStep = store.getState().step;

          heardSteps.forEach((steps, index) => {
            const expected = Array.from({ length: finalStep }, (_, offset) => offset + 1).filter(
              (step) => !thrownOnSteps.has(step) || (throwerIndexBySteps.get(step) ?? 0) >= index,
            );

            expect(steps).toEqual(expected);
          });
        },
      ),
    );
  });
});
