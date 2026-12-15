import { COLOR_TOKEN_NAMES, SPACING_STEPS, TEXT_STEPS } from "@/shared/design-tokens";

const ALLOWED_COLORS: readonly string[] = [
  ...COLOR_TOKEN_NAMES,
  "current",
  "transparent",
  "inherit",
];

const SPACING_UTILITIES = new Set([
  "p",
  "px",
  "py",
  "pt",
  "pr",
  "pb",
  "pl",
  "ps",
  "pe",
  "m",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "ms",
  "me",
  "gap",
  "gap-x",
  "gap-y",
  "space-x",
  "space-y",
  "inset",
  "inset-x",
  "inset-y",
  "top",
  "right",
  "bottom",
  "left",
  "size",
  "w",
  "h",
  "min-w",
  "min-h",
  "max-w",
  "max-h",
  "translate-x",
  "translate-y",
  "basis",
  "scroll-mt",
  "scroll-pt",
]);

const STRICT_ARBITRARY_UTILITIES = new Set([
  ...SPACING_UTILITIES,
  "text",
  "leading",
  "tracking",
  "bg",
  "border",
  "ring",
  "shadow",
  "rounded",
  "outline",
  "fill",
  "stroke",
  "decoration",
  "font",
]);

const COLOR_UTILITIES = new Map<string, ReadonlySet<string>>([
  [
    "text",
    new Set([
      ...TEXT_STEPS,
      "left",
      "center",
      "right",
      "start",
      "end",
      "balance",
      "pretty",
      "wrap",
      "nowrap",
      "ellipsis",
      "clip",
    ]),
  ],
  ["bg", new Set(["none", "no-repeat", "cover", "contain", "center", "fixed", "clip-text"])],
  [
    "border",
    new Set(["0", "2", "4", "t", "b", "l", "r", "x", "y", "solid", "dashed", "none", "color"]),
  ],
  ...["border-t", "border-b", "border-l", "border-r", "border-x", "border-y"].map(
    (side): [string, ReadonlySet<string>] => [side, new Set(["0", "2", "4"])],
  ),
  ["outline-offset", new Set(["0", "1", "2", "4"])],
  ["ring", new Set(["0", "1", "2", "4", "inset", "offset-0", "offset-1", "offset-2", "offset-4"])],
  ["ring-offset", new Set(["0", "1", "2", "4"])],
  ["outline", new Set(["none", "hidden", "0", "1", "2", "offset-2"])],
  ["fill", new Set(["none"])],
  ["stroke", new Set(["none", "0", "1", "2"])],
  ["decoration", new Set(["1", "2", "4", "solid", "dotted", "wavy", "from-font"])],
  ["accent", new Set()],
  ["caret", new Set()],
  ["divide", new Set(["x", "y"])],
]);

const ALLOWED_LEADING = new Set(["none"]);
const ALLOWED_TRACKING = new Set(["tight", "normal"]);
const ALLOWED_FONTS = new Set(["normal", "semibold", "sans", "mono"]);

const SPACING_VALUES: ReadonlySet<string> = new Set(SPACING_STEPS.map(String));

const numericPattern = /^\d+(?:\.\d+)?$/;

function utilityOf(token: string): string {
  let depth = 0;
  let start = 0;

  for (let index = 0; index < token.length; index++) {
    const character = token[index];

    if (character === "[" || character === "(") depth++;
    else if (character === "]" || character === ")") depth--;
    else if (character === ":" && depth === 0) start = index + 1;
  }

  return token.slice(start).replace(/^!/, "").replace(/^-/, "");
}

function splitUtility(utility: string, names: Iterable<string>): [string, string] | null {
  let match: [string, string] | null = null;

  for (const name of names)
    if (utility.startsWith(`${name}-`) && (match === null || name.length > match[0].length))
      match = [name, utility.slice(name.length + 1)];

  return match;
}

function isAllowedColor(value: string): boolean {
  const [color, opacity] = value.split("/");

  return (
    ALLOWED_COLORS.some((allowed) => allowed === color) &&
    (opacity === undefined || numericPattern.test(opacity))
  );
}

type ScaleRule = (utility: string) => string | null;

const TYPE_ALLOWLISTS: readonly [string, ReadonlySet<string>][] = [
  ["leading", ALLOWED_LEADING],
  ["tracking", ALLOWED_TRACKING],
  ["font", ALLOWED_FONTS],
];

const gradientRule: ScaleRule = (utility) => (/gradient/.test(utility) ? "gradient" : null);

const shadowRule: ScaleRule = (utility) =>
  /^shadow(?:-|$)/.test(utility) && utility !== "shadow-none" ? "shadow" : null;

const arbitraryRule: ScaleRule = (utility) => {
  const arbitrary = splitUtility(utility, STRICT_ARBITRARY_UTILITIES);

  return arbitrary !== null && /^[[(]/.test(arbitrary[1]) ? "arbitrary value" : null;
};

const spacingRule: ScaleRule = (utility) => {
  const spacing = splitUtility(utility, SPACING_UTILITIES);

  return spacing !== null && numericPattern.test(spacing[1]) && !SPACING_VALUES.has(spacing[1])
    ? "off the spacing scale"
    : null;
};

const typeRule: ScaleRule = (utility) =>
  TYPE_ALLOWLISTS.some(([name, allowed]) => {
    const match = splitUtility(utility, [name]);

    return match !== null && !allowed.has(match[1]);
  })
    ? "off the type scale"
    : null;

const colorRule: ScaleRule = (utility) => {
  const color = splitUtility(utility, COLOR_UTILITIES.keys());

  if (color === null) return null;

  const [name, value] = color;

  if (COLOR_UTILITIES.get(name)?.has(value) === true || isAllowedColor(value)) return null;

  return name === "text" && /^\d?x[sl]$|^base$|^\d?xl$/.test(value)
    ? "off the type scale"
    : "not one of the color tokens";
};

const SCALE_RULES: readonly ScaleRule[] = [
  gradientRule,
  shadowRule,
  arbitraryRule,
  spacingRule,
  typeRule,
  colorRule,
];

export function offScaleReason(token: string): string | null {
  const utility = utilityOf(token);

  for (const rule of SCALE_RULES) {
    const reason = rule(utility);

    if (reason !== null) return reason;
  }

  return null;
}

const tokenSeparators = /[\s"'`{}<>,;]+/;

export function offScaleClasses(source: string): string[] {
  const offenders = new Set<string>();

  for (const token of source.split(tokenSeparators))
    if (/^[!a-z@-][\w:./[\]()%!@-]*$/.test(token) && offScaleReason(token) !== null)
      offenders.add(`${token} (${offScaleReason(token)})`);

  return [...offenders];
}

const rawColorPattern = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i;

export function hasRawColor(source: string): boolean {
  return rawColorPattern.test(source);
}

export function hasGradient(source: string): boolean {
  return /gradient/i.test(source);
}
