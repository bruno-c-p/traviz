import type { CountryState } from "@/features/marks/colors";
import type { IconName } from "@/shared/icons/icons";

export const STATE_ICONS: Record<CountryState, IconName> = {
  visited: "check",
  want: "star",
  not_interested: "circle-backslash",
};

export const STATE_SWATCH_CLASSES: Record<CountryState, string> = {
  visited: "bg-primary text-on-primary",
  want: "bg-want text-white",
  not_interested: "bg-skip text-ink",
};
