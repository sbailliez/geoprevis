import { lerp, normalizeDegrees } from "./angles.ts";
import { easedProgress } from "./easing.ts";
import type { PlacedObject } from "./model.ts";
import { makeCurve, type PathShape, pathPoints } from "./path.ts";

/** A new point nearer than this part of the path to a different point has no use. */
const NEAR = 0.01;

/** The directions of travel at A and at B, or null when the object does not move to a side. */
export function endDirections(path: PathShape): { a: number; b: number } | null {
  const curve = makeCurve(pathPoints(path));
  const [first, last] = [curve?.samples[0], curve?.samples.at(-1)];
  return curve?.hasDirection && first && last ? { a: first.direction, b: last.direction } : null;
}

const shapeOf = ({ start, end, via }: PathShape): PathShape => ({ start, end, via: via && [...via] });

/** Turns A and B with the path, so that the front keeps its angle to the direction of travel. */
export function turnWithPath(before: PathShape, object: PlacedObject): void {
  const [old, now] = [endDirections(before), endDirections(object)];
  if (!old || !now) return;
  object.start = { ...object.start, yaw: normalizeDegrees(object.start.yaw + now.a - old.a) };
  if (object.end) object.end = { ...object.end, yaw: normalizeDegrees(object.end.yaw + now.b - old.b) };
}

/** Changes the path. If it has points before or after, the object turns with it. */
export function reshape(object: PlacedObject, edit: (object: PlacedObject) => void): void {
  const before = shapeOf(object);
  edit(object);
  if (before.via?.length || object.via?.length) turnWithPath(before, object);
}

/** Sets the front at A, and keeps its angle to the path. Without a direction, the front looks where it goes. */
export function faceAlong(object: PlacedObject, yawAtA?: number): void {
  const directions = endDirections(object);
  if (!directions) {
    if (yawAtA === undefined) return;
    object.start = { ...object.start, yaw: normalizeDegrees(yawAtA) };
    if (object.end) object.end = { ...object.end, yaw: normalizeDegrees(yawAtA) };
    return;
  }
  const { a, b } = directions;
  const angle = yawAtA === undefined ? 0 : yawAtA - a;
  object.start = { ...object.start, yaw: normalizeDegrees(a + angle) };
  if (object.end) object.end = { ...object.end, yaw: normalizeDegrees(b + angle) };
}

/**
 * Adds a point on the path at a part of the clip and gives its number, from 0. At A, at B and at a point,
 * the new point goes to the middle of the longest leg.
 */
export function addPoint(object: PlacedObject, t: number): number {
  const curve = makeCurve(pathPoints(object));
  const via = object.via ?? [];
  if (!curve) {
    const { lat, lon, heightM } = object.start;
    object.via = [...via, { lat, lon, heightM }];
    return via.length;
  }
  const marks = curve.pointsAlongM;
  let alongM = easedProgress(t, object.easing) * curve.lengthM;
  if (marks.some((mark) => Math.abs(mark - alongM) < NEAR * curve.lengthM)) {
    const legs = marks.slice(1).map((to, i) => ({ from: marks[i] ?? 0, to }));
    const longest = legs.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    alongM = lerp(longest.from, longest.to, 0.5);
  }
  const index = marks.filter((mark) => mark < alongM).length - 1;
  const { lat, lon, heightM } = curve.at(alongM);
  reshape(object, (o) => {
    o.via = via.toSpliced(index, 0, { lat, lon, heightM });
  });
  return index;
}

/** Removes the points and the easing. A fall and an arc cannot have them. */
export function straighten(object: PlacedObject): void {
  reshape(object, (o) => {
    delete o.via;
  });
  delete object.easing;
}
