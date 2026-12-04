import type { LngLat } from "@/features/globe/globe-camera";
import type { Point } from "@/features/globe/globe-gestures";
import { GLOBE_PLACES } from "@/features/globe/globe-places";
import { unitVector } from "@/features/globe/globe-scene";
import type { GlobeScene, GlobeView, Vector } from "@/features/globe/globe-scene";

const MIN_OUTLINE_PIXELS = 8;
const TAP_RADIUS_PIXELS = 12;
const DOT_HIT_PIXELS = 5.5;

export type GlobeMarker = { code: string; center: LngLat; vector: Vector; size: number };

export type PlacedMarker = { code: string; x: number; y: number };

function ringExcess(ring: Float64Array): number {
  let excess = 0;

  for (let index = 3; index < ring.length; index += 3) {
    const fromX = ring[index - 3];
    const fromY = ring[index - 2];
    const fromZ = ring[index - 1];
    const toX = ring[index];
    const toY = ring[index + 1];
    const toZ = ring[index + 2];
    const turn = fromY * toX - fromX * toY;
    const spread = 1 + fromZ + toZ + fromX * toX + fromY * toY + fromZ * toZ;

    excess += Math.atan2(turn, spread);
  }

  return excess;
}

export function partArea(rings: readonly Float64Array[]): number {
  const excess = rings.reduce((sum, ring) => sum + ringExcess(ring), 0);

  return 2 * (excess < 0 ? 2 * Math.PI + excess : excess);
}

export function buildMarkers(scene: GlobeScene): GlobeMarker[] {
  const areas = new Map<string, number>();

  for (const { code, parts } of scene.countries) {
    if (code === null) continue;

    areas.set(
      code,
      parts.reduce((sum, part) => sum + partArea(part.rings), areas.get(code) ?? 0),
    );
  }

  return GLOBE_PLACES.map(({ code, center }) => ({
    code,
    center,
    vector: unitVector(center),
    size: Math.sqrt(areas.get(code) ?? 0),
  }));
}

export function placeMarkers(markers: GlobeMarker[], view: GlobeView): PlacedMarker[] {
  const maxSize = MIN_OUTLINE_PIXELS / view.scale;
  const minAlong = Math.cos(view.horizon);
  const [directionX, directionY, directionZ] = view.direction;

  return markers.flatMap(({ code, vector, size }) => {
    const [x, y, z] = vector;

    if (size >= maxSize || x * directionX + y * directionY + z * directionZ <= minAlong) return [];

    const point = view.projectVector(vector);

    return point ? [{ code, x: point[0], y: point[1] }] : [];
  });
}

export type TappedOutline = { code: string; center: Point | null };

export function pickCountry(
  placed: readonly PlacedMarker[],
  point: Point,
  outline: TappedOutline | null,
  selectedCode: string | null,
): string | null {
  const nearby = placed
    .flatMap(({ code, x, y }) => {
      const distance = Math.hypot(x - point.x, y - point.y);

      return distance <= TAP_RADIUS_PIXELS ? [{ code, distance }] : [];
    })
    .toSorted((left, right) => left.distance - right.distance);

  const onDots = nearby.filter(({ distance }) => distance <= DOT_HIT_PIXELS);
  const dot = onDots.find(({ code }) => code === selectedCode) ?? onDots[0];

  if (dot) return dot.code;

  const nearest = nearby[0];

  if (outline === null) return nearest?.code ?? null;

  const outlineDistance = outline.center
    ? Math.hypot(outline.center.x - point.x, outline.center.y - point.y)
    : Infinity;

  return nearest && nearest.distance < outlineDistance ? nearest.code : outline.code;
}
