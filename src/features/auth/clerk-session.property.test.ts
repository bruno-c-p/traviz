import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import {
  createClerkSession,
  LOAD_TIMEOUT_MS,
  RETRY_DELAYS_MS,
} from "@/features/auth/clerk-session";
import { clerkScriptAttemptUrl, clerkScriptUrl } from "@/features/auth/clerk-script-url";

type Outcome = "runs" | "fails" | "stalls";

type Step =
  | { readonly kind: "load-now" }
  | { readonly kind: "recover" }
  | { readonly kind: "wait"; readonly milliseconds: number };

const outcomeArbitrary = fc.constantFrom<Outcome>("runs", "fails", "stalls");

const stepArbitrary: fc.Arbitrary<Step> = fc.oneof(
  fc.constant({ kind: "load-now" as const }),
  fc.constant({ kind: "recover" as const }),
  fc
    .integer({ min: 0, max: 20_000 })
    .map((milliseconds) => ({ kind: "wait" as const, milliseconds })),
);

const settle = async () => {
  for (let tick = 0; tick < 20; tick += 1) await Promise.resolve();
};

const WHOLE_LOAD_MS =
  (RETRY_DELAYS_MS.length + 1) * LOAD_TIMEOUT_MS +
  RETRY_DELAYS_MS.reduce((total, delay) => total + delay, 0);

function createClock() {
  const timers: { at: number; callback: () => void; live: boolean }[] = [];
  let now = 0;

  const startTimer = (callback: () => void, milliseconds: number) => {
    const timer = { at: now + milliseconds, callback, live: true };

    timers.push(timer);

    return () => {
      timer.live = false;
    };
  };

  const advance = async (milliseconds: number) => {
    const until = now + milliseconds;

    for (;;) {
      await settle();

      const due = timers
        .filter((timer) => timer.live && timer.at <= until)
        .toSorted((left, right) => left.at - right.at)[0];

      if (due === undefined) break;

      now = due.at;
      due.live = false;
      due.callback();
    }

    now = until;
  };

  return { startTimer, advance };
}

function takeOutcome(outcomes: Outcome[]): Outcome {
  return outcomes.shift() ?? "runs";
}

function createWorld(scriptOutcomes: Outcome[], loadOutcomes: Outcome[]) {
  const clock = createClock();
  const attempts: number[] = [];
  const failures: unknown[] = [];
  const recoveries = new Set<() => void>();
  let scriptRan = false;
  let loadsInFlight = 0;
  let mostLoadsInFlight = 0;

  const clerk = {
    loaded: false,
    load: () => {
      const outcome = takeOutcome(loadOutcomes);

      loadsInFlight += 1;
      mostLoadsInFlight = Math.max(mostLoadsInFlight, loadsInFlight);

      if (outcome === "stalls") return new Promise<void>(() => {});

      loadsInFlight -= 1;

      if (outcome === "fails") return Promise.reject(new Error("load failed"));

      clerk.loaded = true;

      return Promise.resolve();
    },
    addListener: () => () => {},
    signOut: () => Promise.resolve(),
  };

  const session = createClerkSession({
    currentClerk: () => (scriptRan ? clerk : undefined),
    loadScript: (attempt, abort) => {
      attempts.push(attempt);

      const outcome = takeOutcome(scriptOutcomes);

      if (outcome === "fails") return Promise.reject(new Error("offline"));

      if (outcome === "stalls") {
        return new Promise((_resolve, reject) => {
          abort.addEventListener("abort", () => reject(new Error("timed out")));
        });
      }

      scriptRan = true;

      return Promise.resolve();
    },
    afterPageLoad: (callback) => callback(),
    startTimer: clock.startTimer,
    whenRecoverable: (callback) => {
      recoveries.add(callback);

      return () => {
        recoveries.delete(callback);
      };
    },
    reportLoadFailure: (cause) => {
      failures.push(cause);
    },
  });

  const run = async (step: Step) => {
    if (step.kind === "load-now") session.loadNow();

    if (step.kind === "recover") for (const recover of recoveries) recover();

    await clock.advance(step.kind === "wait" ? step.milliseconds : 0);
  };

  return {
    run,
    advance: clock.advance,
    attempts,
    failures,
    isLoaded: () => clerk.loaded,
    mostLoadsInFlight: () => mostLoadsInFlight,
  };
}

const scenario = fc.record({
  scripts: fc.array(outcomeArbitrary, { maxLength: 8 }),
  loads: fc.array(outcomeArbitrary, { maxLength: 8 }),
  steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 12 }),
});

describe("f3c869b: clerk-js loads with bounded, distinct retries", () => {
  test("every script attempt asks for its own URL", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ scripts, loads, steps }) => {
        const world = createWorld(scripts, loads);

        for (const step of steps) await world.run(step);

        const publishableKey = `pk_test_${btoa("clerk.traviz.example$")}`;

        const urls = world.attempts.map((attempt) =>
          clerkScriptAttemptUrl(publishableKey, attempt),
        );

        expect(new Set(urls).size).toBe(urls.length);
        expect(urls.slice(0, 1)).toEqual(urls.length > 0 ? [clerkScriptUrl(publishableKey)] : []);
      }),
      { numRuns: 300 },
    );
  });

  test("a retry never starts a second Clerk.load() beside one in flight", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ scripts, loads, steps }) => {
        const world = createWorld(scripts, loads);

        for (const step of steps) await world.run(step);

        expect(world.mostLoadsInFlight()).toBeLessThanOrEqual(1);
      }),
      { numRuns: 300 },
    );
  });

  test("a load that stalls anywhere still ends, loaded or reported, within every retry's deadline", async () => {
    await fc.assert(
      fc.asyncProperty(scenario, async ({ scripts, loads, steps }) => {
        const world = createWorld(scripts, loads);

        await world.run({ kind: "load-now" });

        for (const step of steps) await world.run(step);

        const failuresBefore = world.failures.length;

        await world.run({ kind: "load-now" });
        await world.advance(WHOLE_LOAD_MS);

        expect(world.isLoaded() || world.failures.length > failuresBefore).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
