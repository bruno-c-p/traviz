import { mountCountrySearch } from "@/features/globe/country-search";
import { mountCountrySheet } from "@/features/globe/country-sheet";
import { decodeCountryRows } from "@/features/countries";
import { countryMeta } from "@/features/globe/globe-countries";
import type { GlobeCountry } from "@/features/globe/globe-countries";
import { escapeClearsSelection } from "@/features/globe/globe-escape";
import { GLOBE_ENGINE_EVENT } from "@/features/globe/globe-engine-contract";
import type { GlobeEngine, RunningGlobe } from "@/features/globe/globe-engine-contract";
import type { GlobeStores } from "@/features/globe/globe-stores";
import {
  GLOBE_ENGINE_SCRIPT_NAME,
  activateLazyScript,
  preloadLazyScript,
} from "@/features/globe/lazy-script";
import { createSelectionStore } from "@/features/globe/selected-country";
import { mountMarkControls } from "@/features/marks";
import type { Marks, MarksStore, TappedChoices } from "@/features/marks";
import { renderProgressCards } from "@/features/stats";
import type { MountedView } from "@/shared/view";
import { moveFocusOffHiddenControl } from "@/shared/focus-rescue";
import { setText } from "@/shared/set-text";

type CountryPanel = {
  readonly name: HTMLElement | null;
  readonly meta: HTMLElement | null;
  readonly closeButton: HTMLElement | null;
  readonly controls: ReturnType<typeof mountMarkControls>;
};

function setHidden(element: HTMLElement | null, isHidden: boolean) {
  if (element !== null) element.hidden = isHidden;
}

function countryPanel(root: HTMLElement, marks: MarksStore, tapped: TappedChoices): CountryPanel {
  return {
    name: root.querySelector<HTMLElement>("[data-country-name]"),
    meta: root.querySelector<HTMLElement>("[data-country-meta]"),
    closeButton: root.querySelector<HTMLElement>("[data-country-close]"),
    controls: mountMarkControls(root, marks, tapped),
  };
}

function showCountry(panel: CountryPanel, country: GlobeCountry) {
  setText(panel.name, country.name);
  setText(panel.meta, countryMeta(country));
  panel.controls.showCountry(country.code, country.name);
}

function shownSearchInput(roots: readonly (HTMLElement | null)[]): HTMLInputElement | undefined {
  return roots
    .flatMap((root) =>
      root === null
        ? []
        : [...root.querySelectorAll<HTMLInputElement>("[data-country-search] input")],
    )
    .find((input) => input.checkVisibility());
}

function moveSearchToTopBar(host: HTMLElement, slot: HTMLElement | null) {
  const tools = host.querySelector<HTMLElement>("[data-globe-top-tools]");

  if (tools === null || slot === null) return;

  slot.append(...tools.children);
  tools.remove();
}

export function mountGlobeView(
  host: HTMLElement,
  marksStore: MarksStore,
  tapped: TappedChoices,
  topBarToolsSlot: HTMLElement | null,
): MountedView {
  const container = host.querySelector<HTMLElement>("[data-globe-host]");
  const card = host.querySelector<HTMLElement>("[data-country-card]");
  const sheetWrapper = host.querySelector<HTMLElement>("[data-country-sheet]");
  const selection = createSelectionStore();

  const stores: GlobeStores = { marks: marksStore, selection };

  const countries = decodeCountryRows(
    host.querySelector("[data-globe-countries]")?.textContent ?? "",
  );

  const countriesByCode = new Map(countries.map((country) => [country.code, country]));
  const clearSelection = () => selection.getState().clearSelection();
  const sheet = sheetWrapper === null ? null : mountCountrySheet(sheetWrapper, clearSelection);
  const cardPanel = card === null ? null : countryPanel(card, marksStore, tapped);
  const sheetPanel = sheetWrapper === null ? null : countryPanel(sheetWrapper, marksStore, tapped);

  const panels = [cardPanel, sheetPanel].flatMap((panel) => (panel === null ? [] : [panel]));

  let globe: RunningGlobe | null = null;
  let isStarting = false;
  let isAwaitingEngine = false;
  let isShown = false;
  let shownMarks: Marks | null = null;

  const renderProgress = () => {
    const { marks } = marksStore.getState();

    if (marks === shownMarks) return;

    shownMarks = marks;
    renderProgressCards(host, countries, marks);
  };

  const renderSelection = () => {
    const country = countriesByCode.get(selection.getState().selectedCode ?? "");
    const focusedBeforeRender = document.activeElement;

    setHidden(card, country === undefined);

    if (card !== null)
      moveFocusOffHiddenControl(
        card,
        focusedBeforeRender,
        shownSearchInput([host, topBarToolsSlot]),
      );

    if (country !== undefined) {
      for (const panel of panels) showCountry(panel, country);
    }

    if (country !== undefined && isShown) sheet?.show();
    else sheet?.hide();
  };

  const startEngine = (engine: GlobeEngine) => {
    if (isStarting || container === null) return;

    isStarting = true;
    engine
      .start(container, stores)
      .then((running) => {
        globe = running;

        if (!isShown) running.pause();
      })
      .catch((cause: unknown) => {
        isStarting = false;
        console.error("The globe could not start.", cause);
      });
  };

  const startEngineWhenShown = () => {
    if (isShown && window.travizGlobeEngine !== undefined) startEngine(window.travizGlobeEngine);
  };

  const requestEngine = () => {
    if (window.travizGlobeEngine !== undefined) {
      startEngine(window.travizGlobeEngine);

      return;
    }

    if (!isAwaitingEngine) {
      isAwaitingEngine = true;
      document.addEventListener(GLOBE_ENGINE_EVENT, startEngineWhenShown, { once: true });
    }

    requestAnimationFrame(() =>
      setTimeout(() => activateLazyScript(document, GLOBE_ENGINE_SCRIPT_NAME), 0),
    );
  };

  for (const search of host.querySelectorAll<HTMLElement>("[data-country-search]")) {
    mountCountrySearch(search, countries, (code) => selection.getState().selectAndFly(code));
  }

  moveSearchToTopBar(host, topBarToolsSlot);
  preloadLazyScript(host, GLOBE_ENGINE_SCRIPT_NAME);

  if (sheetWrapper !== null) document.body.append(sheetWrapper);

  cardPanel?.closeButton?.addEventListener("click", clearSelection);
  sheetPanel?.closeButton?.addEventListener("click", () => sheet?.close());

  host.addEventListener("click", (event) => {
    const zoom =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-zoom]")?.dataset.zoom
        : undefined;

    if (zoom === "in") globe?.zoomIn();
    else if (zoom === "out") globe?.zoomOut();
  });

  document.addEventListener("keydown", (event) => {
    const press = {
      key: event.key,
      wasHandled: event.defaultPrevented,
      isInsideModal:
        sheet?.isOpen() === true ||
        (event.target instanceof Element && event.target.closest("dialog:modal") !== null),
    };

    if (escapeClearsSelection(press, isShown, selection.getState().selectedCode !== null)) {
      clearSelection();
    }
  });

  selection.subscribe((state, previousState) => {
    if (state.selectedCode !== previousState.selectedCode) renderSelection();
  });

  marksStore.subscribe(() => {
    if (isShown) renderProgress();
  });

  return {
    showView: () => {
      isShown = true;
      renderProgress();
      renderSelection();
      globe?.resume();
      requestEngine();
    },
    hideView: () => {
      isShown = false;
      globe?.pause();
      renderSelection();
    },
  };
}
