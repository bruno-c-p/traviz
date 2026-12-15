import { describe, expect, test } from "bun:test";
import {
  changedCodes,
  clearLabel,
  stateSuffix,
  tallyAnnouncement,
} from "@/features/landing/landing-view";

describe("changedCodes", () => {
  test("names the countries that were set, changed or cleared", () => {
    expect(
      changedCodes(
        { FRA: "visited", JPN: "want", PER: "visited" },
        { FRA: "visited", JPN: "not_interested", KEN: "want" },
      ).toSorted(),
    ).toEqual(["JPN", "KEN", "PER"]);
  });

  test("is empty when the marks are the same", () => {
    expect(changedCodes({ FRA: "visited" }, { FRA: "visited" })).toEqual([]);
  });
});

describe("labels", () => {
  test("a marked name ends with its state and an unmarked name with nothing", () => {
    expect(stateSuffix("want")).toBe(", Quero ir");
    expect(stateSuffix(undefined)).toBe("");
  });

  test("the clear button names the sample until the first pick", () => {
    expect(clearLabel(true)).toBe("Limpar exemplo");
    expect(clearLabel(false)).toBe("Limpar tudo");
  });

  test("the announcement reads the three counts against the total", () => {
    expect(tallyAnnouncement({ visited: 12, want: 5, not_interested: 1, unmarked: 177 }, 195)).toBe(
      "12 de 195 visitados, 5 quero ir, 1 sem interesse.",
    );
  });
});
