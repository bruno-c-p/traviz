import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createGlobeSpin } from "@/features/globe/map-spin";

type Action = "start" | "stop" | "pause" | "allow" | "frame" | "drag";

const actionArbitrary = fc.constantFrom<Action>("start", "stop", "pause", "allow", "frame", "drag");

function createWorld(startsStopped: boolean) {
  const frames = new Map<number, (now: number) => void>();
  const interactions: (() => void)[] = [];
  let nextFrame = 1;
  let now = 0;
  let longitude = 0;
  let moves = 0;

  const spin = createGlobeSpin(
    {
      getCenter: () => ({ lng: longitude, lat: 0 }),
      jumpTo: ({ center }) => {
        longitude = center[0];
        moves += 1;
      },
      onUserInteraction: (listener) => {
        interactions.push(listener);
      },
    },
    {
      startsStopped,
      frames: {
        requestAnimationFrame: (callback) => {
          frames.set(nextFrame, callback);
          nextFrame += 1;

          return nextFrame - 1;
        },
        cancelAnimationFrame: (frameId) => {
          frames.delete(frameId);
        },
      },
    },
  );

  spin.stopOnUserInteraction();

  const runFrames = () => {
    now += 16;

    const due = [...frames];

    frames.clear();

    for (const [, callback] of due) callback(now);
  };

  const act = (action: Action) => {
    if (action === "start") spin.start();

    if (action === "stop") spin.stop();

    if (action === "pause") spin.pause();

    if (action === "allow") spin.allowSpin();

    if (action === "frame") runFrames();

    if (action === "drag") for (const listener of interactions) listener();
  };

  return { act, spin, pendingFrames: () => frames.size, moves: () => moves };
}

describe("db96acf: the spin never fights the user", () => {
  test("never schedules more than one frame at a time", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(actionArbitrary, { maxLength: 40 }),
        (startsStopped, actions) => {
          const world = createWorld(startsStopped);

          for (const action of actions) {
            world.act(action);

            expect(world.pendingFrames()).toBeLessThanOrEqual(1);
          }
        },
      ),
    );
  });

  test("once stopped or dragged, it never moves the camera until spinning is allowed again", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(actionArbitrary, { maxLength: 20 }),
        fc.constantFrom<Action>("stop", "drag"),
        fc.array(fc.constantFrom<Action>("start", "pause", "frame", "stop", "drag"), {
          maxLength: 20,
        }),
        (startsStopped, before, halt, after) => {
          const world = createWorld(startsStopped);

          for (const action of before) world.act(action);

          world.act(halt);

          const moves = world.moves();

          for (const action of after) world.act(action);

          expect(world.spin.isStopped()).toBe(true);
          expect(world.pendingFrames()).toBe(0);
          expect(world.moves()).toBe(moves);
        },
      ),
    );
  });
});
