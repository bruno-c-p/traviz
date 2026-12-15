import type { SignInStep } from "@/features/auth/password-sign-in";

export const INPUT_CLASS =
  "h-12 w-full rounded-full border border-line bg-canvas px-4 text-base text-ink placeholder:text-ink/60 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/30 disabled:opacity-60 aria-invalid:border-ink aria-invalid:focus:ring-ink";

export const PRIMARY_ACTION_CLASS =
  "mt-2 min-h-12 w-full rounded-full bg-ink px-6 text-sm font-semibold text-canvas pressable hover:bg-ink/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 disabled:opacity-60";

export const TEXT_ACTION_CLASS =
  "min-h-12 rounded-full px-3 text-sm font-semibold text-ink underline decoration-line underline-offset-4 pressable hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-60";

export const LABEL_CLASS = "text-sm text-ink";

export const ERROR_CLASS = "px-1 text-sm font-semibold text-ink";

export const HINT_CLASS = "px-1 text-xs text-ink/60";

export const SUBMIT_LABELS: Record<SignInStep, string> = {
  credentials: "Continuar",
  code: "Confirmar código",
  "new-password": "Salvar senha e entrar",
};

export const BUSY_LABEL = "Só um momento…";
