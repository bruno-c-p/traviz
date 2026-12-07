import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { countries } from "@/features/countries";
import { COUNTRY_STATES, tallyMarks, tallyTotal } from "@/features/marks/core";
import type { Marks } from "@/features/marks/core";
import { CONTINENT_POOLS } from "@/features/stats/continent-pools";
import { progressModel } from "@/features/stats/progress-model";
import { statsModel, type ContinentCodes } from "@/features/stats/stats-model";

const ALL_CODES = countries.map((country) => country.code);

const marksArbitrary: fc.Arbitrary<Marks> = fc.dictionary(
  fc.oneof(fc.constantFrom(...ALL_CODES), fc.stringMatching(/^[A-Z]{3}$/)),
  fc.constantFrom(...COUNTRY_STATES),
);

const poolsArbitrary: fc.Arbitrary<ContinentCodes[]> = fc
  .tuple(fc.shuffledSubarray(ALL_CODES), fc.array(fc.nat(), { maxLength: 7 }))
  .map(([codes, cuts]) => {
    const edges = [
      ...new Set([0, ...cuts.map((cut) => cut % (codes.length + 1)), codes.length]),
    ].toSorted((left, right) => left - right);

    return edges.slice(1).map((end, index) => ({
      continent: `continent-${index}`,
      countries: codes.slice(edges[index], end).map((code) => ({ code })),
    }));
  });

const densePoolsArbitrary = fc
  .tuple(poolsArbitrary, fc.double({ min: 0, max: 1, noNaN: true }))
  .chain(([pools, density]) => {
    const codes = pools.flatMap((pool) => pool.countries.map((country) => country.code));

    return fc
      .tuple(
        fc.constant(pools),
        fc.array(fc.constantFrom(...COUNTRY_STATES), {
          minLength: codes.length,
          maxLength: codes.length,
        }),
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), {
          minLength: codes.length,
          maxLength: codes.length,
        }),
      )
      .map(([poolsAgain, states, draws]): [ContinentCodes[], Marks] => {
        const marks: Marks = {};

        codes.forEach((code, index) => {
          const state = states[index];

          if (state !== undefined && (draws[index] ?? 1) < density) marks[code] = state;
        });

        return [poolsAgain, marks];
      });
  });

describe("d69cbc5: a continent bar never overflows", () => {
  test("every share is a percentage and the shares never add past 100", () => {
    fc.assert(
      fc.property(densePoolsArbitrary, ([pools, marks]) => {
        for (const continent of statsModel(pools, marks).continents) {
          for (const share of continent.shares) {
            expect(share).toBeGreaterThanOrEqual(0);
            expect(share).toBeLessThanOrEqual(100);
          }

          expect(continent.shares.reduce((total, share) => total + share, 0)).toBeLessThanOrEqual(
            100 + 1e-9,
          );
        }
      }),
    );
  });

  test("a stored state the app does not know counts as unmarked", () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(ALL_CODES, { maxLength: 30 }),
        fc.dictionary(fc.constantFrom(...ALL_CODES), fc.string()),
        (codes, stored) => {
          const pool = codes.map((code) => ({ code }));
          const tally = tallyMarks(pool, stored);

          const known = codes.filter((code) =>
            COUNTRY_STATES.some((state) => state === stored[code]),
          ).length;

          expect(tallyTotal(tally)).toBe(pool.length);
          expect(tally.unmarked).toBe(pool.length - known);
        },
      ),
    );
  });
});

describe("e7de461 and a45c52f: the headline and the panel count the same places", () => {
  test("the stats headline and the progress card agree on any marks", () => {
    fc.assert(
      fc.property(poolsArbitrary, marksArbitrary, (pools, marks) => {
        const stats = statsModel(pools, marks);

        const progress = progressModel(
          pools.flatMap((pool) => pool.countries),
          marks,
        );

        expect(stats.visited).toBe(progress.visited);
        expect(stats.want).toBe(progress.want);
        expect(stats.excluded).toBe(progress.excluded);
        expect(stats.reachableWidth).toBe(progress.reachableWidth);
        expect(stats.totalText).toBe(`de ${progress.total} · ${progress.percentText}`);
      }),
    );
  });

  test("the headline counts every place once, and a not interested place only leaves the total", () => {
    fc.assert(
      fc.property(marksArbitrary, (marks) => {
        const stats = statsModel(CONTINENT_POOLS, marks);
        const progress = progressModel(countries, marks);

        expect(progress.total + progress.excluded).toBe(countries.length);
        expect(stats.excluded).toBe(
          countries.filter((country) => marks[country.code] === "not_interested").length,
        );
        expect(progress.visited).toBeLessThanOrEqual(progress.total);
      }),
    );
  });
});
