export type ChangedFile = {
  readonly status: "added" | "modified" | "deleted";
  readonly path: string;
};

export type RegressionPlan =
  | { readonly kind: "nothing-to-guard" }
  | { readonly kind: "missing-test"; readonly sources: readonly ChangedFile[] }
  | {
      readonly kind: "run";
      readonly sources: readonly ChangedFile[];
      readonly appTests: readonly string[];
      readonly ruleTests: readonly string[];
    };

const testFilePattern = /\.test\.ts$/;

const guardedSourcePattern =
  /^(?:src|scripts|tools)\/.+\.(?:ts|astro|css)$|^(?:paths|astro\.config)\.ts$/;

const generatedFilePattern = /\.generated\.(?:ts|css)$/;

export function isGuardedSource(path: string): boolean {
  return (
    guardedSourcePattern.test(path) &&
    !testFilePattern.test(path) &&
    !generatedFilePattern.test(path)
  );
}

export function parseNameStatus(output: string): ChangedFile[] {
  return output
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line): ChangedFile[] => {
      const [status = "", ...paths] = line.split("\t");
      const path = paths.at(-1) ?? "";

      if (status.startsWith("A")) return [{ status: "added", path }];

      if (status.startsWith("D")) return [{ status: "deleted", path }];

      if (status.startsWith("R"))
        return [
          { status: "deleted", path: paths[0] ?? "" },
          { status: "added", path },
        ];

      return [{ status: "modified", path }];
    });
}

export function planRegressionCheck(changed: readonly ChangedFile[]): RegressionPlan {
  const sources = changed.filter((file) => isGuardedSource(file.path));

  if (sources.length === 0) return { kind: "nothing-to-guard" };

  const tests = changed.flatMap((file) =>
    file.status !== "deleted" && testFilePattern.test(file.path) ? [file.path] : [],
  );

  const appTests = tests.filter((path) => path.startsWith("src/"));
  const ruleTests = tests.filter((path) => path.startsWith("tools/oxlint/"));

  if (appTests.length + ruleTests.length === 0) return { kind: "missing-test", sources };

  return { kind: "run", sources, appTests, ruleTests };
}
