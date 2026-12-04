import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";
import { existsSync } from "node:fs";
import {
  astroFiles,
  readRepoFile,
  sideEffectEntries,
  sourceDirectory,
  templateOf,
} from "@/shared/testing/repo-files";

const entryPathPattern = /^src\/features\/[a-z-]+\/[a-z-]+-entry\.ts$/;

type ScriptTag = { readonly file: string; readonly attributes: string; readonly body: string };

const scriptTagsOf = (file: string, source: string): ScriptTag[] =>
  [...templateOf(source).matchAll(/<script\b([^>]*?)(?:\/>|>([\s\S]*?)<\/script>)/g)].map(
    (match) => ({ file, attributes: match[1] ?? "", body: match[2] ?? "" }),
  );

const astroScriptTags = (): ScriptTag[] =>
  astroFiles().flatMap((file) => scriptTagsOf(file, readRepoFile(file)));

const sourceOf = (tag: ScriptTag): string | undefined =>
  /\ssrc="@\/([^"]+)"/.exec(` ${tag.attributes}`)?.[1];

const scriptProblem = (tag: ScriptTag): string | null => {
  if (tag.body.trim() !== "")
    return "holds code of its own. Move it to a <name>-entry.ts file and load that file";

  if (/\bis:inline\b/.test(tag.attributes)) {
    if (/\bset:html=\{/.test(tag.attributes) || /\ssrc=\{/.test(` ${tag.attributes}`)) return null;

    return "is:inline without set:html. Build an inline script's source from a tested function and pass it to set:html";
  }

  const source = sourceOf(tag);

  if (source === undefined || !entryPathPattern.test(`src/${source}`))
    return 'loads no entry file. Use src="@/features/<name>/<something>-entry.ts"';

  return null;
};

const entryFiles = (): string[] =>
  [...new Glob("features/*/*-entry.ts").scanSync(sourceDirectory)].map((file) => `src/${file}`);

const inlineScriptEntries = (): string[] =>
  [...readRepoFile("astro.config.ts").matchAll(/\["[a-z-]+", "\.\/(src\/[^"]+)"\]/g)].map(
    (match) => match[1] ?? "",
  );

const entryBodyProblem = (source: string): string | null => {
  const statements = source
    .replaceAll(/import[^;]*?from\s*"[^"]+";/g, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");

  if (statements.length !== 1) return "must hold only imports and one call";

  return /^[A-Za-z_$][\w$]*\([^()]*\)$/.test(statements[0] ?? "")
    ? null
    : "must end in one call of an imported function";
};

describe("template scripts", () => {
  test("accept an entry file, an inline set:html script and a lazy src, and refuse inline code", () => {
    const tagsOf = (source: string) => scriptTagsOf("x.astro", source).map(scriptProblem);

    expect(
      tagsOf(
        [
          '<script src="@/features/landing/landing-entry.ts"></script>',
          "<script is:inline set:html={THEME_SCRIPT} />",
          '<script is:inline type="module" async src={source} data-lazy-script={name} />',
        ].join("\n"),
      ),
    ).toEqual([null, null, null]);
    expect(tagsOf("<script>console.log(1)</script>")[0]).toContain("code of its own");
    expect(tagsOf('<script src="@/features/landing/start-landing.ts"></script>')[0]).toContain(
      "no entry file",
    );
    expect(tagsOf("<script is:inline>window.x = 1</script>")[0]).toContain("code of its own");
    expect(tagsOf('---\nconst a = /<script src="x">/;\n---\n<div />')).toEqual([]);
  });

  test("in every .astro file only load an entry file or inline a tested source", () => {
    expect(
      astroScriptTags().flatMap((tag) => {
        const problem = scriptProblem(tag);

        return problem === null ? [] : [`${tag.file}: <script${tag.attributes}> ${problem}`];
      }),
    ).toEqual([]);
  });

  test("load entry files that exist", () => {
    expect(
      astroScriptTags().flatMap((tag) => {
        const source = sourceOf(tag);

        return source === undefined || existsSync(join(sourceDirectory, source))
          ? []
          : [`${tag.file} loads missing src/${source}`];
      }),
    ).toEqual([]);
  });
});

describe("entry files", () => {
  test("accept imports and one call, and refuse anything else", () => {
    expect(entryBodyProblem('import { startApp } from "@/x";\n\nstartApp();\n')).toBeNull();
    expect(entryBodyProblem('import { a } from "@/x";\na();\na();\n')).not.toBeNull();
    expect(entryBodyProblem('import { a } from "@/x";\nconst b = a();\n')).not.toBeNull();
    expect(entryBodyProblem('import { a } from "@/x";\na(() => { b(); });\n')).not.toBeNull();
  });

  test("hold only imports and one call", () => {
    expect(
      entryFiles().flatMap((file) => {
        const problem = entryBodyProblem(readRepoFile(file));

        return problem === null ? [] : [`${file} ${problem}`];
      }),
    ).toEqual([]);
  });

  test("are exactly the non-CSS sideEffects in package.json, so the bundler keeps each one", () => {
    expect(
      sideEffectEntries()
        .filter((entry) => !entry.endsWith(".css"))
        .map((entry) => entry.replace(/^\.\//, ""))
        .sort(),
    ).toEqual(entryFiles().sort());
  });

  test("name every inlined script in astro.config.ts", () => {
    expect(inlineScriptEntries().length).toBeGreaterThan(0);

    for (const entry of inlineScriptEntries()) expect(entryFiles()).toContain(entry);
  });
});
