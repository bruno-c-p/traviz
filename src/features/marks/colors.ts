export type CountryState = "visited" | "want" | "not_interested";

export type Marks = Record<string, CountryState>;

export const COUNTRY_STATES: readonly CountryState[] = ["visited", "want", "not_interested"];

export type StateColorKey = CountryState | "unmarked";

export const STATE_COLORS: Record<StateColorKey, string> = {
  visited: "var(--color-visited)",
  want: "var(--color-want)",
  not_interested: "color-mix(in oklab, var(--color-ink) 30%, var(--color-canvas))",
  unmarked: "var(--color-line)",
};

export const STATE_LABELS: Record<CountryState, string> = {
  visited: "Visitado",
  want: "Quero ir",
  not_interested: "Sem interesse",
};

export const STATE_HINTS: Record<CountryState, string> = {
  visited: "Já estive lá",
  want: "Entra na lista de desejos",
  not_interested: "Fica fora dos planos",
};
