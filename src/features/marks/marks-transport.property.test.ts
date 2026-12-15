import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { createPostWithFetch } from "@/features/marks/marks-transport";
import { applyMarkChangePath } from "@/paths";

type Answer = { readonly afterMs: number } | null;

function sendAnsweringAfter(answer: Answer, signals: AbortSignal[]) {
  return (_path: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const { signal } = init;

      if (signal === null || signal === undefined) return;

      signals.push(signal);
      signal.addEventListener("abort", () => reject(signal.reason));

      if (answer !== null) setTimeout(() => resolve(new Response("ok")), answer.afterMs);
    });
}

const TIMEOUT_MS = 12;
const MARGIN_MS = 8;

const answerArbitrary: fc.Arbitrary<Answer> = fc.option(
  fc
    .oneof(
      fc.integer({ min: 0, max: TIMEOUT_MS - MARGIN_MS }),
      fc.integer({ min: TIMEOUT_MS + MARGIN_MS, max: 3 * TIMEOUT_MS }),
    )
    .map((afterMs) => ({ afterMs })),
);

describe("55cc6bc: a mark request always ends, so it never holds back the next tap", () => {
  test("a request answers when the server does in time, and is aborted with a timeout otherwise", async () => {
    await fc.assert(
      fc.asyncProperty(answerArbitrary, async (answer) => {
        const signals: AbortSignal[] = [];
        const post = createPostWithFetch(sendAnsweringAfter(answer, signals), TIMEOUT_MS);
        const answersInTime = answer !== null && answer.afterMs < TIMEOUT_MS;

        const outcome = await post(applyMarkChangePath(), "owner=user_a").then(
          (text) => text,
          (cause: unknown) => (cause instanceof DOMException ? cause.name : "other"),
        );

        expect(outcome).toBe(answersInTime ? "ok" : "TimeoutError");
        expect(signals).toHaveLength(1);
        expect(signals[0]?.aborted).toBe(!answersInTime);
      }),
      { numRuns: 40 },
    );
  });
});
