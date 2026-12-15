import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import worldCountries from "world-countries";

import { countries } from "@/features/countries";
import { alpha2FromFlag, planTripUrl } from "@/features/plan-trip/plan-trip";

const ROTA_URL = "https://rota.example.com";

describe("alpha2FromFlag", () => {
  test("reads the two letters of a flag emoji", () => {
    expect(alpha2FromFlag("🇫🇷")).toBe("FR");
    expect(alpha2FromFlag("🇧🇷")).toBe("BR");
  });

  test("returns null for a flag that is not two regional indicators", () => {
    expect(alpha2FromFlag("🏳️")).toBeNull();
    expect(alpha2FromFlag("")).toBeNull();
    expect(alpha2FromFlag("FR")).toBeNull();
  });

  test("gives every country with a national flag a distinct code", () => {
    const codes = countries.flatMap((country) => alpha2FromFlag(country.flag) ?? []);

    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("planTripUrl", () => {
  test("opens a new trip in Rota with the country's two-letter code", () => {
    expect(planTripUrl(ROTA_URL, "FRA")).toBe("https://rota.example.com/viagens/nova?pais=FR");
    expect(planTripUrl(`${ROTA_URL}/`, "JPN")).toBe(
      "https://rota.example.com/viagens/nova?pais=JP",
    );
  });

  test("keeps a path in the Rota URL", () => {
    expect(planTripUrl("https://example.com/rota/", "FRA")).toBe(
      "https://example.com/rota/viagens/nova?pais=FR",
    );
  });

  test("opens a new trip without a country for a place with no national flag", () => {
    expect(planTripUrl(ROTA_URL, "BES")).toBe("https://rota.example.com/viagens/nova");
  });

  test("returns null for an unknown country or a Rota URL that does not parse", () => {
    expect(planTripUrl(ROTA_URL, "XXX")).toBeNull();
    expect(planTripUrl("not a url", "FRA")).toBeNull();
  });
});

describe("planTripUrl for any Rota address", () => {
  test("stays on Rota's origin, appends the new-trip path to Rota's own path, and sends only the country", () => {
    const flagged = countries.filter((country) => alpha2FromFlag(country.flag) !== null);

    fc.assert(
      fc.property(
        fc.webUrl({
          validSchemes: ["https", "http"],
          withQueryParameters: true,
          withFragments: true,
        }),
        fc.constantFrom(...flagged),
        (rotaUrl, country) => {
          const base = new URL(rotaUrl);
          const trip = new URL(planTripUrl(rotaUrl, country.code) ?? "");

          expect(trip.origin).toBe(base.origin);
          expect(trip.pathname).toBe(`${base.pathname.replace(/\/+$/, "")}/viagens/nova`);
          expect([...trip.searchParams.keys()]).toEqual(["pais"]);
          expect(trip.searchParams.get("pais")).toBe(alpha2FromFlag(country.flag));
          expect(trip.hash).toBe("");
        },
      ),
    );
  });

  test("every flag spells the ISO two-letter code that the source dataset gives the same country", () => {
    const alpha2ByCode = new Map(worldCountries.map((country) => [country.cca3, country.cca2]));

    const wrongFlags = countries.flatMap((country) => {
      const alpha2 = alpha2FromFlag(country.flag);

      return alpha2 === null || alpha2 === alpha2ByCode.get(country.code) ? [] : [country.code];
    });

    expect(wrongFlags).toEqual([]);
  });
});
