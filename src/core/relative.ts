import { normalizeDegrees, toRadians } from "./angles.ts";
import { travelDirection } from "./camera.ts";
import { type GeoPoint, moveBy } from "./geo.ts";
import type { CameraKey } from "./model.ts";

/** A height above sea level or above the camera, or a height above the surface of the city. */
export interface Height {
  surface: boolean;
  meters: number;
}

/** A position in meters from a camera. Forward is the compass direction of the camera, and it is horizontal. */
export interface RelativePoint {
  forwardM: number;
  rightM: number;
  up: Height;
}

const SPEED_UNITS: Record<string, number> = { mps: 1, kmh: 1 / 3.6, mph: 0.44704, kn: 0.514444 };
const TURNS: Record<string, number> = { away: 0, right: 90, toward: 180, left: 270 };

function readNumber(text: string): number {
  const value = text.trim() === "" ? Number.NaN : Number(text);
  if (!Number.isFinite(value)) throw new Error(`"${text}" is not a number`);
  return value;
}

/** Reads "12.5", "surface" or "surface+1.7". */
export function parseHeight(text: string): Height {
  const match = /^surface(?:\+(.+))?$/.exec(text.trim());
  if (!match) return { surface: false, meters: readNumber(text) };
  return { surface: true, meters: match[1] === undefined ? 0 : readNumber(match[1]) };
}

/** Reads "forward,right,up", for example "30,4,surface". */
export function parseRelativePoint(text: string): RelativePoint {
  const [forward, right, up, ...rest] = text.split(",");
  if (forward === undefined || right === undefined || up === undefined || rest.length)
    throw new Error(`"${text}" is not forward,right,up. Example: 30,4,surface`);
  return { forwardM: readNumber(forward), rightM: readNumber(right), up: parseHeight(up) };
}

/** Reads a speed with its unit, for example "40mph". The result is in meters per second. */
export function parseSpeed(text: string): number {
  const match = /^([\d.]+)\s*(mps|kmh|mph|kn)$/.exec(text.trim());
  const factor = SPEED_UNITS[match?.[2] ?? ""];
  if (!match?.[1] || factor === undefined)
    throw new Error(`"${text}" is not a speed. Use mps, kmh, mph or kn. Example: 40mph`);
  return readNumber(match[1]) * factor;
}

/** Reads a compass direction in degrees, or left, right, away or toward for the camera. */
export function parseDirection(text: string, camera: Pick<CameraKey, "heading">): number {
  const turn = TURNS[text.trim()];
  return normalizeDegrees(turn === undefined ? readNumber(text) : camera.heading + turn);
}

/** Moves a point in a compass direction and keeps its height. */
export function moveToward<T extends GeoPoint>(point: T, direction: number, meters: number): T {
  const angle = toRadians(direction);
  return moveBy(point, meters * Math.cos(angle), meters * Math.sin(angle));
}

/** The point at a position from the camera, with the height of the camera. */
export function fromCamera(camera: CameraKey, { forwardM, rightM }: RelativePoint): GeoPoint {
  const { lat, lon, heightM } = camera;
  return moveToward(moveToward({ lat, lon, heightM }, camera.heading, forwardM), camera.heading + 90, rightM);
}

/** The direction from A to B, or the other value when B is at the same place or only above or below A. */
export function directionOr(a: GeoPoint, b: GeoPoint, otherwise: number): number {
  const level = { ...b, heightM: a.heightM };
  const moved = Math.abs(a.lat - b.lat) + Math.abs(a.lon - b.lon) > 1e-7;
  return moved ? travelDirection(a, level) : otherwise;
}
