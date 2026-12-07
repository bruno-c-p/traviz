import { describe, expect, test } from "bun:test";
import {
  shareCenter,
  shareCounts,
  shareDateText,
  shareGroups,
  visitedHeadline,
} from "@/features/sharing/share-model";

describe("share model", () => {
  test("groups marks by state, then by continent in the app's order, names A to Z", () => {
    expect(
      shareGroups({ PER: "visited", FRA: "visited", ESP: "visited", JPN: "want", XXX: "visited" }),
    ).toEqual([
      {
        state: "visited",
        count: 3,
        continents: [
          {
            continent: "Europa",
            countries: [
              { code: "ESP", name: "Espanha", flag: "🇪🇸" },
              { code: "FRA", name: "França", flag: "🇫🇷" },
            ],
          },
          { continent: "América do Sul", countries: [{ code: "PER", name: "Peru", flag: "🇵🇪" }] },
        ],
      },
      {
        state: "want",
        count: 1,
        continents: [
          { continent: "Ásia", countries: [{ code: "JPN", name: "Japão", flag: "🇯🇵" }] },
        ],
      },
    ]);
  });

  test("an empty map has no groups and zero counts", () => {
    expect(shareGroups({})).toEqual([]);
    expect(shareCounts({})).toEqual({ visited: 0, want: 0, not_interested: 0 });
  });

  test("counts ignore unknown codes", () => {
    expect(shareCounts({ FRA: "visited", XXX: "visited", ATA: "not_interested" })).toEqual({
      visited: 1,
      want: 0,
      not_interested: 1,
    });
  });

  test("the globe faces the visited countries, else any mark, else a default", () => {
    const [longitude, latitude] = shareCenter({ FRA: "visited", ESP: "visited", JPN: "want" });

    expect(longitude).toBeGreaterThan(-5);
    expect(longitude).toBeLessThan(3);
    expect(latitude).toBeGreaterThan(40);
    expect(latitude).toBeLessThan(47);
    expect(shareCenter({ JPN: "want" })[0]).toBeGreaterThan(130);
    expect(shareCenter({})).toEqual([15, 20]);
  });

  test("the center never tips further than 50 degrees toward a pole", () => {
    expect(shareCenter({ ATA: "visited" })[1]).toBe(-50);
  });

  test("the date and headline read naturally", () => {
    expect(shareDateText("2026-03-04T23:30:00.000Z")).toBe("4 de março de 2026");
    expect(shareDateText("not a date")).toBe("");
    expect(visitedHeadline(1)).toBe("1 país visitado");
    expect(visitedHeadline(12)).toBe("12 países visitados");
  });
});
