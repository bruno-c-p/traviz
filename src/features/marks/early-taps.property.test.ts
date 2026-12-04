import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { COUNTRY_STATES, type CountryState, type Marks } from "@/features/marks/colors";
import {
  captureEarlyTaps,
  replayEarlyTaps,
  takeEarlyTaps,
  type EarlyTapRegistry,
} from "@/features/marks/early-taps";
import { createMarksOwner } from "@/features/marks/marks-owner";
import { applyChange } from "@/features/marks/marks-sync";
import { createMarksStore } from "@/features/marks/marks-store";
import { encodeMarksSnapshot } from "@/features/marks/marks-wire";
import { startMarksSession } from "@/features/marks/start-marks-session";

const CODES = ["DEU", "FRA", "ITA", "JPN"] as const;

type Click = { readonly code: string; readonly state: CountryState };

const clickArbitrary: fc.Arbitrary<Click> = fc.record({
  code: fc.constantFrom(...CODES),
  state: fc.constantFrom(...COUNTRY_STATES),
});

const marksArbitrary: fc.Arbitrary<Marks> = fc.dictionary(
  fc.constantFrom(...CODES),
  fc.constantFrom(...COUNTRY_STATES),
);

type FakeButton = {
  readonly dataset: { readonly state: string };
  parentElement: FakeGroup | null;
  readonly children: FakeButton[];
  pressed: string;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
};

type FakeGroup = {
  readonly dataset: { readonly code: string };
  readonly parentElement: null;
  readonly children: FakeButton[];
  getAttribute: () => null;
  setAttribute: () => void;
};

function renderGroups(seed: Marks) {
  return CODES.map((code) => {
    const group: FakeGroup = {
      dataset: { code },
      parentElement: null,
      children: [],
      getAttribute: () => null,
      setAttribute: () => {},
    };

    for (const state of COUNTRY_STATES) {
      const button: FakeButton = {
        dataset: { state },
        parentElement: group,
        children: [],
        pressed: seed[code] === state ? "true" : "false",
        getAttribute: () => button.pressed,
        setAttribute: (_name, value) => {
          button.pressed = value;
        },
      };

      group.children.push(button);
    }

    return group;
  });
}

function shownMarks(groups: readonly FakeGroup[]): Marks {
  const marks: Marks = {};

  for (const group of groups) {
    const pressed = group.children.find((button) => button.pressed === "true");
    const state = COUNTRY_STATES.find((candidate) => candidate === pressed?.dataset.state);

    if (state) marks[group.dataset.code] = state;
  }

  return marks;
}

describe("f3c869b: taps before the app script fold over the server's marks", () => {
  test("the buttons and the store both end at the seed with every tap applied in order", () => {
    fc.assert(
      fc.property(marksArbitrary, fc.array(clickArbitrary, { maxLength: 20 }), (seed, clicks) => {
        const groups = renderGroups(seed);
        const registry: EarlyTapRegistry = {};
        let onClick: (event: { target: { closest: () => FakeButton | null } }) => void = () => {};

        captureEarlyTaps(
          {
            addEventListener: (_type, listener) => {
              onClick = listener;
            },
            removeEventListener: () => {},
          },
          registry,
        );

        let expected = seed;

        for (const click of clicks) {
          const button = groups
            .find((group) => group.dataset.code === click.code)
            ?.children.find((candidate) => candidate.dataset.state === click.state);

          onClick({ target: { closest: () => button ?? null } });
          expected =
            expected[click.code] === click.state
              ? applyChange(expected, { kind: "clear", code: click.code })
              : applyChange(expected, { kind: "set", code: click.code, state: click.state });
        }

        expect(shownMarks(groups)).toEqual(expected);

        const store = createMarksStore(
          createMarksOwner(
            {
              applyMarkChange: () => new Promise(() => {}),
              readMarks: () => new Promise(() => {}),
            },
            () => {},
          ),
        );

        startMarksSession(store, encodeMarksSnapshot({ ok: true, ownerId: "user_a", marks: seed }));
        replayEarlyTaps(store.getState(), takeEarlyTaps(registry));

        expect(store.getState().marks).toEqual(expected);
      }),
    );
  });
});
