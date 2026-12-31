import { toRadians } from "./core/angles.ts";
import { allDefinitions } from "./core/catalog.ts";
import { type GeoPoint, moveBy } from "./core/geo.ts";
import type { Size } from "./core/model.ts";
import type { AppState } from "./state.ts";

const AIR_DISTANCE_M = 25;
/** A large object starts farther away, so that the camera is not inside it. */
const airDistance = ({ length, width, height }: Size): number =>
  Math.max(AIR_DISTANCE_M, 1.5 * Math.max(length, width, height));

/** Puts the selected object type in the shot. A ground object needs the point that you clicked. */
export function placeObject(state: AppState, picked: GeoPoint | null): void {
  const definition = state.placing && allDefinitions(state.project).get(state.placing);
  const { shot, view } = state;
  if (!definition || !shot) return;
  let point = definition.placement === "air" ? null : picked;
  if (!point) {
    const pitch = toRadians(view.pitch);
    const heading = toRadians(view.heading);
    const distance = airDistance(definition.sizeM);
    const level = distance * Math.cos(pitch);
    const { lat, lon, heightM } = moveBy(view, level * Math.cos(heading), level * Math.sin(heading));
    point = {
      lat,
      lon,
      heightM: heightM + distance * Math.sin(pitch) - definition.sizeM.height / 2,
    };
  }
  const start = { lat: point.lat, lon: point.lon, heightM: point.heightM, yaw: view.heading };
  let number = 1;
  while (shot.objects.some((o) => o.id === `${definition.id}-${number}`)) number += 1;
  const id = `${definition.id}-${number}`;
  state.editShot((s) => {
    s.objects.push({
      id,
      label: number === 1 ? definition.name : `${definition.name} ${number}`,
      definitionId: definition.id,
      sizeM: definition.sizeM,
      start,
      motion: "steady",
    });
  });
  state.select({ placing: undefined, objectId: id, slot: "start" });
}
