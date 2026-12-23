import { countryRowOf, searchByName } from "@/features/countries";
import type { CountryRow } from "@/features/countries";
import { tallyMarks } from "@/features/marks/core";
import type { CountryState, Marks, StateColorKey } from "@/features/marks/core";
import { progressModel } from "@/features/stats/core";
import { LIST_CONTINENT_PARAM, LIST_STATE_PARAM } from "@/paths";
import type { ListLink } from "@/paths";

export type ListRow = CountryRow;

export type ListSelection = {
  readonly continent: string | null;
  readonly filters: ReadonlySet<StateColorKey>;
  readonly query: string;
};

export const REACHABLE_STATES = ["visited", "want"] as const satisfies readonly CountryState[];

export type ReachableState = (typeof REACHABLE_STATES)[number];

export type ContinentOption = {
  readonly continent: string | null;
  readonly label: string;
  readonly counts: Readonly<Record<CountryState, number>>;
  readonly total: number;
  readonly placeCount: number;
  readonly reachableWidth: number;
  readonly barWidths: Readonly<Record<ReachableState, number>>;
};

export type ListSectionRows = { readonly continent: string; readonly rows: readonly ListRow[] };

export type ListLayout = {
  readonly heading: string;
  readonly sections: readonly ListSectionRows[];
  readonly results: readonly ListRow[] | null;
  readonly emptyMessage: string | null;
};

export const ALL_COUNTRIES_LABEL = "Todos os países";

export const LIST_FILTERS: readonly { readonly value: StateColorKey; readonly label: string }[] = [
  { value: "visited", label: "Visitado" },
  { value: "want", label: "Quero ir" },
  { value: "not_interested", label: "Sem interesse" },
  { value: "unmarked", label: "Sem marcação" },
];

type ListCountry = {
  readonly code: string;
  readonly name: string;
  readonly continent: string;
  readonly kind: string;
};

export function listRowsOf(
  continents: readonly string[],
  countries: readonly ListCountry[],
): ListRow[] {
  return continents.flatMap((continent) =>
    countries.flatMap((country) =>
      country.continent === continent ? [countryRowOf(country)] : [],
    ),
  );
}

export function continentsOf(rows: readonly ListRow[]): string[] {
  return [...new Set(rows.map((row) => row.continent))];
}

function continentPool(rows: readonly ListRow[], continent: string | null): readonly ListRow[] {
  return continent === null ? rows : rows.filter((row) => row.continent === continent);
}

function percentOf(count: number, total: number): number {
  return total > 0 ? (count / total) * 100 : 0;
}

function continentOption(
  continent: string | null,
  pool: readonly ListRow[],
  marks: Marks,
): ContinentOption {
  const { visited, want, excluded, total, reachableWidth } = progressModel(pool, marks);

  return {
    continent,
    label: continent ?? ALL_COUNTRIES_LABEL,
    counts: { visited, want, not_interested: excluded },
    total,
    placeCount: pool.length,
    reachableWidth,
    barWidths: { visited: percentOf(visited, total), want: percentOf(want, total) },
  };
}

export function continentOptions(rows: readonly ListRow[], marks: Marks): ContinentOption[] {
  return [null, ...continentsOf(rows)].map((continent) =>
    continentOption(continent, continentPool(rows, continent), marks),
  );
}

export function stateCounts(rows: readonly ListRow[], marks: Marks, continent: string | null) {
  return tallyMarks(continentPool(rows, continent), marks);
}

export function searchRows(rows: readonly ListRow[], query: string): ListRow[] {
  return searchByName(rows, query, (row) => row.searchText);
}

export function listLayout(
  rows: readonly ListRow[],
  marks: Marks,
  { continent, filters, query }: ListSelection,
): ListLayout {
  const pool = continentPool(rows, continent);

  const filtered =
    filters.size === 0 ? pool : pool.filter((row) => filters.has(marks[row.code] ?? "unmarked"));

  const trimmedQuery = query.trim();
  const heading = continent ?? ALL_COUNTRIES_LABEL;

  if (trimmedQuery) {
    const results = searchRows(filtered, trimmedQuery);

    return {
      heading,
      sections: [],
      results,
      emptyMessage: results.length > 0 ? null : `Nenhum país encontrado para “${trimmedQuery}”.`,
    };
  }

  const sections = continentsOf(filtered).map((sectionContinent) => ({
    continent: sectionContinent,
    rows: filtered.filter((row) => row.continent === sectionContinent),
  }));

  return {
    heading,
    sections,
    results: null,
    emptyMessage: sections.length > 0 ? null : "Nenhum país corresponde aos filtros escolhidos.",
  };
}

export function toggledFilters(
  filters: ReadonlySet<StateColorKey>,
  value: StateColorKey,
): ReadonlySet<StateColorKey> {
  const next = new Set(filters);

  if (!next.delete(value)) next.add(value);

  return next;
}

export function parseListLink(search: string): ListLink | null {
  const params = new URLSearchParams(search);

  if (!params.has(LIST_CONTINENT_PARAM) && !params.has(LIST_STATE_PARAM)) return null;

  return { continent: params.get(LIST_CONTINENT_PARAM), states: params.getAll(LIST_STATE_PARAM) };
}

export function selectionFromLink(
  link: ListLink,
  continents: readonly string[],
): Pick<ListSelection, "continent" | "filters"> {
  return {
    continent: continents.find((continent) => continent === link.continent) ?? null,
    filters: new Set((link.states ?? []).flatMap((state) => parseListFilter(state) ?? [])),
  };
}

export function parseListFilter(value: string | undefined): StateColorKey | null {
  return LIST_FILTERS.find((filter) => filter.value === value)?.value ?? null;
}
