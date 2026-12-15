import { describe, expect, test } from "bun:test";
import { SOVEREIGN_COUNTRIES, countries, searchCountries } from "@/features/countries/countries";
import { compareNames, normalizeSearchText } from "@/features/countries/search-by-name";

const ASCII_LOWERCASE = /^[\x20-\x7e]*$/;

describe("country dataset invariants", () => {
  test("195 entries are sovereign: the 193 UN members plus the observer states Vatican City, which world-countries already lists as a UN member, and Palestine, which the generator adds by code", () => {
    const sovereignCodes = new Set(SOVEREIGN_COUNTRIES.map((country) => country.code));

    expect(SOVEREIGN_COUNTRIES).toHaveLength(195);
    expect(sovereignCodes.has("VAT")).toBe(true);
    expect(sovereignCodes.has("PSE")).toBe(true);
  });

  test("every sovereign entry has a globe label, Palestine included", () => {
    const missingLabel = SOVEREIGN_COUNTRIES.flatMap((country) =>
      country.hasGlobeLabel ? [] : [country.code],
    );

    expect(missingLabel).toEqual([]);
  });

  test("every entry is found by searching its own name", () => {
    const unsearchable = countries.flatMap((country) =>
      searchCountries(country.name).includes(country) ? [] : [country.code],
    );

    expect(unsearchable).toEqual([]);
  });

  test("every center is a longitude and latitude on the globe", () => {
    const offGlobe = countries.flatMap(({ code, center: [longitude, latitude] }) =>
      Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90 ? [] : [code],
    );

    expect(offGlobe).toEqual([]);
  });

  test("every name typed without accents or capitals is found, since each one folds to plain ASCII", () => {
    const unfoldable = countries.flatMap((country) =>
      ASCII_LOWERCASE.test(normalizeSearchText(country.name)) ? [] : [country.code],
    );

    expect(unfoldable).toEqual([]);
  });

  test("search lists every match group in the same Portuguese order as the list, whatever the device language", () => {
    const queries = [...new Set(countries.map((country) => country.name.slice(0, 2)))];

    const misordered = queries.filter((query) => {
      const names = searchCountries(query).map((country) => country.name);

      const prefixed = names.filter((name) =>
        normalizeSearchText(name).startsWith(normalizeSearchText(query)),
      );

      const inner = names.slice(prefixed.length);

      return [prefixed, inner].some(
        (group) => group.join("|") !== group.toSorted(compareNames).join("|"),
      );
    });

    expect(misordered).toEqual([]);
  });

  test("the name order is Portuguese even where a Polish or Swedish device would sort differently", () => {
    expect(compareNames("Bósnia e Herzegovina", "Botsuana")).toBeLessThan(0);
    expect(new Intl.Collator("pl").compare("Bósnia e Herzegovina", "Botsuana")).toBeGreaterThan(0);
    expect(compareNames("Ilhas Åland", "Ilhas Cayman")).toBeLessThan(0);
    expect(new Intl.Collator("sv").compare("Ilhas Åland", "Ilhas Cayman")).toBeGreaterThan(0);
  });
});
