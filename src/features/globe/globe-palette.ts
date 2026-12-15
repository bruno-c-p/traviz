import type { StateColorKey } from "@/features/marks";
import type { Theme } from "@/features/theme";
import { COLOR_TOKENS, inkOver } from "@/shared/design-tokens";
import type { ColorScheme } from "@/shared/design-tokens";

export type GlobePalette = {
  space: string;
  water: string;
  border: string;
  selected: string;
  label: string;
  labelHalo: string;
  markerRing: string;
  states: Record<StateColorKey, string>;
};

const WATER_INK_SHARE: Record<ColorScheme, number> = { light: 0.14, dark: 0.05 };
const LAND_INK_SHARE: Record<ColorScheme, number> = { light: 0, dark: 0.16 };

function globePalette(scheme: ColorScheme): GlobePalette {
  const tokens = COLOR_TOKENS[scheme];

  return {
    space: tokens.canvas,
    water: inkOver(scheme, WATER_INK_SHARE[scheme]),
    border: tokens.line,
    selected: tokens.ink,
    label: inkOver(scheme, 0.6),
    labelHalo: tokens.canvas,
    markerRing: tokens.canvas,
    states: {
      visited: tokens.visited,
      want: tokens.want,
      not_interested: inkOver(scheme, 0.3),
      unmarked: inkOver(scheme, LAND_INK_SHARE[scheme]),
    },
  };
}

export const GLOBE_PALETTES: Record<Theme, GlobePalette> = {
  light: globePalette("light"),
  dark: globePalette("dark"),
};
