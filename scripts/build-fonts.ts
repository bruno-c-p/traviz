import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import subsetFont from "subset-font";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

type CodePointRange = { first: number; last: number };

const MIN_WEIGHT = 400;
const MAX_WEIGHT = 700;
const PRINTABLE_ASCII = { first: 0x20, last: 0x7e };
const MIDDLE_DOT = { first: 0xb7, last: 0xb7 };
const LATIN_1_LETTERS = { first: 0xc0, last: 0xff };
const PORTUGUESE_TEXT_CHARACTERS = "ÀÁÂÃÅÇÉÊÍÓÔÕÚàáâãçéêíóôõúü±·–—‘’“”…≥";

function rangesOf(characters: string): CodePointRange[] {
  const codePoints = [
    ...new Set(Array.from(characters, (character) => character.codePointAt(0) ?? 0)),
  ].toSorted((first, second) => first - second);

  return codePoints.reduce<CodePointRange[]>((ranges, codePoint) => {
    const previous = ranges.at(-1);

    if (previous !== undefined && previous.last + 1 === codePoint) {
      return [...ranges.slice(0, -1), { first: previous.first, last: codePoint }];
    }

    return [...ranges, { first: codePoint, last: codePoint }];
  }, []);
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

type WebFont = {
  family: string;
  sourcePath: string;
  fileName: string;
  cssFileName: string;
  ranges: readonly CodePointRange[];
};

const webFonts: WebFont[] = [
  {
    family: "Geist Mono Variable",
    sourcePath: fileURLToPath(
      import.meta
        .resolve("@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2"),
    ),
    fileName: "geist-mono-subset.woff2",
    cssFileName: "geist-mono.generated.css",
    ranges: [PRINTABLE_ASCII, MIDDLE_DOT, LATIN_1_LETTERS],
  },
  {
    family: "Instrument Sans Variable",
    sourcePath: fileURLToPath(
      import.meta
        .resolve("@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2"),
    ),
    fileName: "instrument-sans-subset.woff2",
    cssFileName: "instrument-sans.generated.css",
    ranges: [PRINTABLE_ASCII, ...rangesOf(PORTUGUESE_TEXT_CHARACTERS)],
  },
];

function unicodeRangeOf(ranges: readonly CodePointRange[]): string {
  return ranges
    .map(({ first, last }) => (first === last ? `U+${hex(first)}` : `U+${hex(first)}-${hex(last)}`))
    .join(", ");
}

async function webFontOutputs({ family, sourcePath, fileName, cssFileName, ranges }: WebFont) {
  const subsetText = charactersIn(ranges);
  const unicodeRange = unicodeRangeOf(ranges);

  const font = await subsetFont(fs.readFileSync(sourcePath), subsetText, {
    targetFormat: "woff2",
    variationAxes: { wght: { min: MIN_WEIGHT, max: MAX_WEIGHT } },
  });

  const css = `@font-face {
  font-family: "${family}";
  font-style: normal;
  font-display: swap;
  font-weight: ${MIN_WEIGHT} ${MAX_WEIGHT};
  src: url("./${fileName}") format("woff2-variations");
  unicode-range: ${unicodeRange};
}
`;

  return [
    {
      relativePath: `src/shared/styles/${fileName}`,
      content: font,
      summary: `${font.length} bytes, ${subsetText.length} characters, weights ${MIN_WEIGHT} to ${MAX_WEIGHT}`,
    },
    {
      relativePath: `src/shared/styles/${cssFileName}`,
      content: formatCss(`src/shared/styles/${cssFileName}`, css),
      summary: unicodeRange,
    },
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
