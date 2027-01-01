export type Tags = Record<string, string>;

const LEVEL_M = 3.2;
/** The height of a building when the map has no height and no levels. */
export const DEFAULT_HEIGHT_M = 9;
const DEFAULT_SMALL_M = 3.5;
const SMALL = new Set([
  "garage",
  "garages",
  "shed",
  "hut",
  "kiosk",
  "roof",
  "carport",
  "greenhouse",
  "toilets",
]);
/** The tallest building of the world is 828 m high. */
const MAX_HEIGHT_M = 1000;
const MAX_LEVELS = 200;

/** Reads 12, "12 m", "12,5", "39 ft" and 12'6". It uses the first value of "3;4". A negative value gives nothing. */
export function readMeters(value: string | undefined): number | undefined {
  if (value === undefined || value.length > 40) return undefined;
  const text = (value.split(";")[0] ?? "")
    .trim()
    .toLowerCase()
    .replace(/(\d),(\d)/, "$1.$2");
  const metric = /^(\d+(?:\.\d+)?)\s*(?:m|meters?|metres?)?$/.exec(text);
  if (metric) return Number(metric[1]);
  const feet = /^(\d+(?:\.\d+)?)\s*(?:'|′|ft|feet)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|″|'')?)?$/.exec(text);
  return feet ? (Number(feet[1]) + Number(feet[2] ?? 0) / 12) * 0.3048 : undefined;
}

const readLevels = (value: string | undefined): number | undefined => {
  const levels = readMeters(value);
  return levels !== undefined && levels <= MAX_LEVELS ? levels : undefined;
};

export interface Heights {
  /** The lowest point of the walls above the ground. */
  min: number;
  top: number;
  /** The map has no height, so the value is an estimate. */
  estimated: boolean;
}

/**
 * Gives nothing when the top is not above the lowest point. `outline` is the top of the building that a part
 * belongs to. A part without a height gets it.
 */
export function readHeights(tags: Tags, outline?: Heights): Heights | undefined {
  const levels = readLevels(tags["building:levels"]);
  const kind = tags.building ?? tags["building:part"] ?? "yes";
  const measured = readMeters(tags.height) ?? readMeters(tags["building:height"]);
  const known = measured !== undefined && measured > 0 && measured <= MAX_HEIGHT_M ? measured : undefined;
  const fromLevels = levels ? levels * LEVEL_M : undefined;
  const minLevel = readLevels(tags["building:min_level"]);
  const minHeight = readMeters(tags.min_height) ?? (minLevel === undefined ? undefined : minLevel * LEVEL_M);
  const fromOutline = outline && outline.top > (minHeight ?? 0) + 0.1 ? outline : undefined;
  const top =
    known ??
    fromLevels ??
    fromOutline?.top ??
    (minHeight ?? 0) + (SMALL.has(kind) ? DEFAULT_SMALL_M : DEFAULT_HEIGHT_M);
  const min = minHeight ?? (kind === "roof" ? Math.max(0, top - 0.5) : 0);
  return top - min > 0.1
    ? {
        min,
        top,
        estimated: known === undefined && fromLevels === undefined && (fromOutline?.estimated ?? true),
      }
    : undefined;
}

const COMPASS = [
  "n",
  "nne",
  "ne",
  "ene",
  "e",
  "ese",
  "se",
  "sse",
  "s",
  "ssw",
  "sw",
  "wsw",
  "w",
  "wnw",
  "nw",
  "nnw",
];

/** A compass angle in degrees from a number or from letters such as NNE. */
export function readDirection(value: string | undefined): number | undefined {
  const text = value?.trim().toLowerCase() ?? "";
  const index = COMPASS.indexOf(text);
  if (index >= 0) return index * 22.5;
  return /^\d+(\.\d+)?$/.test(text) && Number(text) <= 360 ? Number(text) : undefined;
}

export type Rgb = readonly [r: number, g: number, b: number];

const WALLS: Rgb[] = [
  [0.74, 0.7, 0.63],
  [0.66, 0.5, 0.43],
  [0.63, 0.66, 0.7],
  [0.78, 0.76, 0.72],
  [0.7, 0.63, 0.55],
  [0.58, 0.6, 0.63],
];
const GLASS: Rgb = [0.47, 0.58, 0.68];

const mix = (a: Rgb, b: Rgb, part: number): Rgb => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part,
];

/** A calm color. The same building always has the same color, and the color of the map changes it in part. */
export function wallColor(id: number, tags: Tags): Rgb {
  const number = Math.imul(id ^ (id >>> 9), 0x9e3779b1) >>> 0;
  let color = WALLS[number % WALLS.length] as Rgb;
  if (tags["building:material"] === "glass") color = GLASS;
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(tags["building:colour"] ?? "");
  if (hex) {
    const mapped = hex.slice(1).map((part) => Number.parseInt(part, 16) / 255) as [number, number, number];
    // A black or a white building hides its own edges.
    color = mix(color, mapped.map((c) => Math.min(0.85, Math.max(0.25, c))) as unknown as Rgb, 0.6);
  }
  const shade = 0.94 + ((number >>> 8) % 100) / 800;
  return [color[0] * shade, color[1] * shade, color[2] * shade];
}
