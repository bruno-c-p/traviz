export type CountryState = "visited" | "want" | "not_interested";

export type Marks = Record<string, CountryState>;

export const COUNTRY_STATES: readonly CountryState[] = ["visited", "want", "not_interested"];

export type StateColorKey = CountryState | "unmarked";

export const STATE_COLORS: Record<StateColorKey, string> = {
  visited: "var(--color-primary)",
  want: "var(--color-want)",
  not_interested: "var(--color-skip)",
  unmarked: "var(--color-land)",
};

export const STATE_LABELS: Record<CountryState, string> = {
  visited: "Visitado",
  want: "Quero ir",
  not_interested: "Sem interesse",
};

export const STATE_HINTS: Record<CountryState, string> = {
  visited: "Já estive lá",
  want: "Está nos seus planos",
  not_interested: "Fica fora dos planos",
};
