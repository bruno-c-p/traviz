import { SOVEREIGN_COUNTRIES, compareNames } from "@/features/countries/core";

export const WALL_COUNTRIES = SOVEREIGN_COUNTRIES.toSorted((first, second) =>
  compareNames(first.name, second.name),
);
