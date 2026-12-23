import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sourceDirectory } from "@/shared/testing/repo-files";

const NAME_WALL_STYLESHEET = "features/landing/landing.css";

function withImports(file: string): string {
  return readFileSync(file, "utf8").replace(/@import "(\..+?)";/g, (_statement, imported: string) =>
    withImports(path.resolve(path.dirname(file), imported)),
  );
}

function webFontDisplays(stylesheet: string): string[] {
  const css = withImports(path.join(sourceDirectory, stylesheet));

  return [...css.matchAll(/font-display: (\w+);/g)].flatMap(([, display]) => display ?? []);
}

const pageStylesheets = [...new Glob("features/**/*.css").scanSync(sourceDirectory)].filter(
  (stylesheet) => webFontDisplays(stylesheet).length > 0,
);

test("a page whose web fonts arrive late still switches to them", () => {
  const swappingStylesheets = pageStylesheets.filter((file) => file !== NAME_WALL_STYLESHEET);

  expect(swappingStylesheets).toContain("features/app-shell/app.css");

  for (const stylesheet of swappingStylesheets) {
    expect({ stylesheet, displays: new Set(webFontDisplays(stylesheet)) }).toEqual({
      stylesheet,
      displays: new Set(["swap"]),
    });
  }
});

test("the name wall never rewraps after it has painted", () => {
  expect(new Set(webFontDisplays(NAME_WALL_STYLESHEET))).toEqual(new Set(["optional"]));
});
