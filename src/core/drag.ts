import { clamp, toRadians } from "./angles.ts";
import {
  dot,
  type GeoPoint,
  length,
  localFrame,
  moveBy,
  subtract,
  toEarthCentered,
  type Vec3,
} from "./geo.ts";

/** Below this angle, a small move of the pointer on a horizontal plane is a very long way. */
const MIN_ANGLE = toRadians(15);
/** Above this angle, the height changes too fast. */
const MAX_ANGLE = toRadians(75);
/** An object can always go this far from the camera in one drag. */
const REACH_M = 500;
/** With a steep view, the height of an object is almost a point in the picture. */
const MIN_HEIGHT_RATIO = 0.3;

/** The largest distance from the camera in a drag. Near the horizon, the pointer is many kilometers away. */
export const reachM = (camera: GeoPoint, from: GeoPoint): number =>
  Math.max(REACH_M, 2 * levelDistanceM(camera, from));

/** The horizontal way from a to b. */
export function levelStep(a: GeoPoint, b: GeoPoint): { northM: number; eastM: number } {
  const [eastM, northM] = offset(a, b);
  return { northM, eastM };
}

export function levelDistanceM(a: GeoPoint, b: GeoPoint): number {
  const { northM, eastM } = levelStep(a, b);
  return Math.hypot(northM, eastM);
}

/** East, north and up from a to b, in the axes of a. */
function offset(a: GeoPoint, b: GeoPoint): Vec3 {
  const { east, north, up } = localFrame(a);
  const step = subtract(toEarthCentered(b), toEarthCentered(a));
  return [dot(step, east), dot(step, north), dot(step, up)];
}

/**
 * Moves a point on the horizontal plane at its height, to the place that a ray from the camera hits. Near the height
 * of the camera, the plane is tilted for the calculation, so that the point does not go away too fast. The result
 * never goes farther than the limit.
 */
export function slide<T extends GeoPoint>(camera: GeoPoint, from: T, ray: Vec3, limitM: number): T {
  const base = offset(camera, from);
  const frame = localFrame(camera);
  const direction: Vec3 = [dot(ray, frame.east), dot(ray, frame.north), dot(ray, frame.up)];
  const level = Math.hypot(base[0], base[1]);
  const angle = Math.atan2(Math.abs(base[2]), level);
  const tilt = Math.max(0, MIN_ANGLE - angle) * (base[2] > 0 ? -1 : 1);
  const normal: Vec3 = level
    ? [(-Math.sin(tilt) * base[0]) / level, (-Math.sin(tilt) * base[1]) / level, Math.cos(tilt)]
    : [0, 0, 1];
  const scale = dot(base, normal) / dot(direction, normal);
  let [east, north] = [direction[0] * scale, direction[1] * scale];
  const distance = Math.hypot(east, north);
  // The ray goes away from the plane when the pointer is above the horizon.
  if (!(scale > 0) || !(distance <= limitM)) {
    const way = Math.hypot(direction[0], direction[1]);
    if (!way) return from;
    east = (direction[0] / way) * limitM;
    north = (direction[1] / way) * limitM;
  }
  return moveBy(from, north - base[1], east - base[0]);
}

/** The change of height for a move of the pointer from one ray to a second ray above or below it. */
export function riseM(camera: GeoPoint, from: GeoPoint, start: Vec3, now: Vec3): number {
  const { up } = localFrame(camera);
  const angle = (ray: Vec3): number => Math.asin(dot(ray, up) / length(ray));
  const base = offset(camera, from);
  const level = Math.hypot(base[0], base[1]);
  const change = angle(now) - angle(start);
  if (level < MIN_HEIGHT_RATIO * length(base)) return (change * length(base)) / MIN_HEIGHT_RATIO;
  const slope = (ray: Vec3): number => Math.tan(clamp(angle(ray), -MAX_ANGLE, MAX_ANGLE));
  return level * (slope(now) - slope(start));
}

/** True if a ray from the camera goes through the sphere around an object, or near it. */
export function isNear(camera: GeoPoint, center: GeoPoint, radiusM: number, ray: Vec3): boolean {
  const step = subtract(toEarthCentered(center), toEarthCentered(camera));
  const distance = length(step);
  if (distance <= radiusM) return true;
  const along = dot(step, ray) / length(ray);
  const aside = Math.sqrt(Math.max(0, distance ** 2 - along ** 2));
  // One percent of the distance is approximately 10 pixels.
  return along > 0 && aside <= radiusM + distance * 0.01;
}
