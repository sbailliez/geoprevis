import { lerp, shortestTurn, toDegrees } from "./angles.ts";
import { distanceM, type GeoPoint, length, moveBy, subtract, type Vec3 } from "./geo.ts";
import type { PlacedObject } from "./model.ts";

/** Each leg between 2 points has this number of samples. */
const STEPS = 32;
const SAME_POINT_M = 0.001;
/** With a smaller level part, approximately 78° or steeper, a path has no compass direction of its own. */
const LEVEL_PART = 0.2;

export type PathShape = Pick<PlacedObject, "start" | "end" | "via">;

export interface PathSample extends GeoPoint {
  /** Distance from A along the path. */
  alongM: number;
  /** Compass direction of travel. It can be below 0 or above 360, so that it has no jump. */
  direction: number;
}

export interface Curve {
  lengthM: number;
  samples: PathSample[];
  /** Distance from A to each point of the path: A, the points, B. */
  pointsAlongM: number[];
  /** A path that goes only up or down has no direction. */
  hasDirection: boolean;
  at(alongM: number): PathSample;
}

/** A, the points between, and B. */
export const pathPoints = ({ start, end, via }: PathShape): GeoPoint[] =>
  end ? [start, ...(via ?? []), end] : [start];

const sum = (...terms: [factor: number, vector: Vec3][]): Vec3 => {
  const total: [number, number, number] = [0, 0, 0];
  for (const [factor, [x, y, z]] of terms) {
    total[0] += factor * x;
    total[1] += factor * y;
    total[2] += factor * z;
  }
  return total;
};

interface Leg {
  from: Vec3;
  to: Vec3;
  /** Velocities at the 2 ends, for a time from 0 to 1. */
  leave: Vec3;
  arrive: Vec3;
}

/** Removes the level part of a tangent that is opposite to the level direction of a leg. */
function withoutOpposite(tangent: Vec3, [x, y]: Vec3): Vec3 {
  const opposite = Math.min(0, tangent[0] * x + tangent[1] * y) / (x ** 2 + y ** 2 || 1);
  return sum([1, tangent], [-opposite, [x, y, 0]]);
}

/**
 * A centripetal Catmull-Rom curve through the knots, as one cubic for each leg.
 * The level speed at a knot is at most 2 times that of the slower leg, so a vertical leg stays vertical.
 * It is never opposite to the level direction of a leg, so the object does not go past a point and back.
 * The height uses the harmonic mean of the 2 slopes, so it never goes above or below the 2 ends of a leg.
 */
function legsOf(knots: Vec3[]): Leg[] {
  const times = knots.slice(1).map((knot, i) => Math.sqrt(length(subtract(knot, knots[i] ?? knot))));
  const slopes = knots
    .slice(1)
    .map((knot, i) => sum([1 / (times[i] ?? 1), subtract(knot, knots[i] ?? knot)]));
  const inside = knots.map((_, i): Vec3 | undefined => {
    const [before, after] = [slopes[i - 1], slopes[i]];
    const [timeBefore = 0, timeAfter = 0] = [times[i - 1], times[i]];
    if (!before || !after) return undefined;
    const whole = timeBefore + timeAfter;
    const mean = sum([timeAfter / whole, before], [timeBefore / whole, after]);
    const [x, y] = withoutOpposite(withoutOpposite(mean, before), after);
    const up = before[2] * after[2] > 0 ? (2 * before[2] * after[2]) / (before[2] + after[2]) : 0;
    // Without this limit, a steep leg goes to the wrong side first. Legs with no height are always below it.
    const limit = 2 * Math.min(Math.hypot(before[0], before[1]), Math.hypot(after[0], after[1]));
    const part = Math.min(1, limit / (Math.hypot(x, y) || 1));
    return [part * x, part * y, up];
  });
  // At A and B the curve has no bend, so the turn does not concentrate at the nearest point.
  const atEnd = (slope: Vec3 | undefined, next: Vec3 | undefined): Vec3 =>
    slope && next ? sum([1.5, slope], [-0.5, next]) : (slope ?? [0, 0, 0]);
  const tangents = inside.map(
    (tangent, i) => tangent ?? (i ? atEnd(slopes[i - 1], inside[i - 1]) : atEnd(slopes[0], inside[1])),
  );
  return times.map((time, i) => ({
    from: knots[i] ?? [0, 0, 0],
    to: knots[i + 1] ?? [0, 0, 0],
    leave: sum([time, tangents[i] ?? [0, 0, 0]]),
    arrive: sum([time, tangents[i + 1] ?? [0, 0, 0]]),
  }));
}

const positionIn = ({ from, to, leave, arrive }: Leg, x: number): Vec3 =>
  sum(
    [(1 + 2 * x) * (1 - x) ** 2, from],
    [x * (1 - x) ** 2, leave],
    [x ** 2 * (3 - 2 * x), to],
    [x ** 2 * (x - 1), arrive],
  );

const velocityIn = ({ from, to, leave, arrive }: Leg, x: number): Vec3 =>
  sum([6 * x * (1 - x), subtract(to, from)], [(1 - x) * (1 - 3 * x), leave], [x * (3 * x - 2), arrive]);

/** Makes the curve through the points. It is null when all points are at the same place. */
export function makeCurve(points: GeoPoint[]): Curve | null {
  const [origin] = points;
  if (!origin) return null;
  // Meters to the east, to the north and up. This is a linear map, so a line on the map stays a line.
  const unit = moveBy(origin, 1, 1);
  const perMeter = { lat: unit.lat - origin.lat, lon: unit.lon - origin.lon };
  const toLocal = ({ lat, lon, heightM }: GeoPoint): Vec3 => [
    (lon - origin.lon) / perMeter.lon,
    (lat - origin.lat) / perMeter.lat,
    heightM,
  ];
  const toGeo = ([east, north, heightM]: Vec3): GeoPoint => ({
    lat: origin.lat + north * perMeter.lat,
    lon: origin.lon + east * perMeter.lon,
    heightM,
  });

  const knots: Vec3[] = [];
  const knotOfPoint = points.map((point) => {
    const local = toLocal(point);
    const last = knots.at(-1);
    if (!last || length(subtract(local, last)) > SAME_POINT_M) knots.push(local);
    return knots.length - 1;
  });
  const legs = legsOf(knots);
  const [firstLeg] = legs;
  if (!firstLeg) return null;

  const samples: PathSample[] = [];
  let lastWithDirection = -1;
  for (let i = 0; i <= legs.length * STEPS; i++) {
    const leg = legs[Math.min(legs.length - 1, Math.floor(i / STEPS))] ?? firstLeg;
    const x = i === legs.length * STEPS ? 1 : (i % STEPS) / STEPS;
    const point = toGeo(positionIn(leg, x));
    const before = samples.at(-1);
    const alongM = before ? before.alongM + distanceM(before, point) : 0;
    const velocity = velocityIn(leg, x);
    let direction = before?.direction ?? 0;
    if (Math.hypot(velocity[0], velocity[1]) > LEVEL_PART * length(velocity)) {
      const compass = toDegrees(Math.atan2(velocity[0], velocity[1]));
      const last = samples[lastWithDirection];
      direction = last ? last.direction + shortestTurn(last.direction, compass) : compass;
      // On a steep part the object turns evenly. A path that starts steeply has the direction in which it goes later.
      for (const sample of samples.slice(lastWithDirection + 1)) {
        const part = last ? (sample.alongM - last.alongM) / (alongM - last.alongM) : 1;
        sample.direction = lerp(last?.direction ?? direction, direction, part);
      }
      lastWithDirection = i;
    }
    samples.push({ ...point, alongM, direction });
  }
  const lengthM = samples.at(-1)?.alongM ?? 0;

  const at = (alongM: number): PathSample => {
    let [low, high] = [0, samples.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if ((samples[middle]?.alongM ?? 0) <= alongM) low = middle;
      else high = middle;
    }
    const [a, b] = [samples[low], samples[high]];
    const leg = legs[Math.floor(low / STEPS)];
    if (!a || !b || !leg) throw new Error("The path has no such distance");
    const x = (low % STEPS) / STEPS;
    const part = Math.min(1, Math.max(0, (alongM - a.alongM) / (b.alongM - a.alongM || 1)));
    // The speed on the curve changes between 2 samples. This gives the place at the true distance.
    const [v0, v1] = [length(velocityIn(leg, x)), length(velocityIn(leg, x + 1 / STEPS))];
    const goal = part * (v0 + v1);
    const inside = goal > 0 ? goal / (v0 + Math.sqrt(v0 ** 2 + (v1 - v0) * goal)) : part;
    return {
      ...toGeo(positionIn(leg, x + inside / STEPS)),
      alongM,
      direction: lerp(a.direction, b.direction, inside),
    };
  };
  return {
    lengthM,
    samples,
    pointsAlongM: knotOfPoint.map((knot) => samples[knot * STEPS]?.alongM ?? 0),
    hasDirection: lastWithDirection >= 0,
    at,
  };
}

const cache = new WeakMap<object, { points: GeoPoint[]; curve: Curve | null }>();

/**
 * The curve of a path with points, or null for a straight path. It is ready from the last call when no point
 * changed. The comparison of the values also finds a change in the same list.
 */
export function curveOf(path: PathShape): Curve | null {
  const { end, via } = path;
  if (!end || !via?.length) return null;
  const points = pathPoints(path);
  const known = cache.get(via);
  const same =
    known?.points.length === points.length &&
    known.points.every((old, i) => {
      const now = points[i];
      return old.lat === now?.lat && old.lon === now.lon && old.heightM === now.heightM;
    });
  if (known && same) return known.curve;
  const curve = makeCurve(points);
  const copies = points.map(({ lat, lon, heightM }) => ({ lat, lon, heightM }));
  cache.set(via, { points: copies, curve });
  return curve;
}

/** The true length of the path from A to B. */
export const pathLengthM = (path: PathShape): number =>
  curveOf(path)?.lengthM ?? (path.end ? distanceM(path.start, path.end) : 0);

/** The points of the line to draw. */
export const pathLine = (path: PathShape): GeoPoint[] => curveOf(path)?.samples ?? pathPoints(path);
