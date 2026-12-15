import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { countries } from "@/features/countries";
import { alpha2FromFlag, planTripUrl } from "@/features/plan-trip/plan-trip";

const NEW_TRIP_PATH = "/viagens/nova";
const REGIONAL_INDICATOR_A = 0x1f1e6;

const letterArbitrary = fc
  .integer({ min: 0, max: 25 })
  .map((offset) => String.fromCodePoint(65 + offset));

const pathSegmentArbitrary = fc.stringMatching(/^[a-z0-9-]{1,8}$/);

const rotaUrlArbitrary = fc
  .record({
    host: fc.constantFrom("rota.example.com", "example.com", "localhost:4321", "127.0.0.1:8080"),
    scheme: fc.constantFrom("https", "http"),
    segments: fc.array(pathSegmentArbitrary, { maxLength: 3 }),
    trailingSlashes: fc.integer({ min: 0, max: 3 }),
    query: fc.option(fc.stringMatching(/^[a-z]{1,4}=[a-z0-9]{1,4}$/)),
    hash: fc.option(fc.stringMatching(/^[a-z]{1,6}$/)),
  })
  .map(({ host, scheme, segments, trailingSlashes, query, hash }) => ({
    rotaUrl: [
      `${scheme}://${host}`,
      segments.map((segment) => `/${segment}`).join(""),
      "/".repeat(trailingSlashes),
      query === null ? "" : `?${query}`,
      hash === null ? "" : `#${hash}`,
    ].join(""),
    origin: `${scheme}://${host}`,
    basePath: segments.map((segment) => `/${segment}`).join(""),
  }));

const countryArbitrary = fc.constantFrom(...countries);

describe("5d9fa17: every country opens a new Rota trip under the configured URL", () => {
  test("a flag's two regional indicators read back as the letters they were made from", () => {
    fc.assert(
      fc.property(letterArbitrary, letterArbitrary, (first, second) => {
        const flag = [first, second]
          .map((letter) => String.fromCodePoint(REGIONAL_INDICATOR_A + letter.charCodeAt(0) - 65))
          .join("");

        expect(alpha2FromFlag(flag)).toBe(`${first}${second}`);
      }),
    );
  });

  test("the trip URL keeps the Rota origin and path, drops its query and hash, and names the country only when it has a flag", () => {
    fc.assert(
      fc.property(rotaUrlArbitrary, countryArbitrary, ({ rotaUrl, origin, basePath }, country) => {
        const tripUrl = planTripUrl(rotaUrl, country.code);

        expect(tripUrl).not.toBeNull();

        const url = new URL(tripUrl ?? "");
        const alpha2 = alpha2FromFlag(country.flag);

        expect(url.origin).toBe(new URL(origin).origin);
        expect(url.pathname).toBe(`${basePath}${NEW_TRIP_PATH}`);
        expect(url.hash).toBe("");
        expect([...url.searchParams]).toEqual(alpha2 === null ? [] : [["pais", alpha2]]);
      }),
    );
  });

  test("a code outside the dataset never opens a trip", () => {
    const knownCodes = new Set<string>(countries.map((country) => country.code));

    fc.assert(
      fc.property(
        rotaUrlArbitrary,
        fc.stringMatching(/^[A-Z]{3}$/).filter((code) => !knownCodes.has(code)),
        ({ rotaUrl }, code) => {
          expect(planTripUrl(rotaUrl, code)).toBeNull();
        },
      ),
    );
  });
});
