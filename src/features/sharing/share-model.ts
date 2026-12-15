import {
  CONTINENT_ORDER,
  COUNTRIES_BY_CODE,
  compareNames,
  countryCenter,
} from "@/features/countries";
import type { Continent } from "@/features/countries";
import { COUNTRY_STATES } from "@/features/marks/core";
import type { CountryState, Marks } from "@/features/marks/core";

export type ShareCountry = { readonly code: string; readonly name: string; readonly flag: string };

export type ShareContinent = {
  readonly continent: Continent;
  readonly countries: readonly ShareCountry[];
};

export type ShareGroup = {
  readonly state: CountryState;
  readonly count: number;
  readonly continents: readonly ShareContinent[];
};

export type ShareCenter = [longitude: number, latitude: number];

const FALLBACK_CENTER: ShareCenter = [15, 20];
const MAX_CENTER_LATITUDE = 50;
const DEGREES = 180 / Math.PI;

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function shareDateText(createdAt: string): string {
  const date = new Date(createdAt);

  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function shareCounts(marks: Marks): Record<CountryState, number> {
  const counts: Record<CountryState, number> = { visited: 0, want: 0, not_interested: 0 };

  for (const [code, state] of Object.entries(marks))
    if (COUNTRIES_BY_CODE.has(code)) counts[state] += 1;

  return counts;
}

export function shareGroups(marks: Marks): ShareGroup[] {
  return COUNTRY_STATES.flatMap((state) => {
    const marked = Object.entries(marks).flatMap(([code, mark]) => {
      const country = COUNTRIES_BY_CODE.get(code);

      return mark === state && country !== undefined ? [country] : [];
    });

    if (marked.length === 0) return [];

    const continents = CONTINENT_ORDER.flatMap((continent) => {
      const countries = marked
        .filter((country) => country.continent === continent)
        .map(({ code, name, flag }) => ({ code, name, flag }))
        .toSorted((left, right) => compareNames(left.name, right.name));

      return countries.length === 0 ? [] : [{ continent, countries }];
    });

    return [{ state, count: marked.length, continents }];
  });
}

function meanCenter(codes: readonly string[]): ShareCenter | null {
  let x = 0;
  let y = 0;
  let z = 0;

  for (const code of codes) {
    const center = countryCenter(code);

    if (center === null) continue;

    const longitude = center[0] / DEGREES;
    const latitude = center[1] / DEGREES;

    x += Math.cos(latitude) * Math.cos(longitude);
    y += Math.cos(latitude) * Math.sin(longitude);
    z += Math.sin(latitude);
  }

  if (Math.hypot(x, y, z) < 1e-9) return null;

  const latitude = Math.atan2(z, Math.hypot(x, y)) * DEGREES;

  return [
    Math.round(Math.atan2(y, x) * DEGREES * 10) / 10,
    Math.round(Math.max(-MAX_CENTER_LATITUDE, Math.min(MAX_CENTER_LATITUDE, latitude)) * 10) / 10,
  ];
}

export function shareCenter(marks: Marks): ShareCenter {
  const entries = Object.entries(marks);
  const visited = entries.filter(([, state]) => state === "visited").map(([code]) => code);

  return meanCenter(visited) ?? meanCenter(entries.map(([code]) => code)) ?? FALLBACK_CENTER;
}

export function visitedHeadline(visited: number): string {
  return `${visited} ${visited === 1 ? "país visitado" : "países visitados"}`;
}
