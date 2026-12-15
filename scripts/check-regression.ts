import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  parseNameStatus,
  planRegressionCheck,
  type ChangedFile,
} from "@/shared/testing/regression/plan";

const { values: options } = parseArgs({
  options: { base: { type: "string", default: "origin/main" } },
});

const root = resolve(import.meta.dirname, "..");

function git(args: readonly string[], cwd = root): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const mergeBase = git(["merge-base", options.base, "HEAD"]).trim();
const changed = parseNameStatus(git(["diff", "--name-status", "-M", mergeBase, "HEAD"]));
const plan = planRegressionCheck(changed);

function listSources(sources: readonly ChangedFile[]): string {
  return sources.map((file) => `  ${file.status} ${file.path}`).join("\n");
}

if (plan.kind === "nothing-to-guard") {
  console.log(`No source file changed since ${options.base}, so there is no fix to guard.`);
  process.exit(0);
}

if (plan.kind === "missing-test") {
  console.error(
    [
      `This fix changes source files but adds or changes no *.test.ts:`,
      listSources(plan.sources),
      "",
      "Add a test next to the code that fails without the fix and passes with it.",
      "If a lint rule could catch the whole class of bug, add it under tools/oxlint with its own test instead.",
    ].join("\n"),
  );
  process.exit(1);
}

const runPlan = plan;
const worktree = mkdtempSync(join(tmpdir(), "traviz-regression-"));

function runTests(): boolean {
  const results = [
    runPlan.appTests.length === 0
      ? 0
      : spawnSync(process.execPath, ["test", ...runPlan.appTests.map((path) => `./${path}`)], {
          cwd: worktree,
          stdio: "inherit",
        }).status,
    runPlan.ruleTests.length === 0
      ? 0
      : spawnSync(
          "node",
          ["--import", "./tools/oxlint/node-test-setup.ts", "--test", ...runPlan.ruleTests],
          { cwd: worktree, stdio: "inherit" },
        ).status,
  ];

  return results.every((status) => status === 0);
}

function revertSources(): void {
  for (const file of runPlan.sources) {
    const target = join(worktree, file.path);

    if (file.status === "added") rmSync(target, { force: true });
    else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, git(["show", `${mergeBase}:${file.path}`]));
    }
  }
}

try {
  git(["worktree", "add", "--detach", worktree, "HEAD"]);
  symlinkSync(join(root, "node_modules"), join(worktree, "node_modules"), "dir");

  console.log("Running the changed tests with the fix:");

  if (!runTests()) {
    console.error("\nThe changed tests fail with the fix in place. Make them pass first.");
    process.exitCode = 1;
  } else {
    revertSources();
    console.log(`\nRunning the changed tests with the source files from ${options.base}:`);

    if (runTests()) {
      console.error(
        [
          "",
          `The changed tests also pass on the code from ${options.base}, so none of them reproduces the bug:`,
          listSources(runPlan.sources),
          "",
          "Write a test that fails without the fix. If a lint rule could catch the whole class of bug, add it under tools/oxlint with its own test instead.",
        ].join("\n"),
      );
      process.exitCode = 1;
    } else {
      console.log(`\nAt least one changed test fails without the fix, so it guards the bug.`);
    }
  }
} finally {
  git(["worktree", "remove", "--force", worktree]);
}
