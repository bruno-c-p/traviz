export const COLOR_TOKEN_NAMES = ["ink", "canvas", "line", "visited", "want"] as const;

export type ColorToken = (typeof COLOR_TOKEN_NAMES)[number];

export type ColorScheme = "light" | "dark";

export const COLOR_TOKENS: Record<ColorScheme, Record<ColorToken, string>> = {
  light: {
    ink: "#0e0f0c",
    canvas: "#f4f6f1",
    line: "#d9ddd5",
    visited: "#9fe870",
    want: "#6b4ef0",
  },
  dark: {
    ink: "#eef2ea",
    canvas: "#121410",
    line: "#30362c",
    visited: "#9fe870",
    want: "#a08bff",
  },
};

export const SPACING_STEPS = [0, 1, 2, 3, 4, 6, 8, 12, 16] as const;

export const TEXT_STEPS = ["xs", "sm", "base", "lg", "xl", "2xl"] as const;

const channelsOf = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const hexOf = (channels: number[]): string =>
  `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;

function mixColor(foreground: string, background: string, foregroundShare: number): string {
  const top = channelsOf(foreground);
  const bottom = channelsOf(background);

  return hexOf(
    top.map(
      (channel, index) => channel * foregroundShare + (bottom[index] ?? 0) * (1 - foregroundShare),
    ),
  );
}

export function inkOver(scheme: ColorScheme, inkShare: number): string {
  const tokens = COLOR_TOKENS[scheme];

  return mixColor(tokens.ink, tokens.canvas, inkShare);
}
