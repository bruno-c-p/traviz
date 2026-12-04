import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { afterExit, EXIT_TIMEOUT_MS } from "@/features/globe/sheet-exit";

type Finish = { readonly how: "finishes" | "cancels" | "never"; readonly atMs: number };

const finishArbitrary: fc.Arbitrary<Finish> = fc.record({
  how: fc.constantFrom("finishes", "cancels", "never"),
  atMs: fc.integer({ min: 0, max: 2 * EXIT_TIMEOUT_MS }),
});

const settle = async () => {
  for (let tick = 0; tick < 5; tick += 1) await Promise.resolve();
};

describe("d8ad8af: a closing sheet always lets go of the screen", () => {
  test("the selection clears exactly once, by the timeout at the latest", async () => {
    await fc.assert(
      fc.asyncProperty(finishArbitrary, async ({ how, atMs }) => {
        const timers = new Map<number, { at: number; callback: () => void }>();
        const endedAt: number[] = [];
        let now = 0;
        let nextTimer = 1;
        let finish = () => {};
        let cancel: (cause: Error) => void = () => {};

        const finished = new Promise<void>((resolve, reject) => {
          finish = resolve;
          cancel = reject;
        });

        afterExit(
          finished,
          {
            setTimeout: (callback, delayMs) => {
              timers.set(nextTimer, { at: now + delayMs, callback });
              nextTimer += 1;

              return nextTimer - 1;
            },
            clearTimeout: (timerId) => {
              timers.delete(timerId);
            },
          },
          () => endedAt.push(now),
        );

        for (now = 0; now <= 3 * EXIT_TIMEOUT_MS; now += 1) {
          if (now === atMs && how === "finishes") finish();

          if (now === atMs && how === "cancels") cancel(new Error("cancelled"));

          for (const [timerId, timer] of timers) {
            if (timer.at <= now) {
              timers.delete(timerId);
              timer.callback();
            }
          }

          await settle();
        }

        const expectedAt = how === "never" ? EXIT_TIMEOUT_MS : Math.min(atMs, EXIT_TIMEOUT_MS);

        expect(endedAt).toEqual([expectedAt]);
        expect(timers.size).toBe(0);
      }),
      { numRuns: 60 },
    );
  });
});
