import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { reloadWhenStale, STALE_AFTER_MS } from "@/features/app-shell/resume-reload";

type Event =
  | { readonly kind: "hide" }
  | { readonly kind: "show" }
  | { readonly kind: "wait"; readonly milliseconds: number }
  | { readonly kind: "network"; readonly isOnline: boolean };

const eventArbitrary: fc.Arbitrary<Event> = fc.oneof(
  fc.constant({ kind: "hide" as const }),
  fc.constant({ kind: "show" as const }),
  fc
    .integer({ min: 0, max: 2 * STALE_AFTER_MS })
    .map((milliseconds) => ({ kind: "wait" as const, milliseconds })),
  fc.boolean().map((isOnline) => ({ kind: "network" as const, isOnline })),
);

type Model = {
  readonly now: number;
  readonly isVisible: boolean;
  readonly isOnline: boolean;
  readonly hiddenSince: number | null;
  readonly reloads: number;
};

function isStaleReturn(model: Model): boolean {
  return (
    model.hiddenSince !== null && model.now - model.hiddenSince >= STALE_AFTER_MS && model.isOnline
  );
}

function step(model: Model, event: Event): Model {
  switch (event.kind) {
    case "wait":
      return { ...model, now: model.now + event.milliseconds };
    case "network":
      return { ...model, isOnline: event.isOnline };
    case "hide":
      return model.isVisible ? { ...model, isVisible: false, hiddenSince: model.now } : model;
    case "show":
      if (model.isVisible) return model;

      return {
        ...model,
        isVisible: true,
        hiddenSince: null,
        reloads: model.reloads + (isStaleReturn(model) ? 1 : 0),
      };
  }
}

function expectedReloads(startsVisible: boolean, events: readonly Event[]): number {
  const initial: Model = {
    now: 0,
    isVisible: startsVisible,
    isOnline: true,
    hiddenSince: startsVisible ? null : 0,
    reloads: 0,
  };

  return events.reduce(step, initial).reloads;
}

describe("d8ad8af: the installed app reloads only after a long time hidden, and only online", () => {
  test("reloads once for each return after five minutes or more away while online", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(eventArbitrary, { maxLength: 30 }),
        (startsVisible, events) => {
          let now = 0;
          let isVisible = startsVisible;
          let isOnline = true;
          let reloads = 0;
          const listeners = new Set<() => void>();

          reloadWhenStale({
            now: () => now,
            isVisible: () => isVisible,
            isOnline: () => isOnline,
            onVisibilityChange: (listener) => {
              listeners.add(listener);

              return () => listeners.delete(listener);
            },
            reload: () => {
              reloads += 1;
            },
          });

          for (const event of events) {
            if (event.kind === "wait") now += event.milliseconds;

            if (event.kind === "network") isOnline = event.isOnline;

            const nextVisible =
              event.kind === "hide" ? false : event.kind === "show" ? true : isVisible;

            if (nextVisible !== isVisible) {
              isVisible = nextVisible;

              for (const listener of listeners) listener();
            }
          }

          expect(reloads).toBe(expectedReloads(startsVisible, events));
        },
      ),
    );
  });
});
