import { LIVING, PERSON } from "./catalogLiving.ts";
import { CAR_SPEEDS, define, fromKnots, fromMph, range, VEHICLES } from "./catalogVehicles.ts";
import type { ObjectDefinition, Part, PlacedObject, Project, Size } from "./model.ts";
import { box } from "./shapes.ts";
import { helicopter } from "./shapesAir.ts";
import { canopy } from "./shapesPeople.ts";
import { bicycle, bus, CITY_BUS, car, motorcycle, SEDAN, SMALL_VAN } from "./shapesRoad.ts";
import { size } from "./solids.ts";
import { metersPerSecondToMph } from "./units.ts";

// Each type has the source of its size, or docs/MOTION.md gives it.

function moving(
  id: string,
  name: string,
  sizeM: Size,
  color: string,
  draw: (sizeM: Size, color: string) => Part[],
  extra: Partial<ObjectDefinition> = {},
): ObjectDefinition {
  const base = define({
    id,
    name,
    category: "cars",
    sizeM,
    placement: "ground",
    speeds: CAR_SPEEDS,
    parts: draw(sizeM, color),
  });
  return { ...base, ...extra };
}

export const BUILT_IN_OBJECTS: ObjectDefinition[] = [
  ...LIVING,
  moving("bicycle", "Bicycle with rider", size(1.75, 0.6, 1.75), "#34d399", bicycle, {
    speeds: [
      range("slow ride", 0, fromMph(8)),
      range("usual ride", fromMph(8), fromMph(15.4)),
      range("fast ride or e-bike", fromMph(15.4), fromMph(28)),
    ],
  }),
  moving("motorcycle", "Motorcycle with rider", size(2.2, 0.8, 1.6), "#f87171", motorcycle),
  moving("sedan", "Car, sedan", size(4.92, 1.84, 1.445), "#60a5fa", (s, c) => car(s, c, SEDAN), {
    tags: ["car"],
  }),
  moving("taxi", "New York taxi, NV200", size(4.73, 1.73, 1.89), "#facc15", (s, c) => car(s, c, SMALL_VAN), {
    tags: ["car", "cab", "van"],
  }),
  moving("bus", "City bus, 40 ft", size(12.5, 2.59, 3.2), "#3b82f6", (s, c) => bus(s, c, CITY_BUS), {
    category: "buses",
    speeds: [
      range("average with stops", 0, fromMph(10)),
      range("city street", fromMph(10), fromMph(25)),
      range("fast road", fromMph(25), fromMph(65)),
    ],
  }),
  define({
    id: "aw139",
    name: "AW139 helicopter",
    category: "civil aircraft",
    tags: ["helicopter"],
    sizeM: size(16.65, 13.8, 4.98),
    placement: "any",
    speeds: [
      range("hover or approach", 0, fromKnots(60)),
      range("cruise", fromKnots(60), fromKnots(165)),
      range("maximum speed", fromKnots(165), fromKnots(167)),
    ],
    climbMps: 10.9,
    parts: helicopter(size(16.65, 13.8, 4.98), "#ffa500", {
      rotorM: 13.8,
      bodyM: 2.3,
      gear: "wheels",
      blades: 5,
      nose: 0.76,
      tailRotorSize: 0.27,
    }),
  }),
  define({
    id: "canopy",
    name: "Parachute canopy, 26 ft",
    category: "civil aircraft",
    tags: ["parachute"],
    sizeM: size(2.8, 7.92, 7.15),
    placement: "air",
    speeds: [
      range("slow flight with brakes", 0, fromMph(20)),
      range("usual flight", fromMph(20), fromMph(30)),
      range("small fast canopy", fromMph(30), fromMph(46)),
    ],
    sinkMps: 8.9,
    terminalMps: 5.1,
    parts: canopy(size(2.8, 7.92, 7.15), PERSON),
  }),
  ...VEHICLES,
];

/** The definitions of a project replace the built-in definitions with the same id. */
export function allDefinitions(project: Pick<Project, "objectDefinitions">): Map<string, ObjectDefinition> {
  return new Map([...BUILT_IN_OBJECTS, ...project.objectDefinitions].map((d) => [d.id, d]));
}

/** Gives the definition of an object, or a plain box of the correct size when it is missing. */
export function definitionFor(
  object: Pick<PlacedObject, "definitionId" | "sizeM">,
  definitions: ReadonlyMap<string, ObjectDefinition>,
): { definition: ObjectDefinition; missing: boolean } {
  const found = definitions.get(object.definitionId);
  if (found) return { definition: found, missing: false };
  const definition = define({
    id: object.definitionId,
    name: object.definitionId,
    category: "missing",
    sizeM: object.sizeM,
    placement: "any",
    speeds: [],
    parts: [box(object.sizeM, "#ff4d6d", {}, 0.6)],
  });
  return { definition, missing: true };
}

/**
 * Finds the types that have each word in their name, category or tags. If a word can start there, only those types
 * count. Thus "bus" does not find an Airbus, but "copter" finds a helicopter.
 */
export function searchDefinitions(
  definitions: Iterable<ObjectDefinition>,
  query: string,
): ObjectDefinition[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = [...definitions]
    .map((definition) => {
      const { name, category, tags } = definition;
      return { definition, text: [name, category, ...tags].join(" ").toLowerCase() };
    })
    .filter(({ text }) => words.every((word) => text.includes(word)));
  const exact = found.filter(({ text }) => {
    const starts = text.split(/[^a-z0-9]+/);
    return words.every((word) => starts.some((start) => start.startsWith(word)));
  });
  return (exact.length ? exact : found).map(({ definition }) => definition);
}

/** Size, usual speeds and source, for a tooltip. */
export function describeType({ sizeM, speeds, source, estimates }: ObjectDefinition): string {
  const dimensions = [sizeM.length, sizeM.width, sizeM.height].map((m) => `${m.toFixed(1)} m`).join(" × ");
  const mph = (speed: number): string => metersPerSecondToMph(speed).toFixed(0);
  return [
    `Length × width × height: ${dimensions}`,
    ...speeds.map((s) => `${s.name}: ${mph(s.minMps)} to ${mph(s.maxMps)} mph`),
    ...(estimates ? [`Estimates: ${estimates}`] : []),
    ...(source ? [`Source: ${source}`] : []),
  ].join("\n");
}
