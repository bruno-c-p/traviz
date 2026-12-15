import { describe, expect, test } from "bun:test";
import type { SavingScopes } from "@/features/marks/marks-store";
import { LEAVE_WAIT_MS, hasUnsavedMarks, waitForSaves } from "@/features/marks/wait-for-saves";
import { createStore } from "@/shared/store";

function savingStore(saving: SavingScopes) {
  return createStore<{ saving: SavingScopes }>(() => ({ saving }));
}

function fakeTimer() {
  const timers: { readonly callback: () => void; readonly milliseconds: number }[] = [];
  let cancelled = 0;

  const startTimer = (callback: () => void, milliseconds: number) => {
    timers.push({ callback, milliseconds });

    return () => {
      cancelled += 1;
    };
  };

  return { startTimer, timers, cancelled: () => cancelled };
}

const isSettled = async (promise: Promise<void>) => {
  let settled = false;

  void promise.then(() => {
    settled = true;
  });
  await Promise.resolve();
  await Promise.resolve();

  return settled;
};

describe("hasUnsavedMarks", () => {
  test("a pending reset or any pending country counts as unsaved", () => {
    expect(hasUnsavedMarks("all")).toBe(true);
    expect(hasUnsavedMarks(["FRA"])).toBe(true);
    expect(hasUnsavedMarks([])).toBe(false);
  });
});

describe("waitForSaves", () => {
  test("resolves at once when nothing is waiting to save", async () => {
    const timer = fakeTimer();

    expect(await isSettled(waitForSaves(savingStore([]), timer.startTimer))).toBe(true);
    expect(timer.timers).toEqual([]);
  });

  test("waits until the queued marks are saved", async () => {
    const store = savingStore(["FRA", "DEU"]);
    const timer = fakeTimer();
    const waiting = waitForSaves(store, timer.startTimer);

    expect(await isSettled(waiting)).toBe(false);

    store.setState({ saving: ["DEU"] });

    expect(await isSettled(waiting)).toBe(false);

    store.setState({ saving: [] });

    expect(await isSettled(waiting)).toBe(true);
    expect(timer.cancelled()).toBe(1);
  });

  test("gives up once the wait runs out", async () => {
    const timer = fakeTimer();
    const waiting = waitForSaves(savingStore("all"), timer.startTimer);

    expect(timer.timers.map((entry) => entry.milliseconds)).toEqual([LEAVE_WAIT_MS]);

    timer.timers[0]?.callback();

    expect(await isSettled(waiting)).toBe(true);
  });
});
