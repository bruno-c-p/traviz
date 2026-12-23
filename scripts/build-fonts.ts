import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import subsetFont from "subset-font";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

type CodePointRange = { first: number; last: number };

const PRINTABLE_ASCII = { first: 0x20, last: 0x7e };
const MIDDLE_DOT = { first: 0xb7, last: 0xb7 };
const LATIN_1_LETTERS = { first: 0xc0, last: 0xff };
const PORTUGUESE_TEXT_CHARACTERS = "ÀÁÂÃÅÇÉÊÍÓÔÕÚàáâãçéêíóôõúü±·–—‘’“”…≥";

const LETTERS_AND_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const UI_PUNCTUATION = " %(),-./:?·“”…";
const EMAIL_CHARACTERS = "@_+";
const UI_ACCENTED_LETTERS = "ÁÅÍáâãçéêíóôõú";
const UPPERCASE_UI_ACCENTED_LETTERS = "ÁÂÃÅÇÉÊÍÓÔÕÚ";
const SHARE_LINK_CHARACTERS = "=_-";

function rangesOf(characters: string): CodePointRange[] {
  const codePoints = [
    ...new Set(Array.from(characters, (character) => character.codePointAt(0) ?? 0)),
  ].toSorted((first, second) => first - second);

  const ranges: CodePointRange[] = [];

  for (const codePoint of codePoints) {
    const previous = ranges.at(-1);

    if (previous !== undefined && previous.last + 1 === codePoint) previous.last = codePoint;
    else ranges.push({ first: codePoint, last: codePoint });
  }

  return ranges;
}

function formatCss(relativePath: string, css: string): Buffer {
  const formatter = Bun.spawnSync(
    [path.join(repoRoot, "node_modules/.bin/oxfmt"), `--stdin-filepath=${relativePath}`],
    { cwd: repoRoot, stdin: Buffer.from(css) },
  );

  if (formatter.exitCode !== 0) throw new Error(`oxfmt failed: ${formatter.stderr.toString()}`);

  return formatter.stdout;
}

function hex(codePoint: number): string {
  return codePoint.toString(16).toUpperCase().padStart(4, "0");
}

function charactersIn(ranges: readonly CodePointRange[]): string {
  return ranges
    .flatMap(({ first, last }) =>
      Array.from({ length: last - first + 1 }, (_, offset) => String.fromCodePoint(first + offset)),
    )
    .join("");
}

function withoutCharacters(characters: string, removed: string): string {
  return Array.from(characters)
    .filter((character) => !removed.includes(character))
    .join("");
}

const INSTRUMENT_SANS_CORE = charactersIn(
  rangesOf(
    LETTERS_AND_DIGITS +
      UI_PUNCTUATION +
      EMAIL_CHARACTERS +
      UI_ACCENTED_LETTERS +
      UPPERCASE_UI_ACCENTED_LETTERS,
  ),
);

const GEIST_MONO_CORE = charactersIn(
  rangesOf(LETTERS_AND_DIGITS + " %,./:?·" + SHARE_LINK_CHARACTERS + UPPERCASE_UI_ACCENTED_LETTERS),
);

type SubsetOptionsWithFeatures = NonNullable<Parameters<typeof subsetFont>[2]> & {
  keepFeatures: string[];
};

type WeightRange = { min: number; max: number };

type FontDisplay = "swap" | "optional";

type WebFont = {
  family: string;
  sourcePath: string;
  baseName: string;
  coreCharacters: string;
  extendedCharacters: string;
  weights: WeightRange;
  features: readonly string[];
};

const geistMonoCharacters = charactersIn([PRINTABLE_ASCII, MIDDLE_DOT, LATIN_1_LETTERS]);

const instrumentSansCharacters = charactersIn([
  PRINTABLE_ASCII,
  ...rangesOf(PORTUGUESE_TEXT_CHARACTERS),
]);

const webFonts: WebFont[] = [
  {
    family: "Geist Mono Variable",
    sourcePath: fileURLToPath(
      import.meta
        .resolve("@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2"),
    ),
    baseName: "geist-mono",
    coreCharacters: GEIST_MONO_CORE,
    extendedCharacters: withoutCharacters(geistMonoCharacters, GEIST_MONO_CORE),
    weights: { min: 400, max: 700 },
    features: [],
  },
  {
    family: "Instrument Sans Variable",
    sourcePath: fileURLToPath(
      import.meta
        .resolve("@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2"),
    ),
    baseName: "instrument-sans",
    coreCharacters: INSTRUMENT_SANS_CORE,
    extendedCharacters: withoutCharacters(instrumentSansCharacters, INSTRUMENT_SANS_CORE),
    weights: { min: 400, max: 700 },
    features: ["kern", "liga", "tnum"],
  },
];

function unicodeRangeOf(characters: string): string {
  return rangesOf(characters)
    .map(({ first, last }) => (first === last ? `U+${hex(first)}` : `U+${hex(first)}-${hex(last)}`))
    .join(", ");
}

async function webFontOutputs({
  family,
  sourcePath,
  baseName,
  coreCharacters,
  extendedCharacters,
  weights,
  features,
}: WebFont) {
  const source = fs.readFileSync(sourcePath);

  const subsetOptions: SubsetOptionsWithFeatures = {
    targetFormat: "woff2",
    variationAxes: { wght: weights },
    keepFeatures: [...features],
  };

  const parts = await Promise.all(
    [
      { fileName: `${baseName}-core.woff2`, characters: coreCharacters },
      { fileName: `${baseName}-extended.woff2`, characters: extendedCharacters },
    ].map(async ({ fileName, characters }) => ({
      fileName,
      characters,
      font: await subsetFont(source, characters, subsetOptions),
    })),
  );

  const facesWith = (fontDisplay: FontDisplay) =>
    parts
      .map(
        ({ fileName, characters }) => `@font-face {
  font-family: "${family}";
  font-style: normal;
  font-display: ${fontDisplay};
  font-weight: ${weights.min} ${weights.max};
  src: url("./${fileName}") format("woff2-variations");
  unicode-range: ${unicodeRangeOf(characters)};
}
`,
      )
      .join("");

  const cssOutput = (cssFileName: string, fontDisplay: FontDisplay) => ({
    relativePath: `src/shared/styles/${cssFileName}`,
    content: formatCss(`src/shared/styles/${cssFileName}`, facesWith(fontDisplay)),
    summary: `core and extended faces, font-display ${fontDisplay}`,
  });

  return [
    ...parts.map(({ fileName, characters, font }) => ({
      relativePath: `src/shared/styles/${fileName}`,
      content: font,
      summary: `${font.length} bytes, ${Array.from(characters).length} characters, weights ${weights.min} to ${weights.max}, features ${features.join(" ") || "none"}`,
    })),
    cssOutput(`${baseName}.generated.css`, "swap"),
    cssOutput(`${baseName}-optional.generated.css`, "optional"),
  ];
}

const shareSourcePath = fileURLToPath(
  import.meta
    .resolve("@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2"),
);

const shareFontsRelativePath = "src/features/sharing/share-fonts.generated.ts";
const SHARE_FONT_WEIGHTS = [400, 700];
const RIGHT_SINGLE_QUOTE = { first: 0x2019, last: 0x2019 };

const shareFontText = charactersIn([
  PRINTABLE_ASCII,
  MIDDLE_DOT,
  LATIN_1_LETTERS,
  RIGHT_SINGLE_QUOTE,
]);

const shareFonts = await Promise.all(
  SHARE_FONT_WEIGHTS.map(async (weight) => {
    const instance = await subsetFont(fs.readFileSync(shareSourcePath), shareFontText, {
      targetFormat: "truetype",
      variationAxes: { wght: weight },
    });

    return `  {\n    weight: ${weight},\n    base64:\n      "${instance.toString("base64")}",\n  },`;
  }),
);

const shareFontsModule = `export const SHARE_FONT_FAMILY = "Instrument Sans";

export const SHARE_FONTS: readonly { weight: number; base64: string }[] = [
${shareFonts.join("\n")}
];
`;

const outputs = [
  ...(await Promise.all(webFonts.map(webFontOutputs))).flat(),
  {
    relativePath: shareFontsRelativePath,
    content: Buffer.from(shareFontsModule),
    summary: `weights ${SHARE_FONT_WEIGHTS.join(" and ")}, ${shareFontText.length} characters`,
  },
];

const isCheck = process.argv.includes("--check");
let isOutOfDate = false;

for (const { relativePath, content, summary } of outputs) {
  const outputPath = path.join(repoRoot, relativePath);

  if (!isCheck) {
    fs.writeFileSync(outputPath, content);
    console.log(`Generated ${relativePath}: ${summary}.`);
  } else if (fs.existsSync(outputPath) && fs.readFileSync(outputPath).equals(content)) {
    console.log(`${relativePath} is up to date.`);
  } else {
    console.error(`${relativePath} is out of date. Run bun run gen:fonts.`);
    isOutOfDate = true;
  }
}

if (isOutOfDate) process.exit(1);
