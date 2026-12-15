import type { SavingScopes } from "@/features/marks/marks-store";

export const LEAVE_WAIT_MS = 8_000;

type SavingSource = {
  readonly getState: () => { readonly saving: SavingScopes };
  readonly subscribe: (listener: () => void) => () => void;
};

type StartTimer = (callback: () => void, milliseconds: number) => () => void;

export function hasUnsavedMarks(saving: SavingScopes): boolean {
  return saving === "all" || saving.length > 0;
}

export function waitForSaves(store: SavingSource, startTimer: StartTimer): Promise<void> {
  if (!hasUnsavedMarks(store.getState().saving)) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      unsubscribe();
      cancelTimer();
      resolve();
    };

    const unsubscribe = store.subscribe(() => {
      if (!hasUnsavedMarks(store.getState().saving)) finish();
    });

    const cancelTimer = startTimer(finish, LEAVE_WAIT_MS);
  });
}

export function waitForSavesInBrowser(store: SavingSource): Promise<void> {
  return waitForSaves(store, (callback, milliseconds) => {
    const timer = setTimeout(callback, milliseconds);

    return () => clearTimeout(timer);
  });
}
