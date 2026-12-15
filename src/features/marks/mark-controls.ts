import { COUNTRY_STATES } from "@/features/marks/colors";
import type { CountryState } from "@/features/marks/colors";
import { busyChoice } from "@/features/marks/busy-choice";
import type { TappedChoice } from "@/features/marks/busy-choice";
import { markProblem } from "@/features/marks/mark-status";
import type { MarksStore } from "@/features/marks/marks-store";
import { planTripLinkPath } from "@/paths";
import { moveFocusOffHiddenControl } from "@/shared/focus-rescue";

function parseCountryState(value: string | undefined): CountryState | undefined {
  return COUNTRY_STATES.find((countryState) => countryState === value);
}

function pressedButton(event: Event): HTMLButtonElement | null {
  return event.target instanceof Element ? event.target.closest("button") : null;
}

export function mountMarkControls(root: HTMLElement, store: MarksStore) {
  const group = root.querySelector<HTMLElement>("[data-mark-choices]");
  const choices = [...root.querySelectorAll<HTMLButtonElement>("button[data-state]")];
  const clearButton = root.querySelector<HTMLButtonElement>("button[data-clear-mark]");
  const status = root.querySelector<HTMLElement>("[data-mark-status]");
  const statusText = status?.querySelector<HTMLElement>("[data-status-text]") ?? null;
  const dismissButton = status?.querySelector<HTMLButtonElement>("[data-status-dismiss]") ?? null;
  const planTripLink = root.querySelector<HTMLAnchorElement>("a[data-plan-trip]");
  let shownCode: string | null = null;
  let tapped: TappedChoice | null = null;

  const render = () => {
    if (shownCode === null) return;

    const focusedBeforeRender = document.activeElement;
    const { marks, saving, problems } = store.getState();
    const shownState = marks[shownCode];
    const problem = markProblem(shownCode, problems);
    const busyState = busyChoice(tapped, shownCode, saving);

    if (busyState === undefined) tapped = null;

    for (const choice of choices) {
      choice.setAttribute("aria-pressed", choice.dataset.state === shownState ? "true" : "false");

      if (choice.dataset.state === busyState) choice.setAttribute("aria-busy", "true");
      else choice.removeAttribute("aria-busy");
    }

    if (clearButton !== null) clearButton.hidden = shownState === undefined;

    if (planTripLink !== null) {
      planTripLink.hidden = shownState !== "want";
      planTripLink.href = planTripLinkPath(shownCode);
    }

    if (status !== null && statusText !== null) {
      status.hidden = problem === null;
      statusText.textContent = problem?.text ?? "";
    }

    moveFocusOffHiddenControl(
      root,
      focusedBeforeRender,
      choices.find((choice) => choice.dataset.state === shownState) ?? choices[0],
    );
  };

  root.addEventListener("click", (event) => {
    const button = pressedButton(event);
    const { marks, mark, clear, dismissProblem } = store.getState();

    if (button === null || shownCode === null || !root.contains(button)) return;

    const choice = parseCountryState(button.dataset.state);

    tapped = choice === undefined ? null : { code: shownCode, state: choice };

    if (choice !== undefined && marks[shownCode] === choice) clear(shownCode);
    else if (choice !== undefined) mark(shownCode, choice);
    else if (button === clearButton) clear(shownCode);
    else if (button === dismissButton) dismissProblem(shownCode);
  });

  store.subscribe(render);

  return {
    showCountry: (code: string, name: string) => {
      shownCode = code;
      group?.setAttribute("data-code", code);
      group?.setAttribute("aria-label", `Marcar ${name}`);
      render();
    },
  };
}
