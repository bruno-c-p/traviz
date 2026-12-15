import { createDangerZone, showsResetDone } from "@/features/marks/danger-zone";
import type { DangerZoneView } from "@/features/marks/danger-zone";
import { mountMarkStatusLine } from "@/features/marks/mark-status-line";
import type { MarksStore } from "@/features/marks/marks-store";
import { moveFocusOffHiddenControl } from "@/shared/focus-rescue";

const RESET_SCOPE = "all-marks";

export function mountDangerZone(section: HTMLElement, store: MarksStore) {
  const confirmation = section.querySelector<HTMLElement>("[data-reset-confirmation]");
  const askButton = section.querySelector<HTMLElement>("[data-reset-ask]");
  const status = section.querySelector<HTMLElement>("[data-reset-status]");
  const done = section.querySelector<HTMLElement>("[data-reset-done]");
  const cancelButton = section.querySelector<HTMLElement>("[data-reset-cancel]");

  if (!confirmation || !askButton || !status || !done || !cancelButton) return () => {};

  const hasResetProblem = () =>
    store.getState().problems.some((problem) => problem.scope === RESET_SCOPE);

  const show = (view: DangerZoneView) => {
    const focusedBeforeRender = document.activeElement;

    confirmation.hidden = !view.isConfirming;
    askButton.hidden = view.isConfirming;
    done.hidden = !showsResetDone(view, store.getState().saving === "all", hasResetProblem());
    moveFocusOffHiddenControl(
      section,
      focusedBeforeRender,
      view.isConfirming ? cancelButton : askButton,
    );
  };

  const dangerZone = createDangerZone({
    resetAll: () => store.getState().resetAll(),
    show,
  });

  askButton.addEventListener("click", dangerZone.askToReset);

  confirmation
    .querySelector("[data-reset-confirm]")
    ?.addEventListener("click", dangerZone.confirmReset);

  cancelButton.addEventListener("click", dangerZone.cancel);
  mountMarkStatusLine(status, store, RESET_SCOPE, "text-sm");
  store.subscribe(() => show(dangerZone.view()));

  return dangerZone.forget;
}
