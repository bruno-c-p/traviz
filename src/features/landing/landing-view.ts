import { STATE_LABELS } from "@/features/marks/core";
import type { CountryState, Marks, StateColorKey } from "@/features/marks/core";

export type WallCountry = { code: string; name: string; continent: string; flag: string };

type Tally = Record<StateColorKey, number>;

export function changedCodes(previous: Marks, next: Marks): string[] {
  const codes = new Set([...Object.keys(previous), ...Object.keys(next)]);

  return [...codes].filter((code) => previous[code] !== next[code]);
}

export function stateSuffix(state: CountryState | undefined): string {
  return state ? `, ${STATE_LABELS[state]}` : "";
}

export function clearLabel(isSample: boolean): string {
  return isSample ? "Limpar exemplo" : "Limpar tudo";
}

export function tallyAnnouncement(tally: Tally, total: number): string {
  return `${tally.visited} de ${total} visitados, ${tally.want} quero ir, ${tally.not_interested} sem interesse.`;
}
