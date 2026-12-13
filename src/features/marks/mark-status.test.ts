import { expect, test } from "bun:test";
import { markProblem, markStatusText } from "@/features/marks/mark-status";

test("a country with a pending save reads as saving, even with an older problem", () => {
  expect(markStatusText("DEU", ["DEU"], [{ scope: "DEU", reason: "unavailable" }])).toEqual({
    kind: "saving",
    text: "Salvando…",
  });
  expect(markStatusText("DEU", "all", [])).toEqual({ kind: "saving", text: "Salvando…" });
});

test.each([
  ["unavailable", "Não foi possível salvar"],
  ["rejected", "Não foi possível salvar"],
  ["signed-out", "Entre para salvar"],
  ["other-account", "A conta mudou"],
] as const)("a %s problem on the country reads %p", (reason, text) => {
  expect(markStatusText("DEU", ["FRA"], [{ scope: "DEU", reason }])).toEqual({
    kind: "problem",
    text,
  });
});

test("a country with no save and no problem has no status", () => {
  expect(markStatusText("DEU", ["FRA"], [{ scope: "FRA", reason: "unavailable" }])).toBeNull();
});

test("the snapshot scope never reads as saving and has its own text", () => {
  expect(markStatusText("snapshot", "all", [])).toBeNull();
  expect(markStatusText("snapshot", [], [{ scope: "snapshot", reason: "unavailable" }])).toEqual({
    kind: "problem",
    text: "Não foi possível carregar suas marcações mais recentes.",
  });
});

test("a problem reads the same with or without a pending save", () => {
  expect(markProblem("DEU", [{ scope: "DEU", reason: "unavailable" }])).toEqual({
    kind: "problem",
    text: "Não foi possível salvar",
  });
  expect(markProblem("DEU", [{ scope: "FRA", reason: "unavailable" }])).toBeNull();
});
