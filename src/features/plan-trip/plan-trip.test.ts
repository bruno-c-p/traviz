import { describe, expect, test } from "bun:test";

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
