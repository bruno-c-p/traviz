import type { CountryState } from "@/features/marks/colors";
import { isScopeSaving } from "@/features/marks/mark-status";
import type { SavingScopes } from "@/features/marks/marks-store";

export type TappedChoice = { readonly code: string; readonly state: CountryState };

export function busyChoice(
  tapped: TappedChoice | null,
  shownCode: string,
  saving: SavingScopes,
): CountryState | undefined {
  if (tapped === null || tapped.code !== shownCode) return undefined;

  return isScopeSaving(saving, shownCode) ? tapped.state : undefined;
}
