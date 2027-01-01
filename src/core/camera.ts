import { lerp, lerpDegrees, toDegrees, toRadians } from "./angles.ts";
import { FRAMES, type FrameFormat, LONG_SIDE_MM } from "./frame.ts";
import {
  dot,
  type GeoPoint,
  type LocalFrame,
  localFrame,
  subtract,
  toEarthCentered,
  type Vec3,
} from "./geo.ts";
import type { CameraKey, Placement, Shot, Size } from "./model.ts";

const fov = (sideMm: number, lensMm: number): number => 2 * Math.atan(sideMm / (2 * lensMm));

/** The angle of view of the long side of the frame. It is vertical when the frame is higher than it is wide. */
export const longSideFov = (lensMm: number): number => fov(LONG_SIDE_MM, lensMm);

export const horizontalFov = (lensMm: number, frame: FrameFormat): number =>
  fov(FRAMES[frame].sensorWidthMm, lensMm);

export function cameraAt(shot: Pick<Shot, "cameraStart" | "cameraEnd">, t: number): CameraKey {
  const { cameraStart: a, cameraEnd: b } = shot;
  if (!b || t === 0) return a;
  if (t === 1) return b;
  return {
    ...pointAt(a, b, t),
    heading: lerpDegrees(a.heading, b.heading, t),
    pitch: lerp(a.pitch, b.pitch, t),
    lensMm: lerp(a.lensMm, b.lensMm, t),
  };
}

const pointAt = (a: GeoPoint, b: GeoPoint, t: number): GeoPoint => ({
  lat: lerp(a.lat, b.lat, t),
  lon: lerp(a.lon, b.lon, t),
  heightM: lerp(a.heightM, b.heightM, t),
});

const combine = (frame: LocalFrame, east: number, north: number, up: number): Vec3 => [
  frame.east[0] * east + frame.north[0] * north + frame.up[0] * up,
  frame.east[1] * east + frame.north[1] * north + frame.up[1] * up,
  frame.east[2] * east + frame.north[2] * north + frame.up[2] * up,
];

/** Earth-centered positions of the 8 corners of the box around an object. */
export function boxCorners(place: Placement, size: Size): Vec3[] {
  const origin = toEarthCentered(place);
  const frame = localFrame(place);
  const yaw = toRadians(place.yaw);
  const corners: Vec3[] = [];
  for (const x of [-size.width / 2, size.width / 2]) {
    for (const y of [-size.length / 2, size.length / 2]) {
      for (const z of [0, size.height]) {
        const offset = combine(
          frame,
          x * Math.cos(yaw) + y * Math.sin(yaw),
          y * Math.cos(yaw) - x * Math.sin(yaw),
          z,
        );
        corners.push([origin[0] + offset[0], origin[1] + offset[1], origin[2] + offset[2]]);
      }
    }
  }
  return corners;
}

export interface FramePosition {
  /** Center of the object, in percent of the frame, from the top left. */
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  distanceM: number;
}

/** Position in the frame of one point, or null when the point is behind the camera. */
export function projectPoint(
  camera: CameraKey,
  point: Vec3,
  frame: FrameFormat,
): { x: number; y: number; depthM: number } | null {
  const local = localFrame(camera);
  const heading = toRadians(camera.heading);
  const pitch = toRadians(camera.pitch);
  const forward = combine(
    local,
    Math.sin(heading) * Math.cos(pitch),
    Math.cos(heading) * Math.cos(pitch),
    Math.sin(pitch),
  );
  const right = combine(local, Math.cos(heading), -Math.sin(heading), 0);
  const up = combine(
    local,
    -Math.sin(heading) * Math.sin(pitch),
    -Math.cos(heading) * Math.sin(pitch),
    Math.cos(pitch),
  );
  const ray = subtract(point, toEarthCentered(camera));
  const depthM = dot(ray, forward);
  if (depthM <= 0.1) return null;
  const { aspect, sensorWidthMm } = FRAMES[frame];
  const scale = camera.lensMm / sensorWidthMm / depthM;
  return { x: 0.5 + dot(ray, right) * scale, y: 0.5 - dot(ray, up) * scale * aspect, depthM };
}

/** The rectangle that the object fills in the frame. It is null when a part is behind the camera. */
export function projectObject(
  camera: CameraKey,
  place: Placement,
  size: Size,
  frame: FrameFormat,
): FramePosition | null {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const corner of boxCorners(place, size)) {
    const point = projectPoint(camera, corner, frame);
    if (!point) return null;
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  const base = subtract(toEarthCentered(place), toEarthCentered(camera));
  return {
    xPercent: ((left + right) / 2) * 100,
    yPercent: ((top + bottom) / 2) * 100,
    widthPercent: (right - left) * 100,
    heightPercent: (bottom - top) * 100,
    distanceM: Math.hypot(...base),
  };
}

/** Compass direction of travel from a to b. */
export function travelDirection(a: GeoPoint, b: GeoPoint): number {
  const frame = localFrame(a);
  const step = subtract(toEarthCentered(b), toEarthCentered(a));
  return (toDegrees(Math.atan2(dot(step, frame.east), dot(step, frame.north))) + 360) % 360;
}

export const sameView = (a: CameraKey, b: CameraKey): boolean =>
  (["lat", "lon", "heightM", "heading", "pitch", "lensMm"] as const).every(
    (key) => Math.abs(a[key] - b[key]) < 1e-7,
  );
