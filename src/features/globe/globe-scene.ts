import { geoContains, geoProjection } from "d3-geo";
import type { GeoProjection, GeoRawProjection } from "d3-geo";
import type { Feature, MultiLineString, Position } from "geojson";
import { globeScale } from "@/features/globe/globe-camera";
import type { Camera, LngLat } from "@/features/globe/globe-camera";
import { unpackTopology } from "@/features/globe/topology-codec";
import type { PackedTopology } from "@/features/globe/topology-codec";

const DEGREES = 180 / Math.PI;

export type Vector = [x: number, y: number, z: number];

type Cap = { vector: Vector; radius: number };

type CountryPart = { area: Feature; rings: Float64Array[]; cap: Cap };

type GlobeCountry = {
  code: string | null;
  feature: Feature;
  outline: MultiLineString;
  parts: CountryPart[];
};

export type GlobeScene = { countries: GlobeCountry[] };

export function unitVector([longitude, latitude]: Position): Vector {
  const cosPhi = Math.cos(latitude / DEGREES);

  return [
    cosPhi * Math.cos(longitude / DEGREES),
    cosPhi * Math.sin(longitude / DEGREES),
    Math.sin(latitude / DEGREES),
  ];
}

function unitVectors(rings: Position[][]): Float64Array[] {
  return rings.map((ring) => {
    const vectors = new Float64Array(ring.length * 3);

    ring.forEach(([longitude = 0, latitude = 0], index) => {
      const lambda = longitude / DEGREES;
      const phi = latitude / DEGREES;
      const cosPhi = Math.cos(phi);

      vectors[index * 3] = cosPhi * Math.cos(lambda);
      vectors[index * 3 + 1] = cosPhi * Math.sin(lambda);
      vectors[index * 3 + 2] = Math.sin(phi);
    });

    return vectors;
  });
}

function boundingCap(ring: Float64Array): Cap {
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (let index = 0; index < ring.length; index += 3) {
    sumX += ring[index];
    sumY += ring[index + 1];
    sumZ += ring[index + 2];
  }

  const length = Math.hypot(sumX, sumY, sumZ);
  const vector: Vector = length > 0 ? [sumX / length, sumY / length, sumZ / length] : [0, 0, 1];
  let minCos = 1;

  for (let index = 0; index < ring.length; index += 3) {
    minCos = Math.min(
      minCos,
      ring[index] * vector[0] + ring[index + 1] * vector[1] + ring[index + 2] * vector[2],
    );
  }

  return { vector, radius: length > 0 ? Math.acos(Math.max(minCos, -1)) : Math.PI };
}

function countryPart(rings: Position[][]): CountryPart {
  const vectors = unitVectors(rings);

  return {
    area: { type: "Feature", properties: null, geometry: { type: "Polygon", coordinates: rings } },
    rings: vectors,
    cap: boundingCap(vectors[0] ?? new Float64Array()),
  };
}

export function buildScene(topology: PackedTopology): GlobeScene {
  return {
    countries: unpackTopology(topology).map(({ code, polygons }) => {
      const area: Feature = {
        type: "Feature",
        properties: null,
        geometry: { type: "MultiPolygon", coordinates: polygons },
      };

      return {
        code,
        feature: area,
        outline: { type: "MultiLineString", coordinates: polygons.flat() },
        parts: polygons.map(countryPart),
      };
    }),
  };
}

const CAMERA_DISTANCE_PER_HEIGHT = 1.5;

type PathSink = Pick<Path2D, "moveTo" | "lineTo">;

type HorizonSink = PathSink & Pick<Path2D, "arc">;

type ScreenPoint = [x: number, y: number];

export type GlobeView = {
  projection: GeoProjection;
  traceFront: (sink: PathSink, rings: Float64Array[]) => void;
  traceHorizon: (sink: HorizonSink, rings: Float64Array[]) => void;
  projectVector: (vector: Vector) => ScreenPoint | null;
  direction: Vector;
  scale: number;
  radius: number;
  horizon: number;
};

function perspectiveRaw(distance: number): GeoRawProjection {
  const forward = (lambda: number, phi: number): [number, number] => {
    const cosPhi = Math.cos(phi);
    const scale = (distance - 1) / (distance - cosPhi * Math.cos(lambda));

    return [scale * cosPhi * Math.sin(lambda), scale * Math.sin(phi)];
  };

  forward.invert = (x: number, y: number): [number, number] => {
    const rhoSquared = x * x + y * y;
    const rho = Math.sqrt(rhoSquared);

    const sinC =
      (distance - Math.sqrt(1 - (rhoSquared * (distance + 1)) / (distance - 1))) /
      ((distance - 1) / rho + rho / (distance - 1));

    return [
      Math.atan2(x * sinC, rho * Math.sqrt(1 - sinC * sinC)),
      rho ? Math.asin((y * sinC) / rho) : 0,
    ];
  };

  return forward;
}

type ViewAxes = {
  distance: number;
  reach: number;
  centerX: number;
  centerY: number;
  radius: number;
  minAlong: number;
  sinLambda: number;
  cosLambda: number;
  sinPhi: number;
  cosPhi: number;
};

function viewAxes(
  distance: number,
  scale: number,
  [centerX, centerY]: [number, number],
  [longitude, latitude]: LngLat,
): ViewAxes {
  return {
    distance,
    reach: scale * (distance - 1),
    centerX,
    centerY,
    radius: scale * Math.sqrt((distance - 1) / (distance + 1)),
    minAlong: 1 / distance,
    sinLambda: Math.sin(longitude / DEGREES),
    cosLambda: Math.cos(longitude / DEGREES),
    sinPhi: Math.sin(latitude / DEGREES),
    cosPhi: Math.cos(latitude / DEGREES),
  };
}

function frontTracer({
  distance,
  reach,
  centerX,
  centerY,
  sinLambda,
  cosLambda,
  sinPhi,
  cosPhi,
}: ViewAxes) {
  return (sink: PathSink, rings: Float64Array[]) => {
    for (const ring of rings) {
      for (let index = 0; index < ring.length; index += 3) {
        const x = ring[index];
        const y = ring[index + 1];
        const z = ring[index + 2];
        const along = cosPhi * (x * cosLambda + y * sinLambda) + z * sinPhi;
        const perspective = reach / (distance - along);
        const screenX = centerX + perspective * (y * cosLambda - x * sinLambda);

        const screenY =
          centerY - perspective * (z * cosPhi - sinPhi * (x * cosLambda + y * sinLambda));

        if (index === 0) sink.moveTo(screenX, screenY);
        else sink.lineTo(screenX, screenY);
      }
    }
  };
}

function vectorProjector({
  distance,
  reach,
  centerX,
  centerY,
  minAlong,
  sinLambda,
  cosLambda,
  sinPhi,
  cosPhi,
}: ViewAxes) {
  return ([x, y, z]: Vector): ScreenPoint | null => {
    const along = cosPhi * (x * cosLambda + y * sinLambda) + z * sinPhi;

    if (along <= minAlong) return null;

    const perspective = reach / (distance - along);

    return [
      centerX + perspective * (y * cosLambda - x * sinLambda),
      centerY - perspective * (z * cosPhi - sinPhi * (x * cosLambda + y * sinLambda)),
    ];
  };
}

function shorterTurn(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);

  if (turn > Math.PI) return turn - 2 * Math.PI;

  return turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

function limbWalker(sink: HorizonSink, axes: ViewAxes) {
  const { distance, reach, centerX, centerY, radius, minAlong } = axes;
  let limbAngle = 0;
  let previousAlong = 0;
  let previousAcross = 0;
  let previousUp = 0;

  const moveOrLine = (x: number, y: number, isFirst: boolean) => {
    if (isFirst) sink.moveTo(x, y);
    else sink.lineTo(x, y);
  };

  const turnTo = (across: number, up: number) => {
    const angle = limbAngle + shorterTurn(limbAngle, Math.atan2(-up, across));

    sink.arc(centerX, centerY, radius, limbAngle, angle, angle < limbAngle);
    limbAngle = angle;
  };

  const startOnLimb = (across: number, up: number, isFirst: boolean) => {
    limbAngle = Math.atan2(-up, across);
    moveOrLine(
      centerX + radius * Math.cos(limbAngle),
      centerY + radius * Math.sin(limbAngle),
      isFirst,
    );
  };

  const crossHorizon = (along: number, across: number, up: number, isFront: boolean) => {
    const share = (previousAlong - minAlong) / (previousAlong - along);
    const crossingAcross = previousAcross + share * (across - previousAcross);
    const crossingUp = previousUp + share * (up - previousUp);

    if (isFront) turnTo(crossingAcross, crossingUp);
    else startOnLimb(crossingAcross, crossingUp, false);
  };

  return (along: number, across: number, up: number, isFirst: boolean) => {
    const isFront = along > minAlong;

    if (!isFirst && isFront !== previousAlong > minAlong) crossHorizon(along, across, up, isFront);

    if (isFront) {
      const perspective = reach / (distance - along);

      moveOrLine(centerX + perspective * across, centerY - perspective * up, isFirst);
    } else {
      if (isFirst) startOnLimb(across, up, true);

      turnTo(across, up);
    }

    previousAlong = along;
    previousAcross = across;
    previousUp = up;
  };
}

function horizonTracer(axes: ViewAxes) {
  const { sinLambda, cosLambda, sinPhi, cosPhi } = axes;

  return (sink: HorizonSink, rings: Float64Array[]) => {
    const walk = limbWalker(sink, axes);

    for (const ring of rings) {
      for (let index = 0; index < ring.length; index += 3) {
        const x = ring[index];
        const y = ring[index + 1];
        const z = ring[index + 2];
        const forward = x * cosLambda + y * sinLambda;

        walk(
          cosPhi * forward + z * sinPhi,
          y * cosLambda - x * sinLambda,
          z * cosPhi - sinPhi * forward,
          index === 0,
        );
      }
    }
  };
}

export function globeView(
  { center: [longitude, latitude], zoom }: Camera,
  width: number,
  height: number,
): GlobeView {
  const scale = globeScale(zoom);
  const distance = 1 + (CAMERA_DISTANCE_PER_HEIGHT * height) / scale;
  const horizon = Math.acos(1 / distance);
  const axes = viewAxes(distance, scale, [width / 2, height / 2], [longitude, latitude]);

  return {
    projection: geoProjection(perspectiveRaw(distance))
      .rotate([-longitude, -latitude])
      .scale(scale)
      .translate([width / 2, height / 2])
      .clipAngle(horizon * DEGREES)
      .precision(0),
    traceFront: frontTracer(axes),
    traceHorizon: horizonTracer(axes),
    projectVector: vectorProjector(axes),
    direction: unitVector([longitude, latitude]),
    scale,
    radius: axes.radius,
    horizon,
  };
}

function capAngle({ vector: [x, y, z] }: Cap, [directionX, directionY, directionZ]: Vector) {
  const cosAngle = x * directionX + y * directionY + z * directionZ;

  return Math.acos(Math.min(Math.max(cosAngle, -1), 1));
}

export function partVisibility({ cap }: CountryPart, { direction, horizon }: GlobeView) {
  const angle = capAngle(cap, direction);

  if (angle - cap.radius >= horizon) return "hidden";

  return angle + cap.radius < horizon ? "front" : "horizon";
}

const MAX_TRACED_HORIZON_RADIUS = Math.PI / 4;

export function tracesHorizon({ cap }: CountryPart): boolean {
  return cap.radius < MAX_TRACED_HORIZON_RADIUS;
}

const CAP_MARGIN = 1e-9;

export function countryAt(scene: GlobeScene, point: LngLat): string | null {
  const direction = unitVector(point);

  const country = scene.countries.find(
    ({ code, parts }) =>
      code !== null &&
      parts.some(
        ({ cap, area }) =>
          capAngle(cap, direction) <= cap.radius + CAP_MARGIN && geoContains(area, point),
      ),
  );

  return country?.code ?? null;
}

export function countryOutline(scene: GlobeScene, code: string | null): MultiLineString | null {
  const selected = code ? scene.countries.find((country) => country.code === code) : undefined;

  return selected?.outline ?? null;
}
