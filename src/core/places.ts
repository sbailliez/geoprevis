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

/** Reads "40.7061, -73.9969". The result is null when the text is not a pair of numbers. */
export function parseCoordinates(text: string): Pick<GeoPoint, "lat" | "lon"> | null {
  const match = /^\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const [lat, lon] = [Number(match[1]), Number(match[2])];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180)
    throw new Error("The latitude is from -90 to 90, and the longitude is from -180 to 180");
  return { lat, lon };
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
