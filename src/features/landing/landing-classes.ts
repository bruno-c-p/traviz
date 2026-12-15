import type { CountryState, StateColorKey } from "@/features/marks/core";

export const STATE_FILLS: Record<CountryState, string> = {
  visited: "bg-visited text-ink",
  want: "bg-want text-canvas",
  not_interested: "bg-ink/30 text-ink",
};

export const NAME_PAINT_CLASS = "absolute inset-0 rounded-sm px-1";

export const STATE_CHIP_CLASS = "inline-block rounded-sm px-2 font-semibold whitespace-nowrap";

export const LIST_STATE_CLASS = "text-xs";

export const LAST_PICK_CLASS = "truncate rounded-sm px-2 text-sm font-semibold";

export const LAST_PICK_CLEARED_CLASS = "bg-line text-ink line-through";

export const CELL_CLASS =
  "size-3 rounded-none transition-colors duration-300 ease-out motion-reduce:transition-none";

export const CELL_FILLS: Record<StateColorKey, string> = {
  visited: "bg-visited",
  want: "bg-want",
  not_interested: "bg-ink/30",
  unmarked: "bg-line",
};
