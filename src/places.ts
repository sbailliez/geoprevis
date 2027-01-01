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

/** Moves the camera to a view of the place. It changes no shot, and it stops if the camera or the shot changes before. */
export async function goToPlace(
  state: AppState,
  surfaceHeights: Scene["surfaceHeights"],
  place: Pick<GeoPoint, "lat" | "lon">,
): Promise<void> {
  state.stop();
  const { view, shotId } = state;
  const surfaces = async (...points: Pick<GeoPoint, "lat" | "lon">[]): Promise<(number | null)[]> => {
    const late = new Promise<null>((resolve) => setTimeout(resolve, CITY_LIMIT_MS, null));
    // Without a city, the heights start at the sea.
    const found = await Promise.race([surfaceHeights(points).catch(() => null), late]);
    return found ?? points.map(() => null);
  };
  const [here = null, placeM = null] = await surfaces(view, place);
  const above = heightAbovePlace(view, here);
  const [cameraM = null] = await surfaces(beforePlace(view, place, above));
  if (state.view !== view || state.shotId !== shotId) return;
  const target = viewOfPlace(view, place, above, { placeM, cameraM });
  if (distanceM(view, target) > FLIGHT_M) state.setView(target);
  else state.flyTo(target);
}
