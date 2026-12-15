import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { COLOR_TOKEN_NAMES, COLOR_TOKENS } from "@/shared/design-tokens";
import { readRepoFile, sourceDirectory } from "@/shared/testing/repo-files";
import {
  hasGradient,
  hasRawColor,
  offScaleClasses,
  offScaleReason,
} from "@/shared/testing/design-scale";

const isStyledSource = (file: string): boolean =>
  !file.endsWith(".test.ts") &&
  !file.startsWith("shared/testing/") &&
  !file.endsWith(".generated.ts") &&
  !file.endsWith(".generated.css");

const styledFiles = (): string[] =>
  [...new Glob("**/*.{ts,astro,css}").scanSync(sourceDirectory)].flatMap((file) =>
    isStyledSource(file) ? [`src/${file}`] : [],
  );

const tokenNames: ReadonlySet<string> = new Set(COLOR_TOKEN_NAMES);

const tokenFiles = new Set(["src/shared/design-tokens.ts", "src/shared/styles/theme.css"]);

describe("design scale", () => {
  test("flags values off the spacing, type and color scales", () => {
    expect(offScaleReason("md:px-6")).toBeNull();
    expect(offScaleReason("-mr-2")).toBeNull();
    expect(offScaleReason("text-ink/60")).toBeNull();
    expect(offScaleReason("hover:bg-visited")).toBeNull();
    expect(offScaleReason("data-[next=want]:after:bg-want")).toBeNull();
    expect(offScaleReason("text-sm")).toBeNull();
    expect(offScaleReason("px-5")).toBe("off the spacing scale");
    expect(offScaleReason("size-[15px]")).toBe("arbitrary value");
    expect(offScaleReason("text-3xl")).toBe("off the type scale");
    expect(offScaleReason("font-bold")).toBe("off the type scale");
    expect(offScaleReason("bg-primary")).toBe("not one of the color tokens");
    expect(offScaleReason("text-white")).toBe("not one of the color tokens");
    expect(offScaleReason("shadow-card")).toBe("shadow");
    expect(offScaleReason("bg-[linear-gradient(red,blue)]")).toBe("gradient");
  });

  test("style every page with only the spacing, type and color tokens", () => {
    expect(
      styledFiles().flatMap((file) =>
        offScaleClasses(readRepoFile(file)).map((offender) => `${file}: ${offender}`),
      ),
    ).toEqual([]);
  });

  test("write raw colors only in the token files", () => {
    expect(
      styledFiles().filter((file) => !tokenFiles.has(file) && hasRawColor(readRepoFile(file))),
    ).toEqual([]);
  });

  test("reference only the five color tokens as CSS variables", () => {
    expect(
      styledFiles().flatMap((file) =>
        [...readRepoFile(file).matchAll(/var\(--color-([a-z-]+)/g)].flatMap(([, name]) =>
          name !== undefined && tokenNames.has(name) ? [] : [`${file}: --color-${name}`],
        ),
      ),
    ).toEqual([]);
  });

  test("draw no gradients", () => {
    expect(styledFiles().filter((file) => hasGradient(readRepoFile(file)))).toEqual([]);
  });

  test("declare the same five color tokens in CSS and TypeScript", () => {
    const theme = readRepoFile("src/shared/styles/theme.css");

    const declared = [...theme.matchAll(/--color-([a-z]+): light-dark\((#\w+), (#\w+)\)/g)].map(
      ([, name, light, dark]) => [name, light, dark],
    );

    expect(declared).toEqual(
      COLOR_TOKEN_NAMES.map((name) => [name, COLOR_TOKENS.light[name], COLOR_TOKENS.dark[name]]),
    );
  });
});
