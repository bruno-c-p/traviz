import { describe, expect, test } from "bun:test";
import {
  CONTINENT_ORDER,
  countries,
  decodeCountryRows,
  encodeCountryRows,
  searchCountries,
} from "@/features/countries";
import {
  continentOptions,
  LIST_FILTERS,
  listLayout,
  listRowsOf,
  parseListFilter,
  parseListLink,
  searchRows,
  selectionFromLink,
  stateCounts,
  toggledFilters,
} from "@/features/country-list/list-model";
import type { ListSelection } from "@/features/country-list/list-model";
import { COUNTRY_STATES, type Marks } from "@/features/marks";
import { seededRandom } from "@/shared/testing/seeded-random";
import { listLinkPath, listPath } from "@/paths";

const rows = listRowsOf(CONTINENT_ORDER, countries);
const everything: ListSelection = { continent: null, filters: new Set(), query: "" };
const names = (list: readonly { name: string }[]) => list.map((row) => row.name);

describe("the list rows", () => {
  test("follow the continent order, then the dataset order, from África do Sul to the French Southern Lands", () => {
    expect(rows).toHaveLength(250);
    expect(rows[0]?.name).toBe("África do Sul");
    expect(rows.at(-1)?.name).toBe("Terras Austrais e Antárticas Francesas");
    expect(names(rows)).toEqual(
      CONTINENT_ORDER.flatMap((continent) =>
        names(countries.filter((country) => country.continent === continent)),
      ),
    );
  });

  test("survive the wire that carries them in the page", () => {
    expect(decodeCountryRows(encodeCountryRows(rows))).toEqual(rows);
  });

  test("hold no character that would break the wire or end its script element", () => {
    expect(encodeCountryRows(rows)).not.toMatch(/[<&]/);
    expect(rows.filter((row) => /[\t\n]/.test(row.name + row.code + row.continent))).toEqual([]);
  });

  test("mark the territories", () => {
    expect(rows.filter((row) => row.isTerritory)).toHaveLength(
      countries.filter((country) => country.kind === "territory").length,
    );
  });
});

describe("searchRows", () => {
  test("ira gives Irã and Iraque, then Emirados Árabes Unidos", () => {
    expect(names(searchRows(rows, "ira"))).toEqual(["Irã", "Iraque", "Emirados Árabes Unidos"]);
  });

  test.each(["a", "an", "Å", "  cote ", "land", "united", "zz", "é", "s", ""])(
    "%p matches searchCountries over the dataset",
    (query) => {
      expect(names(searchRows(rows, query))).toEqual(names(searchCountries(query)));
    },
  );
});

describe("listLayout", () => {
  const marks: Marks = { DZA: "visited", AGO: "want", FRA: "visited", JPN: "not_interested" };

  test("with nothing selected it lists every continent in order under All countries", () => {
    const layout = listLayout(rows, marks, everything);

    expect(layout.heading).toBe("Todos os países");
    expect(layout.results).toBeNull();
    expect(layout.emptyMessage).toBeNull();
    expect(layout.sections.map((section) => section.continent)).toEqual([...CONTINENT_ORDER]);
    expect(layout.sections.flatMap((section) => names(section.rows))).toEqual(names(rows));
  });

  test("a continent limits the rows and names the heading", () => {
    const layout = listLayout(rows, marks, { ...everything, continent: "Europa" });

    expect(layout.heading).toBe("Europa");
    expect(layout.sections.map((section) => section.continent)).toEqual(["Europa"]);
    expect(layout.sections[0]?.rows).toHaveLength(53);
    expect(layout.sections[0]?.rows[0]?.name).toBe("Albânia");
  });

  test("status filters combine, and drop the continents they empty", () => {
    const layout = listLayout(rows, marks, {
      ...everything,
      filters: new Set(["visited", "want"]),
    });

    expect(layout.sections.map((section) => [section.continent, names(section.rows)])).toEqual([
      ["África", ["Angola", "Argélia"]],
      ["Europa", ["França"]],
    ]);
  });

  test("the unmarked filter keeps the countries with no mark", () => {
    const layout = listLayout(rows, marks, { ...everything, filters: new Set(["unmarked"]) });

    expect(layout.sections.flatMap((section) => section.rows)).toHaveLength(246);
  });

  test("a query gives one ranked list inside the continent and the filters", () => {
    const layout = listLayout(rows, marks, {
      continent: "África",
      filters: new Set(["visited", "unmarked"]),
      query: " ma ",
    });

    expect(layout.sections).toEqual([]);
    expect(names(layout.results ?? [])).toEqual(
      names(
        searchCountries(
          "ma",
          countries.filter(
            (country) => country.continent === "África" && marks[country.code] !== "want",
          ),
        ),
      ),
    );
    expect(names(layout.results ?? [])[0]).toBe("Madagascar");
  });

  test("no match says so, for a query and for filters", () => {
    expect(listLayout(rows, marks, { ...everything, query: "qqq" }).emptyMessage).toBe(
      "Nenhum país encontrado para “qqq”.",
    );
    expect(
      listLayout(rows, {}, { ...everything, filters: new Set(["visited"]) }).emptyMessage,
    ).toBe("Nenhum país corresponde aos filtros escolhidos.");
  });
});

describe("counts", () => {
  const marks: Marks = { DZA: "visited", AGO: "want", FRA: "visited", JPN: "not_interested" };

  test("the status counts cover the selected continent and ignore the search", () => {
    expect(stateCounts(rows, marks, null)).toEqual({
      visited: 2,
      want: 1,
      not_interested: 1,
      unmarked: 246,
    });
    expect(stateCounts(rows, marks, "Europa")).toEqual({
      visited: 1,
      want: 0,
      not_interested: 0,
      unmarked: 52,
    });
  });

  test("the continent options count every state of all countries, then of each continent", () => {
    const options = continentOptions(rows, marks);

    expect(options.map((option) => option.label)).toEqual(["Todos os países", ...CONTINENT_ORDER]);
    expect(options[0]?.counts).toEqual({ visited: 2, want: 1, not_interested: 1 });
    expect(options.find((option) => option.continent === "África")?.counts).toEqual({
      visited: 1,
      want: 1,
      not_interested: 0,
    });
  });

  test("a not interested country leaves the total and shrinks the track, as on the globe card", () => {
    const asia = continentOptions(rows, { ...marks, THA: "visited", IND: "want" }).find(
      (option) => option.continent === "Ásia",
    );

    expect(asia).toMatchObject({ total: 49, placeCount: 50, reachableWidth: 98 });
    expect(asia?.barWidths.visited).toBeCloseTo(100 / 49);
    expect(asia?.barWidths.want).toBeCloseTo(100 / 49);
  });

  test("a continent with every country not interested has an empty bar", () => {
    const antarctica = rows.filter((row) => row.continent === "Antártida");

    const noInterest = Object.fromEntries(
      antarctica.map((row) => [row.code, "not_interested" as const]),
    );

    expect(continentOptions(antarctica, noInterest)[0]).toMatchObject({
      total: 0,
      reachableWidth: 0,
      barWidths: { visited: 0, want: 0 },
    });
  });
});

test("toggling a filter adds it, then removes it, without changing the set it was given", () => {
  const none = new Set<never>();
  const visited = toggledFilters(none, "visited");

  expect([...visited]).toEqual(["visited"]);
  expect([...toggledFilters(visited, "want")]).toEqual(["visited", "want"]);
  expect([...toggledFilters(visited, "visited")]).toEqual([]);
  expect(none.size).toBe(0);
});

test("a filter attribute parses to a state key or nothing", () => {
  expect(parseListFilter("unmarked")).toBe("unmarked");
  expect(parseListFilter("everything")).toBeNull();
  expect(parseListFilter(undefined)).toBeNull();
});

describe("the list layout over random marks, every filter set and every continent", () => {
  const filterSets = Array.from({ length: 2 ** LIST_FILTERS.length }, (_, subset) =>
    LIST_FILTERS.filter((_filter, index) => (subset >> index) % 2 === 1).map(
      (filter) => filter.value,
    ),
  );

  test("the sections hold each row that passes the filters exactly once, and every country is a row", () => {
    const random = seededRandom(16);

    expect(rows.map((row) => row.code).toSorted()).toEqual(
      countries.map((country) => country.code).toSorted(),
    );

    for (let run = 0; run < 20; run += 1) {
      const marks: Marks = {};

      for (const row of rows)
        if (random.below(2) === 0) marks[row.code] = random.pick(COUNTRY_STATES);

      for (const filters of filterSets) {
        for (const continent of [null, ...CONTINENT_ORDER]) {
          const layout = listLayout(rows, marks, {
            continent,
            filters: new Set(filters),
            query: "",
          });

          const shown = layout.sections.flatMap((section) => section.rows.map((row) => row.code));

          const expected = rows
            .filter((row) => continent === null || row.continent === continent)
            .filter(
              (row) => filters.length === 0 || filters.includes(marks[row.code] ?? "unmarked"),
            )
            .map((row) => row.code);

          expect(shown).toEqual(expected);
          expect(layout.emptyMessage === null).toBe(expected.length > 0);
        }
      }
    }
  });
});

describe("list links", () => {
  const selectionOfPath = (path: string) => {
    const link = parseListLink(new URL(path, "https://traviz.test").search);

    return link === null ? null : selectionFromLink(link, CONTINENT_ORDER);
  };

  test("a link with no filters is the plain list path and selects nothing", () => {
    expect(listLinkPath({})).toBe(listPath());
    expect(selectionOfPath(listLinkPath({}))).toBeNull();
  });

  test("a continent and states survive the round trip through the address", () => {
    const selection = selectionOfPath(
      listLinkPath({ continent: "América do Norte", states: ["want", "unmarked"] }),
    );

    expect(selection?.continent).toBe("América do Norte");
    expect([...(selection?.filters ?? [])]).toEqual(["want", "unmarked"]);
  });

  test("an unknown continent or state in the address is ignored", () => {
    const selection = selectionOfPath(
      `${listPath()}?continent=Atlântida&state=maybe&state=visited`,
    );

    expect(selection?.continent).toBeNull();
    expect([...(selection?.filters ?? [])]).toEqual(["visited"]);
  });
});
