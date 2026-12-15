import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createTappedChoices } from "@/features/marks/busy-choice";
import type { CountryState } from "@/features/marks/colors";
import { isScopeSaving } from "@/features/marks/mark-status";
import type { SavingScopes } from "@/features/marks/marks-store";

const CODES = ["FRA", "JPN", "BRA"];
const STATES: readonly CountryState[] = ["visited", "want", "not_interested"];

describe("the tapped choice", () => {
  test("is busy while its country saves", () => {
    const tapped = createTappedChoices();

    tapped.tap("JPN", "want");

    expect(tapped.busyChoice("JPN", ["JPN"])).toBe("want");
    expect(tapped.busyChoice("JPN", "all")).toBe("want");
  });

  test("stops being busy once its country has saved", () => {
    const tapped = createTappedChoices();

    tapped.tap("JPN", "want");
    tapped.forgetSaved(["FRA"]);

    expect(tapped.busyChoice("JPN", ["JPN"])).toBeUndefined();
  });

  test("stays busy after looking at another country and coming back while it still saves", () => {
    const tapped = createTappedChoices();

    tapped.tap("FRA", "visited");
    tapped.forgetSaved(["FRA"]);

    expect(tapped.busyChoice("JPN", ["FRA"])).toBeUndefined();
    expect(tapped.busyChoice("FRA", ["FRA"])).toBe("visited");
  });

  test("does not come back when a later reset saves a country whose own save finished unseen", () => {
    const tapped = createTappedChoices();

    tapped.tap("FRA", "visited");
    tapped.forgetSaved([]);

    expect(tapped.busyChoice("FRA", "all")).toBeUndefined();
  });

  test("a save that nobody tapped here, or a clear, shows no busy choice", () => {
    const tapped = createTappedChoices();

    expect(tapped.busyChoice("JPN", ["JPN"])).toBeUndefined();

    tapped.tap("JPN", "want");
    tapped.tap("JPN", null);

    expect(tapped.busyChoice("JPN", ["JPN"])).toBeUndefined();
  });
});

type Step =
  | { readonly kind: "tap"; readonly code: string; readonly state: CountryState | null }
  | { readonly kind: "update"; readonly saving: SavingScopes };

const savingArbitrary: fc.Arbitrary<SavingScopes> = fc.oneof(
  fc.constant("all" as const),
  fc.subarray(CODES),
);

const stepArbitrary: fc.Arbitrary<Step> = fc.oneof(
  fc.record({
    kind: fc.constant("tap" as const),
    code: fc.constantFrom(...CODES),
    state: fc.option(fc.constantFrom(...STATES), { nil: null }),
  }),
  fc.record({ kind: fc.constant("update" as const), saving: savingArbitrary }),
);

function expectedBusyChoice(
  steps: readonly Step[],
  code: string,
  saving: SavingScopes,
): CountryState | undefined {
  const lastTapIndex = steps.findLastIndex((step) => step.kind === "tap" && step.code === code);
  const lastTap = steps[lastTapIndex];

  const updatesSince = [
    ...steps.slice(lastTapIndex + 1).map((step) => (step.kind === "update" ? step.saving : null)),
    saving,
  ];

  const hasSavedSince = updatesSince.every(
    (scopes) => scopes === null || isScopeSaving(scopes, code),
  );

  return lastTap?.kind === "tap" && hasSavedSince ? (lastTap.state ?? undefined) : undefined;
}

function replay(steps: readonly Step[]) {
  const tapped = createTappedChoices();

  for (const step of steps) {
    if (step.kind === "tap") tapped.tap(step.code, step.state);
    else tapped.forgetSaved(step.saving);
  }

  return tapped;
}

test("a choice is busy exactly when it was the last one tapped and its country has been saving at every update since", () => {
  fc.assert(
    fc.property(fc.array(stepArbitrary, { maxLength: 40 }), savingArbitrary, (steps, saving) => {
      const tapped = replay(steps);

      for (const code of CODES) {
        expect(tapped.busyChoice(code, saving)).toBe(expectedBusyChoice(steps, code, saving));
      }
    }),
  );
});
