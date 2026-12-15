import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readRepoFile, sourceDirectory } from "@/shared/testing/repo-files";

const LAST_ASCII = 0x7e;

function unicodeRanges(css: string): [number, number][] {
  return [...css.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map(([, first = "", last]) => [
    Number.parseInt(first, 16),
    Number.parseInt(last ?? first, 16),
  ]);
}

const COUNTRY_RECORDS_FILE = "src/features/countries/countries.generated.ts";

function uiSourceFiles(): string[] {
  return [...new Glob("**/*.{astro,ts}").scanSync(sourceDirectory)].flatMap((file) =>
    file.endsWith(".test.ts") || file.includes(".generated.") ? [] : [`src/${file}`],
  );
}

function countryNames(): string[] {
  return [...readRepoFile(COUNTRY_RECORDS_FILE).matchAll(/^ {4}name: "([^"]*)",$/gm)].map(
    ([, name = ""]) => name,
  );
}

test("the Instrument Sans subset has a glyph for every letter of every country name and UI string", () => {
  const ranges = unicodeRanges(readRepoFile("src/shared/styles/instrument-sans.generated.css"));

  const isInSubset = (codePoint: number) =>
    ranges.some(([first, last]) => codePoint >= first && codePoint <= last);

  const names = countryNames();
  const texts = [...names, ...uiSourceFiles().map(readRepoFile)];

  expect(names).toHaveLength(250);

  const missing = new Set(
    texts.flatMap((text) =>
      Array.from(text).filter((character) => {
        const codePoint = character.codePointAt(0) ?? 0;

        return codePoint > LAST_ASCII && !isInSubset(codePoint);
      }),
    ),
  );

  expect([...missing]).toEqual([]);
});
