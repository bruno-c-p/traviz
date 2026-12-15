import { describe, expect, test } from "bun:test";
import { countries } from "@/features/countries";
import { progressModel, progressTotalText } from "@/features/stats/progress-model";

const POOL = [{ code: "FRA" }, { code: "JPN" }, { code: "BRA" }, { code: "KEN" }];

describe("progress card numbers", () => {
  test("counts visited against the places left once not interested ones are taken out", () => {
    const model = progressModel(POOL, { FRA: "visited", JPN: "want", BRA: "not_interested" });

    expect(model).toMatchObject({
      visited: 1,
      want: 1,
      total: 3,
      excluded: 1,
      percentText: "33,3%",
      reachableWidth: 75,
      summary: "1 de 3 lugares visitados. Ver todas as estatísticas",
    });
    expect(model.visitedOffset).toBeCloseTo(-66.667, 2);
  });

  test("no marks leaves a full-width track with an empty bar", () => {
    expect(progressModel(POOL, {})).toMatchObject({
      visited: 0,
      total: 4,
      excluded: 0,
      percentText: "0,0%",
      reachableWidth: 100,
      visitedOffset: -100,
    });
  });

  test("every place marked not interested divides by nothing", () => {
    const model = progressModel([{ code: "FRA" }], { FRA: "not_interested" });

    expect(model).toMatchObject({ total: 0, percentText: "0,0%", reachableWidth: 0 });
  });

  test("an empty pool keeps the track full", () => {
    expect(progressModel([], {}).reachableWidth).toBe(100);
  });

  test("a mark for a code outside the pool is not counted", () => {
    expect(progressModel(POOL, { XXX: "visited" }).visited).toBe(0);
  });

  test("counts the whole dataset, 250 places, for the progress card", () => {
    const marks = { FRA: "visited", JPN: "visited", BRA: "want", ATA: "not_interested" } as const;
    const model = progressModel(countries, marks);

    expect([model.visited, model.want, model.total, model.excluded]).toEqual([2, 1, 249, 1]);
    expect(model.percentText).toBe("0,8%");
  });

  test("the panel and the peek word the total differently", () => {
    const model = progressModel(POOL, { FRA: "visited" });

    expect(progressTotalText(model, "panel")).toBe("de 4 · 25,0%");
    expect(progressTotalText(model, "peek")).toBe("/ 4 visitados");
  });

  test("reads 0,0% only with nothing visited and 100,0% only with everything visited, for every pool up to the whole dataset", () => {
    const misleading: string[] = [];

    for (let total = 1; total <= countries.length; total += 1) {
      const pool = countries.slice(0, total);

      for (let visited = 0; visited <= total; visited += 1) {
        const marks = Object.fromEntries(
          pool.slice(0, visited).map((country) => [country.code, "visited" as const]),
        );

        const { percentText } = progressModel(pool, marks);

        if ((percentText === "0,0%") !== (visited === 0)) misleading.push(`${visited}/${total}`);

        if ((percentText === "100,0%") !== (visited === total))
          misleading.push(`${visited}/${total}`);
      }
    }

    expect(misleading).toEqual([]);
  });
});
