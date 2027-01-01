import type { ObjectDefinition, PlacedObject, Placement, Shot } from "./model.ts";

/** Adds an object of a type to a shot. Its id is the id of the type and the first free number. */
export function addObject(shot: Shot, definition: ObjectDefinition, start: Placement): PlacedObject {
  let number = 1;
  while (shot.objects.some((o) => o.id === `${definition.id}-${number}`)) number += 1;
  const object: PlacedObject = {
    id: `${definition.id}-${number}`,
    label: number === 1 ? definition.name : `${definition.name} ${number}`,
    definitionId: definition.id,
    sizeM: definition.sizeM,
    start,
    motion: "steady",
  };
  shot.objects.push(object);
  return object;
}
