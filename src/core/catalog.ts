import { CAR_SPEEDS, define, fromKnots, fromMph, range, VEHICLES } from "./catalogVehicles.ts";
import type { ObjectDefinition, PlacedObject, Project, Size } from "./model.ts";
import { block, box, size } from "./shapes.ts";
import { metersPerSecondToMph } from "./units.ts";

// Each type has the source of its size, or docs/MOTION.md gives it.
const PERSON = size(0.35, 0.55, 1.83);
const PERSON_TERMINAL_MPS = 55;

/** One block on the ground. */
function moving(
  id: string,
  name: string,
  sizeM: Size,
  color: string,
  extra: Partial<ObjectDefinition>,
): ObjectDefinition {
  const base = define({
    id,
    name,
    category: "cars",
    sizeM,
    placement: "ground",
    speeds: CAR_SPEEDS,
    parts: block(sizeM, color),
  });
  return { ...base, ...extra };
}

export const BUILT_IN_OBJECTS: ObjectDefinition[] = [
  define({
    id: "human",
    name: "Person, 6 ft",
    category: "people",
    tags: ["human", "actor"],
    sizeM: PERSON,
    placement: "ground",
    speeds: [
      range("walk", 0.8, 1.8),
      range("jog", 1.8, fromMph(8)),
      range("fast run", fromMph(8), 8),
      range("sprint of a top athlete", 8, 12.42),
    ],
    terminalMps: PERSON_TERMINAL_MPS,
    parts: [box(PERSON, "#00ffff")],
  }),
  moving("dog", "Dog, large", size(0.9, 0.3, 0.65), "#d6a15c", {
    category: "animals",
    speeds: [range("walk", 0.4, 1.8), range("trot", 1.8, 3), range("run", 3, 10)],
  }),
  moving("cat", "Cat", size(0.46, 0.15, 0.25), "#c08457", {
    category: "animals",
    speeds: [range("walk", 0.2, 1), range("trot", 1, 3), range("run", 3, fromMph(30))],
  }),
  moving("horse", "Horse", size(2.4, 0.6, 1.65), "#8b5e3c", {
    category: "animals",
    speeds: [
      range("walk", 0.8, fromMph(5)),
      range("trot", fromMph(5), fromMph(10)),
      range("canter", fromMph(10), fromMph(17)),
      range("gallop", fromMph(17), fromMph(30)),
      range("race sprint", fromMph(30), fromMph(55)),
    ],
  }),
  moving("pigeon", "Pigeon", size(0.33, 0.65, 0.12), "#94a3b8", {
    category: "animals",
    placement: "any",
    speeds: [
      range("walk, start or landing", 0, fromMph(40)),
      range("usual flight", fromMph(40), fromMph(60)),
      range("racing pigeon", fromMph(60), fromMph(94.3)),
    ],
  }),
  moving("bicycle", "Bicycle with rider", size(1.75, 0.6, 1.75), "#34d399", {
    speeds: [
      range("slow ride", 0, fromMph(8)),
      range("usual ride", fromMph(8), fromMph(15.4)),
      range("fast ride or e-bike", fromMph(15.4), fromMph(28)),
    ],
  }),
  moving("motorcycle", "Motorcycle with rider", size(2.2, 0.8, 1.6), "#f87171", {}),
  moving("sedan", "Car, sedan", size(4.92, 1.84, 1.445), "#60a5fa", { tags: ["car"] }),
  moving("taxi", "New York taxi, NV200", size(4.73, 1.73, 1.89), "#facc15", { tags: ["car", "cab", "van"] }),
  moving("bus", "City bus, 40 ft", size(12.5, 2.59, 3.2), "#3b82f6", {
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
    parts: [
      box(size(16.65, 2.7, 3.2), "#ffa500", { bottom: 0.4 }, 0.6),
      { kind: "cylinder", radius: 6.9, height: 0.15, center: [0, 0, 4.8], color: "#ffff00", opacity: 0.28 },
    ],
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
    parts: [
      box(PERSON, "#00ffff", {}, 0.8),
      box(size(2.8, 7.92, 0.9), "#00ff00", { bottom: 6.25 }, 0.62),
      { kind: "line", from: [0, 0, 1.83], to: [0, 0, 6.3], color: "#ffffff" },
    ],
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

/** Finds the types that have each word in their name, category or tags. */
export function searchDefinitions(
  definitions: Iterable<ObjectDefinition>,
  query: string,
): ObjectDefinition[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return [...definitions].filter(({ name, category, tags }) => {
    const text = [name, category, ...tags].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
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
