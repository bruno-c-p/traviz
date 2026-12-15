import { expect, test } from "bun:test";
import {
  isGuardedSource,
  parseNameStatus,
  planRegressionCheck,
} from "@/shared/testing/regression/plan";

test("reads added, modified, deleted and renamed files from git diff --name-status", () => {
  expect(
    parseNameStatus("A\tsrc/a.ts\nM\tsrc/b.ts\nD\tsrc/c.ts\nR087\tsrc/old.ts\tsrc/new.ts\n"),
  ).toEqual([
    { status: "added", path: "src/a.ts" },
    { status: "modified", path: "src/b.ts" },
    { status: "deleted", path: "src/c.ts" },
    { status: "deleted", path: "src/old.ts" },
    { status: "added", path: "src/new.ts" },
  ]);
});

test("guards app, script and rule sources, but not tests, generated files or docs", () => {
  expect(isGuardedSource("src/features/marks/marks-store.ts")).toBe(true);
  expect(isGuardedSource("src/features/globe/globe-view.astro")).toBe(true);
  expect(isGuardedSource("scripts/verify/server.ts")).toBe(true);
  expect(isGuardedSource("tools/oxlint/boundaries/api-route.ts")).toBe(true);
  expect(isGuardedSource("paths.ts")).toBe(true);
  expect(isGuardedSource("src/features/marks/marks-store.test.ts")).toBe(false);
  expect(isGuardedSource("src/features/countries/countries.generated.ts")).toBe(false);
  expect(isGuardedSource("README.md")).toBe(false);
});

test("asks for nothing when only docs or tests changed", () => {
  expect(planRegressionCheck([{ status: "modified", path: "README.md" }])).toEqual({
    kind: "nothing-to-guard",
  });
});

test("asks for a test when a fix changes source and no test", () => {
  const source = { status: "modified", path: "src/features/globe/lazy-script.ts" } as const;

  expect(planRegressionCheck([source])).toEqual({ kind: "missing-test", sources: [source] });
});

test("does not count a deleted test as the fix's test", () => {
  const source = { status: "modified", path: "src/a.ts" } as const;

  expect(planRegressionCheck([source, { status: "deleted", path: "src/a.test.ts" }]).kind).toBe(
    "missing-test",
  );
});

test("runs the changed app and rule tests against the reverted sources", () => {
  expect(
    planRegressionCheck([
      { status: "modified", path: "src/a.ts" },
      { status: "added", path: "src/a.test.ts" },
      { status: "modified", path: "tools/oxlint/boundaries/x.test.ts" },
    ]),
  ).toEqual({
    kind: "run",
    sources: [{ status: "modified", path: "src/a.ts" }],
    appTests: ["src/a.test.ts"],
    ruleTests: ["tools/oxlint/boundaries/x.test.ts"],
  });
});
