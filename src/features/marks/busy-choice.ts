import type { CountryState } from "@/features/marks/colors";
import { isScopeSaving } from "@/features/marks/mark-status";
import type { SavingScopes } from "@/features/marks/marks-store";

export const BUSY_SPINNER_CLASS =
  "rounded-full border-current border-t-transparent motion-safe:animate-spin motion-reduce:opacity-60";

export type TappedChoice = { readonly code: string; readonly state: CountryState };

export function busyChoice(
  tapped: TappedChoice | null,
  shownCode: string,
  saving: SavingScopes,
): CountryState | undefined {
  if (tapped === null || tapped.code !== shownCode) return undefined;

  return isScopeSaving(saving, shownCode) ? tapped.state : undefined;
}
