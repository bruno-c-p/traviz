import type { CountryState } from "@/features/marks/core";

export const STATE_FILLS: Record<CountryState, string> = {
  visited: "bg-primary text-on-primary",
  want: "bg-want text-white",
  not_interested: "bg-skip text-ink",
};

export const NAME_PAINT_CLASS =
  "absolute inset-0 rounded-sm px-[0.28em] motion-safe:animate-paint-in";

export const STATE_CHIP_CLASS =
  "inline-block rounded-sm px-[0.4em] font-semibold whitespace-nowrap";

export const LAST_PICK_CLASS =
  "truncate rounded-sm px-2 text-sm leading-7 font-semibold motion-safe:animate-paint-in";

export const LAST_PICK_CLEARED_CLASS = "bg-land text-ink line-through";
