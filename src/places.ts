import { distanceM, type GeoPoint } from "./core/geo.ts";
import { beforePlace, heightAbovePlace, type Place, viewOfPlace } from "./core/places.ts";
import type { Scene } from "./scene/scene.ts";
import type { AppState } from "./state.ts";

const CITY_LIMIT_MS = 10_000;
/** A flight over a longer distance loads the city on the way, and you see nothing of it. */
const FLIGHT_M = 5000;

/** Asks the local server, which asks the search service. */
export async function findPlaces(text: string, near: Pick<GeoPoint, "lat" | "lon">): Promise<Place[]> {
  let response: Response;
  try {
    response = await fetch("/api/places", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, lat: near.lat, lon: near.lon }),
    });
  } catch {
    throw new Error("The server does not answer");
  }
  const body = (await response.json()) as { places?: Place[]; error?: string };
  if (!body.places) throw new Error(body.error ?? `Error ${response.status}`);
  return body.places;
}

export type PlaceCity = Pick<Scene, "opened" | "surfaceHeights">;

/**
 * Moves the camera to a view of the place. It changes no shot, and it stops if the camera or the shot changes before.
 * Without the height of the city at the place, the camera could go below the ground, so it then stays.
 */
export async function goToPlace(
  state: AppState,
  city: PlaceCity,
  place: Pick<GeoPoint, "lat" | "lon">,
): Promise<void> {
  state.stop();
  const { view, shotId } = state;
  const hasCity = await inTime(city.opened());
  const surfaces = (...points: Pick<GeoPoint, "lat" | "lon">[]): Promise<(number | null)[]> =>
    // Without a city, the heights start at the sea.
    hasCity ? inTime(city.surfaceHeights(points)) : Promise.resolve(points.map(() => null));
  const [here = null, placeM = null] = await surfaces(view, place);
  if (hasCity && placeM === null)
    throw new Error("The city has no height at this place. The camera did not move.");
  const above = heightAbovePlace(view, here);
  const [cameraM = null] = await surfaces(beforePlace(view, place, above));
  if (state.view !== view || state.shotId !== shotId) return;
  const target = viewOfPlace(view, place, above, { placeM, cameraM });
  if (distanceM(view, target) > FLIGHT_M) state.setView(target);
  else state.flyTo(target);
}

async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    const error = new Error("The city at this place did not load in 10 seconds. The camera did not move.");
    timer = setTimeout(reject, CITY_LIMIT_MS, error);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}
