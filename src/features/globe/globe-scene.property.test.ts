import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { countries } from "@/features/countries";
import type { LngLat } from "@/features/globe/globe-camera";
import { COUNTRY_TOPOLOGY } from "@/features/globe/country-topology.generated";
import { LIGHT_COUNTRY_TOPOLOGY } from "@/features/globe/country-topology-light.generated";
import { buildScene, countryAt } from "@/features/globe/globe-scene";

const datasetCodes = new Set<string>(countries.map((country) => country.code));

const scenes = [
  ["detailed", buildScene(COUNTRY_TOPOLOGY)],
  ["light", buildScene(LIGHT_COUNTRY_TOPOLOGY)],
] as const;

const pointArbitrary: fc.Arbitrary<LngLat> = fc.tuple(
  fc.double({ min: -180, max: 180, noNaN: true }),
  fc.double({ min: -90, max: 90, noNaN: true }),
);

describe("dc1a4fa: a tap on any land picks a country the dataset knows", () => {
  for (const [outlines, scene] of scenes) {
    test(`every point on the ${outlines} outlines is ocean or a dataset country`, () => {
      fc.assert(
        fc.property(pointArbitrary, (point) => {
          const code = countryAt(scene, point);

          expect(code === null || datasetCodes.has(code)).toBe(true);
        }),
        { numRuns: 400 },
      );
    });

    test(`every outlined country on the ${outlines} outlines is a dataset country`, () => {
      const orphans = scene.countries.flatMap(({ code }) =>
        code === null || datasetCodes.has(code) ? [] : [code],
      );

      expect(orphans).toEqual([]);
    });
  }
});
