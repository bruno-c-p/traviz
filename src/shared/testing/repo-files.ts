import { Glob } from "bun";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { z } from "zod";

export const repoDirectory = join(import.meta.dir, "..", "..", "..");
export const sourceDirectory = join(repoDirectory, "src");

export const astroFiles = (): string[] =>
  [...new Glob("**/*.astro").scanSync(sourceDirectory)].map((file) => `src/${file}`);

export const readRepoFile = (file: string): string =>
  readFileSync(join(repoDirectory, file), "utf8");

export const templateOf = (source: string): string => {
  const fence = /^---\n[\s\S]*?\n---\n/.exec(source);

  return fence === null ? source : source.slice(fence[0].length);
};

const packageJsonSchema = z.object({
  sideEffects: z.array(z.string()),
  dependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});

const packageJson = () => packageJsonSchema.parse(JSON.parse(readRepoFile("package.json")));

export const dependencyNames = (): string[] => [
  ...Object.keys(packageJson().dependencies),
  ...Object.keys(packageJson().devDependencies),
];

export const sideEffectEntries = (): string[] => packageJson().sideEffects;
