import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { whenScriptRuns } from "@/features/globe/lazy-script";

type Outcome = "load" | "error" | "pending";

function engineScript() {
  const script = Object.assign(new EventTarget(), { dataset: {} });

  script.addEventListener("error", () => {
    script.dataset = { failed: "" };
  });

  return script;
}

const settle = async () => {
  for (let tick = 0; tick < 3; tick += 1) await Promise.resolve();
};

describe("1da3086: a preview never waits on an engine script that already failed", () => {
  test("a wait ends with the script's outcome, whether the wait starts before or after a failure", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<Outcome>("load", "error", "pending"),
        fc.boolean(),
        async (outcome, settlesBeforeWait) => {
          fc.pre(!(outcome === "load" && settlesBeforeWait));

          const script = engineScript();

          const settleScript = () => {
            if (outcome !== "pending") script.dispatchEvent(new Event(outcome));
          };

          if (settlesBeforeWait) settleScript();

          const wait = whenScriptRuns(script);

          if (!settlesBeforeWait) settleScript();

          const result = await Promise.race([wait, settle().then((): "waiting" => "waiting")]);

          expect(result).toBe(outcome === "pending" ? "waiting" : outcome === "load");
        },
      ),
    );
  });

  test("a page without the script reports it never ran", async () => {
    expect(await whenScriptRuns(null)).toBe(false);
  });
});
