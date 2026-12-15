import { expect, test } from "bun:test";
import { moveFocusOffHiddenControl } from "@/shared/focus-rescue";

type FakeControl = { readonly closest: () => object | null };

function fakeControl(isHidden: boolean): FakeControl {
  return { closest: () => (isHidden ? {} : null) };
}

function fakeScope(members: readonly FakeControl[]) {
  return { contains: (control: FakeControl) => members.includes(control) };
}

function fakeFallback() {
  const fallback = { focusCount: 0, focus: () => fallback.focusCount++ };

  return fallback;
}

test("focus moves to the fallback when the focused control in scope was hidden", () => {
  const control = fakeControl(true);
  const fallback = fakeFallback();

  moveFocusOffHiddenControl(fakeScope([control]), control, fallback);

  expect(fallback.focusCount).toBe(1);
});

test("focus stays when the focused control is still shown", () => {
  const control = fakeControl(false);
  const fallback = fakeFallback();

  moveFocusOffHiddenControl(fakeScope([control]), control, fallback);

  expect(fallback.focusCount).toBe(0);
});

test("focus stays when the hidden control was outside the scope", () => {
  const fallback = fakeFallback();

  moveFocusOffHiddenControl(fakeScope([]), fakeControl(true), fallback);

  expect(fallback.focusCount).toBe(0);
});

test("nothing happens when nothing had focus", () => {
  const fallback = fakeFallback();

  moveFocusOffHiddenControl(fakeScope([]), null, fallback);

  expect(fallback.focusCount).toBe(0);
});
