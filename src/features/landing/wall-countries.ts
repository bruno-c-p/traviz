import { SOVEREIGN_COUNTRIES } from "@/features/countries/core";

export const WALL_COUNTRIES = SOVEREIGN_COUNTRIES.toSorted((first, second) =>
  first.name.localeCompare(second.name, "pt-BR"),
);
