import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { pickCountry, type PlacedMarker } from "@/features/globe/globe-markers";

const TAP_RADIUS_PIXELS = 12;
const DOT_HIT_PIXELS = 5.5;

const offsetArbitrary = fc.integer({ min: -160, max: 160 }).map((tenths) => tenths / 10);
const tap = { x: 100, y: 100 };

const dotsArbitrary: fc.Arbitrary<PlacedMarker[]> = fc
  .uniqueArray(fc.constantFrom("SVN", "ISR", "MNE", "UNK", "LIE", "SMR", "AND", "MCO"), {
    maxLength: 6,
  })
  .chain((codes) =>
    fc.tuple(
      ...codes.map((code) =>
        fc.tuple(offsetArbitrary, offsetArbitrary).map(([dx, dy]) => ({
          code,
          x: tap.x + dx,
          y: tap.y + dy,
        })),
      ),
    ),
  );

const outlineArbitrary = fc.option(
  fc.record({
    code: fc.constantFrom("HRV", "JOR", "BIH", "SRB"),
    center: fc.option(
      fc
        .tuple(offsetArbitrary, offsetArbitrary)
        .map(([dx, dy]) => ({ x: tap.x + dx, y: tap.y + dy })),
    ),
  }),
);

const distance = (point: { x: number; y: number }) => Math.hypot(point.x - tap.x, point.y - tap.y);

describe("f3c869b: a tap picks the country under it over a neighbour's dot", () => {
  test("a dot under the finger wins, the selected one first", () => {
    fc.assert(
      fc.property(
        dotsArbitrary,
        outlineArbitrary,
        fc.option(fc.constantFrom("SVN", "ISR")),
        (dots, outline, selected) => {
          const onDots = dots.filter((dot) => distance(dot) <= DOT_HIT_PIXELS);

          fc.pre(onDots.length > 0);

          const picked = pickCountry(dots, tap, outline, selected);
          const nearest = Math.min(...onDots.map(distance));

          const nearestCodes: (string | null)[] = onDots
            .filter((dot) => distance(dot) === nearest)
            .map((dot) => dot.code);

          if (onDots.some((dot) => dot.code === selected)) expect(picked).toBe(selected);
          else expect(nearestCodes).toContain(picked);
        },
      ),
    );
  });

  test("off every dot, the country under the tap wins unless a dot is nearer than its centre", () => {
    fc.assert(
      fc.property(dotsArbitrary, outlineArbitrary, (dots, outline) => {
        fc.pre(dots.every((dot) => distance(dot) > DOT_HIT_PIXELS));

        const picked = pickCountry(dots, tap, outline, null);
        const nearby = dots.filter((dot) => distance(dot) <= TAP_RADIUS_PIXELS);
        const nearestDot = Math.min(...nearby.map(distance));

        if (outline === null) {
          expect(picked === null).toBe(nearby.length === 0);

          return;
        }

        const centreDistance = outline.center ? distance(outline.center) : Infinity;

        if (nearestDot < centreDistance) expect(picked).not.toBe(outline.code);
        else expect(picked).toBe(outline.code);
      }),
      { numRuns: 1000 },
    );
  });

  test("never picks a dot farther than the tap radius", () => {
    fc.assert(
      fc.property(dotsArbitrary, outlineArbitrary, (dots, outline) => {
        const picked = pickCountry(dots, tap, outline, null);
        const far = dots.filter((dot) => distance(dot) > TAP_RADIUS_PIXELS).map((dot) => dot.code);

        expect(far).not.toContain(picked);
      }),
      { numRuns: 1000 },
    );
  });
});
