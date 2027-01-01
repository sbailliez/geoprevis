import { clamp, toDegrees, toRadians } from "./angles.ts";
import { type GeoPoint, seaLevelM } from "./geo.ts";
import type { CameraKey } from "./model.ts";
import { moveToward } from "./relative.ts";

export const PLACE_CREDIT = "© OpenStreetMap contributors";
export const MAX_PLACE_TEXT = 200;

export interface Place {
  name: string;
  /** The type of the place, such as street, house or city. */
  kind: string;
  lat: number;
  lon: number;
}

const FORM = "Write the position as 40.7061, -73.9969";
const LETTER = "([NSEW])";
const ANGLE = String.raw`([+-]?\d+(?:\.\d+)?)\s*(°?)\s*(?:(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*"\s*)?)?`;
const BETWEEN = String.raw`(?:\s*[,;]\s*|\s+)`;
const LETTERS_AFTER = new RegExp(`^${ANGLE}${LETTER}?${BETWEEN}${ANGLE}${LETTER}?$`, "i");
const LETTERS_BEFORE = new RegExp(`^${LETTER}\\s*${ANGLE}${BETWEEN}${LETTER}\\s*${ANGLE}$`, "i");

interface Angle {
  degrees: number;
  letter: string;
  /** It is an angle also without a comma: "10 5" can be an address. */
  clear: boolean;
}

function readAngle([number = "", sign = "", minutes = "0", seconds = "0"]: string[], letter = ""): Angle {
  const size = Math.abs(Number(number)) + Number(minutes) / 60 + Number(seconds) / 3600;
  const negative = letter ? /[SW]/i.test(letter) : number.startsWith("-");
  return {
    degrees: negative ? -size : size,
    letter: letter.toUpperCase(),
    clear: /[.+-]/.test(number) || sign !== "" || letter !== "",
  };
}

function readPair(text: string): [Angle, Angle] | null {
  const after = LETTERS_AFTER.exec(text);
  if (after) return [readAngle(after.slice(1, 5), after[5]), readAngle(after.slice(6, 10), after[10])];
  const before = LETTERS_BEFORE.exec(text);
  return before && [readAngle(before.slice(2, 6), before[1]), readAngle(before.slice(7, 11), before[6])];
}

/** The text is a position and not an address, also if its form is not known. The search service must not get it. */
const isPosition = (text: string): boolean =>
  /^[\d\s.,;+\-°'"NSEW()]+$/i.test(text) && (/\d\.\d|°/.test(text) || (text.match(/\d+/g) ?? []).length > 3);

/**
 * Reads "40.7061, -73.9969", "40.7061° N, 73.9969° W" or "40°42'22\"N 73°59'49\"W". The result is null when the text is
 * not a position. A position that it cannot read is an error.
 */
export function parseCoordinates(text: string): Pick<GeoPoint, "lat" | "lon"> | null {
  const plain = text
    .replace(/[−–]/g, "-")
    .replace(/[′’]/g, "'")
    .replace(/[″”]|''/g, '"')
    .replace(/º/g, "°")
    .trim()
    .replace(/^\((.*)\)$/, "$1")
    .trim();
  const pair = readPair(plain);
  if (!pair || !(/[,;]/.test(plain) || pair.every(({ clear }) => clear) || /\s[+-]\d/.test(plain))) {
    if (isPosition(plain)) throw new Error(FORM);
    return null;
  }
  const [first, second] = pair;
  const isLon = ({ letter }: Angle): boolean => letter === "E" || letter === "W";
  const isLat = ({ letter }: Angle): boolean => letter === "N" || letter === "S";
  const [lat, lon] = isLon(first) || isLat(second) ? [second, first] : [first, second];
  if (isLon(lat) || isLat(lon)) throw new Error(FORM);
  if (Math.abs(lat.degrees) > 90 || Math.abs(lon.degrees) > 180) {
    // "300 S 400 E" is an address in some cities.
    if (!isPosition(plain) && !/[,;]/.test(plain)) return null;
    throw new Error("The latitude is from -90 to 90, and the longitude is from -180 to 180");
  }
  // 7 digits are approximately 1 cm.
  const round = ({ degrees }: Angle): number => Number(degrees.toFixed(7));
  return { lat: round(lat), lon: round(lon) };
}

/** From lower, the buildings hide the place. From higher, it is small. */
const LOWEST_M = 60;
const HIGHEST_M = 500;
const LOOK_DOWN_DEG = 40;
/** The camera stays this far above the city at its own position. */
const CLEAR_M = 30;

/** How high the camera goes above a place: its present height above the city, in a range that shows the place. */
export const heightAbovePlace = (view: CameraKey, surfaceM: number | null): number =>
  clamp(view.heightM - (surfaceM ?? seaLevelM(view)), LOWEST_M, HIGHEST_M);

/** The camera position that looks at a place from the side on which the camera is now turned. */
export const beforePlace = (
  view: CameraKey,
  place: Pick<GeoPoint, "lat" | "lon">,
  aboveM: number,
): Pick<GeoPoint, "lat" | "lon"> => {
  const distance = aboveM / Math.tan(toRadians(LOOK_DOWN_DEG));
  const { lat, lon } = moveToward(
    { lat: place.lat, lon: place.lon, heightM: 0 },
    view.heading + 180,
    distance,
  );
  return { lat, lon };
};

/** The view of a place. A surface is null when the city has none there. */
export function viewOfPlace(
  view: CameraKey,
  place: Pick<GeoPoint, "lat" | "lon">,
  aboveM: number,
  surfaces: { placeM: number | null; cameraM: number | null },
): CameraKey {
  const placeM = surfaces.placeM ?? seaLevelM(place);
  const heightM = Math.max(placeM + aboveM, (surfaces.cameraM ?? placeM) + CLEAR_M);
  const distance = aboveM / Math.tan(toRadians(LOOK_DOWN_DEG));
  const pitch = -toDegrees(Math.atan2(heightM - placeM, distance));
  return { ...view, ...beforePlace(view, place, aboveM), heightM, pitch };
}
