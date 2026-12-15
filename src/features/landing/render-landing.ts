import {
  LAST_PICK_CLASS,
  LAST_PICK_CLEARED_CLASS,
  NAME_PAINT_CLASS,
  STATE_FILLS,
} from "@/features/landing/landing-classes";
import { nextState } from "@/features/landing/landing-marks";
import type { LandingState } from "@/features/landing/landing-store";
import {
  changedCodes,
  clearLabel,
  stateSuffix,
  tallyAnnouncement,
} from "@/features/landing/landing-view";
import type { WallCountry } from "@/features/landing/landing-view";
import { COUNTRY_STATES, tallyMarks } from "@/features/marks/core";
import type { CountryState, Marks } from "@/features/marks/core";
import { cn } from "@/shared/cn";

export type WallEntry = WallCountry & { button: HTMLButtonElement };

function elements(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)];
}

function setText(root: ParentNode, selector: string, text: string) {
  const element = root.querySelector(selector);

  if (element) element.textContent = text;
}

function stateNamed(name: string | undefined): CountryState | undefined {
  return COUNTRY_STATES.find((state) => state === name);
}

function paintName(entry: WallEntry, state: CountryState | undefined) {
  const label = entry.button.querySelector("[data-state-label]");

  entry.button.dataset.next = nextState(state) ?? "unmarked";
  entry.button.querySelector("[data-paint]")?.remove();

  if (label) label.textContent = stateSuffix(state);

  if (!state) return;

  const paint = document.createElement("span");

  paint.dataset.paint = "";
  paint.ariaHidden = "true";
  paint.className = cn(NAME_PAINT_CLASS, STATE_FILLS[state]);
  paint.textContent = entry.name;
  entry.button.insertBefore(paint, label);
}

function renderWall(wall: readonly WallEntry[], previous: Marks, marks: Marks) {
  const changed = new Set(changedCodes(previous, marks));

  for (const entry of wall) {
    if (changed.has(entry.code)) paintName(entry, marks[entry.code]);
  }
}

function renderTallies(wall: readonly WallEntry[], state: LandingState) {
  const total = tallyMarks(wall, state.marks);

  for (const count of elements("[data-count]")) {
    const counted = stateNamed(count.dataset.count);

    if (counted) count.textContent = String(total[counted]);
  }

  for (const button of elements("[data-clear]")) {
    button.classList.toggle("invisible", total.unmarked === wall.length);
  }

  for (const label of elements("[data-clear-label]")) {
    label.textContent = clearLabel(state.isSample);
  }

  setText(document, "[data-announcer]", tallyAnnouncement(total, wall.length));
}

function lastPickChip(slot: Element, isSamePick: boolean): Element {
  if (isSamePick && slot.firstElementChild) return slot.firstElementChild;

  const chip = document.createElement("p");

  chip.ariaHidden = "true";
  slot.replaceChildren(chip);

  return chip;
}

function renderLastPick(wall: readonly WallEntry[], previous: LandingState, state: LandingState) {
  const slot = document.querySelector("[data-last-pick]");
  const focus = state.focus;

  if (!slot || !focus) return;

  const mark = state.marks[focus.code];
  const chip = lastPickChip(slot, focus === previous.focus);

  chip.className = cn(LAST_PICK_CLASS, mark ? STATE_FILLS[mark] : LAST_PICK_CLEARED_CLASS);
  chip.textContent = wall.find((entry) => entry.code === focus.code)?.name ?? "";
}

export function renderLanding(
  wall: readonly WallEntry[],
  previous: LandingState,
  state: LandingState,
) {
  renderWall(wall, previous.marks, state.marks);
  renderTallies(wall, state);
  renderLastPick(wall, previous, state);
}
