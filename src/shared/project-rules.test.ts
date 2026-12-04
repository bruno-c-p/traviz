import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { spawnSync } from "node:child_process";
import {
  astroFiles,
  dependencyNames,
  readRepoFile,
  repoDirectory,
  sourceDirectory,
  templateOf,
} from "@/shared/testing/repo-files";

const trackedFiles = (pattern: string): string[] =>
  spawnSync("git", ["ls-files", pattern], { cwd: repoDirectory, encoding: "utf8" })
    .stdout.split("\n")
    .filter((file) => file !== "");

const appSourceFiles = (): string[] =>
  [...new Glob("**/*.{ts,astro}").scanSync(sourceDirectory)].filter(
    (file) => !file.endsWith(".test.ts") && !file.startsWith("shared/testing/"),
  );

const clientFrameworkPattern =
  /^(?:react|react-dom|preact|vue|svelte|solid-js|lit|alpinejs|htmx\.org|@astrojs\/(?:react|preact|vue|svelte|solid-js|alpinejs|lit))$/;

const iconPackagePattern = /icon|lucide|heroicons|feather|phosphor/i;

const bunOnlyPattern = /\bimport\.meta\.(?:dir|dirname|file|path|main)\b|\bBun\.\w/;

const templateCommentPattern = /<!--/;

describe("project rules", () => {
  test("keep every test under src, or under tools/oxlint for the lint rules", () => {
    expect(
      trackedFiles("*.test.ts").filter(
        (file) => !file.startsWith("src/") && !file.startsWith("tools/oxlint/"),
      ),
    ).toEqual([]);
  });

  test("install no client framework, because all browser code is hand-written TypeScript", () => {
    expect(clientFrameworkPattern.test("@astrojs/react")).toBe(true);
    expect(clientFrameworkPattern.test("@astrojs/node")).toBe(false);
    expect(dependencyNames().filter((name) => clientFrameworkPattern.test(name))).toEqual([]);
  });

  test("install no icon package, because icons are Radix SVGs copied into src/shared/icons", () => {
    expect(iconPackagePattern.test("@radix-ui/react-icons")).toBe(true);
    expect(dependencyNames().filter((name) => iconPackagePattern.test(name))).toEqual([]);
  });

  test("use no Bun-only API in app code, which runs on Node in production", () => {
    expect(bunOnlyPattern.test("const here = import.meta.dir;")).toBe(true);
    expect(bunOnlyPattern.test("import.meta.env.PUBLIC_X")).toBe(false);
    expect(
      appSourceFiles().filter((file) => bunOnlyPattern.test(readRepoFile(`src/${file}`))),
    ).toEqual([]);
  });

  test("write no comments in .astro markup, where the comment lint cannot see", () => {
    expect(
      astroFiles().filter((file) => templateCommentPattern.test(templateOf(readRepoFile(file)))),
    ).toEqual([]);
  });

  test("allow in paths.ts only an as Route that ends a path function", () => {
    const assertions = [...readRepoFile("paths.ts").matchAll(/\bas\s+(?!const\b)[^\n]*/g)].map(
      ([assertion]) => assertion,
    );

    expect(assertions.filter((assertion) => assertion !== "as Route;")).toEqual([]);
  });
});
