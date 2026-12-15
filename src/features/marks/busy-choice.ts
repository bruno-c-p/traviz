import type { CountryState } from "@/features/marks/colors";
import { isScopeSaving } from "@/features/marks/mark-status";
import type { SavingScopes } from "@/features/marks/marks-store";

export const BUSY_SPINNER_CLASS =
  "rounded-full border-current border-t-transparent motion-safe:animate-spin motion-reduce:opacity-60";

export function createTappedChoices() {
  const tappedStates = new Map<string, CountryState>();

  return {
    tap: (code: string, state: CountryState | null) => {
      if (state === null) tappedStates.delete(code);
      else tappedStates.set(code, state);
    },
    forgetSaved: (saving: SavingScopes) => {
      for (const code of tappedStates.keys()) {
        if (!isScopeSaving(saving, code)) tappedStates.delete(code);
      }
    },
    busyChoice: (code: string, saving: SavingScopes): CountryState | undefined =>
      isScopeSaving(saving, code) ? tappedStates.get(code) : undefined,
  };
}

export type TappedChoices = ReturnType<typeof createTappedChoices>;
