import type { MarkChangeFailure, SyncProblem } from "@/features/marks/marks-sync";
import type { SavingScopes } from "@/features/marks/marks-store";

const PROBLEM_TEXT: Record<MarkChangeFailure, string> = {
  unavailable: "Não foi possível salvar",
  rejected: "Não foi possível salvar",
  "signed-out": "Entre para salvar",
  "other-account": "A conta mudou",
};

export type MarkStatus =
  | { readonly kind: "saving"; readonly text: string }
  | { readonly kind: "problem"; readonly text: string };

export function isScopeSaving(saving: SavingScopes, scope: string): boolean {
  if (scope === "snapshot") return false;

  return saving === "all" || saving.includes(scope);
}

function problemText(problem: SyncProblem): string {
  return problem.scope === "snapshot"
    ? "Não foi possível carregar suas marcações mais recentes."
    : PROBLEM_TEXT[problem.reason];
}

export function markProblem(
  scope: string,
  problems: readonly SyncProblem[],
): Extract<MarkStatus, { kind: "problem" }> | null {
  const problem = problems.find((candidate) => candidate.scope === scope);

  return problem === undefined ? null : { kind: "problem", text: problemText(problem) };
}

export function markStatusText(
  scope: string,
  saving: SavingScopes,
  problems: readonly SyncProblem[],
): MarkStatus | null {
  if (isScopeSaving(saving, scope)) return { kind: "saving", text: "Salvando…" };

  return markProblem(scope, problems);
}
