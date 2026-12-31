import type { ObjectDefinition, PlacedObject, Project, Size } from "./model.ts";
import { feetToMeters } from "./units.ts";

// docs/MOTION.md gives the source of each speed and size, and says which values are estimates.
const fromMph = (mph: number): number => mph * 0.44704;
const fromKnots = (knots: number): number => (knots * 1852) / 3600;
const range = (name: string, minMps: number, maxMps: number) => ({ name, minMps, maxMps });
const size = (length: number, width: number, height: number): Size => ({ length, width, height });

const box = (sizeM: Size, color: string, z = sizeM.height / 2, opacity = 0.7) => ({
  kind: "box" as const,
  size: sizeM,
  center: [0, 0, z] as [number, number, number],
  color,
  opacity,
});

type Entry = Omit<ObjectDefinition, "shape" | "tags"> & {
  tags?: string[];
  parts: ObjectDefinition["shape"]["parts"];
};
const define = ({ parts, tags = [], ...rest }: Entry): ObjectDefinition => ({
  ...rest,
  tags,
  shape: { kind: "parts", parts },
});

const PERSON = size(0.35, 0.55, 1.83);
const PERSON_TERMINAL_MPS = 55;
const CAR_SPEEDS = [
  range("heavy city traffic", 0, fromMph(7)),
  range("city street", fromMph(7), fromMph(25)),
  range("fast road", fromMph(25), fromMph(75)),
];

/** One box on the ground. Its front has a second color, so you can see the direction. */
function vehicle(
  id: string,
  name: string,
  sizeM: Size,
  color: string,
  extra: Partial<Entry>,
): ObjectDefinition {
  const nose = size(sizeM.length * 0.12, sizeM.width * 0.9, sizeM.height * 0.4);
  const front = {
    ...box(nose, "#ffffff", sizeM.height * 0.3),
    center: [0, sizeM.length / 2 - nose.length / 2, sizeM.height * 0.3] as [number, number, number],
  };
  return define({
    id,
    name,
    category: "vehicles",
    sizeM,
    placement: "ground",
    speeds: CAR_SPEEDS,
    parts: [box(sizeM, color), front],
    ...extra,
  });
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
  vehicle("dog", "Dog, large", size(0.9, 0.3, 0.65), "#d6a15c", {
    category: "animals",
    speeds: [range("walk", 0.4, 1.8), range("trot", 1.8, 3), range("run", 3, 10)],
  }),
  vehicle("cat", "Cat", size(0.46, 0.15, 0.25), "#c08457", {
    category: "animals",
    speeds: [range("walk", 0.2, 1), range("trot", 1, 3), range("run", 3, fromMph(30))],
  }),
  vehicle("horse", "Horse", size(2.4, 0.6, 1.65), "#8b5e3c", {
    category: "animals",
    speeds: [
      range("walk", 0.8, fromMph(5)),
      range("trot", fromMph(5), fromMph(10)),
      range("canter", fromMph(10), fromMph(17)),
      range("gallop", fromMph(17), fromMph(30)),
      range("race sprint", fromMph(30), fromMph(55)),
    ],
  }),
  vehicle("pigeon", "Pigeon", size(0.33, 0.65, 0.12), "#94a3b8", {
    category: "animals",
    placement: "any",
    speeds: [
      range("walk, start or landing", 0, fromMph(40)),
      range("usual flight", fromMph(40), fromMph(60)),
      range("racing pigeon", fromMph(60), fromMph(94.3)),
    ],
  }),
  vehicle("bicycle", "Bicycle with rider", size(1.75, 0.6, 1.75), "#34d399", {
    speeds: [
      range("slow ride", 0, fromMph(8)),
      range("usual ride", fromMph(8), fromMph(15.4)),
      range("fast ride or e-bike", fromMph(15.4), fromMph(28)),
    ],
  }),
  vehicle("motorcycle", "Motorcycle with rider", size(2.2, 0.8, 1.6), "#f87171", {}),
  vehicle("sedan", "Car, sedan", size(4.92, 1.84, 1.445), "#60a5fa", { tags: ["car"] }),
  vehicle("taxi", "New York taxi, NV200", size(4.73, 1.73, 1.89), "#facc15", { tags: ["car", "cab", "van"] }),
  vehicle("bus", "City bus, 40 ft", size(12.5, 2.59, 3.2), "#3b82f6", {
    speeds: [
      range("average with stops", 0, fromMph(10)),
      range("city street", fromMph(10), fromMph(25)),
      range("fast road", fromMph(25), fromMph(65)),
    ],
  }),
  vehicle("ferry", "Staten Island ferry", size(97.5, 21.4, 20), "#f97316", {
    category: "boats",
    placement: "any",
    speeds: [
      range("harbor speed", 0, fromKnots(16.3)),
      range("maximum speed", fromKnots(16.3), fromKnots(17)),
    ],
  }),
  define({
    id: "aw139",
    name: "AW139 helicopter",
    category: "aircraft",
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
      box(size(16.65, 2.7, 3.2), "#ffa500", 2, 0.6),
      { kind: "cylinder", radius: 6.9, height: 0.15, center: [0, 0, 4.8], color: "#ffff00", opacity: 0.28 },
    ],
  }),
  vehicle(
    "cessna-172",
    "Small airplane, Cessna 172",
    size(feetToMeters(27.17), feetToMeters(36.08), feetToMeters(8.92)),
    "#f1f5f9",
    {
      category: "aircraft",
      placement: "air",
      slowestMps: fromKnots(40),
      speeds: [
        range("approach", fromKnots(40), fromKnots(75)),
        range("cruise", fromKnots(75), fromKnots(126)),
      ],
      parts: [
        box(size(feetToMeters(27.17), 1.1, 1.6), "#f1f5f9", 1.2),
        { ...box(size(1.5, feetToMeters(36.08), 0.15), "#f87171", 2.1), center: [0, 1.2, 2.1] },
      ],
    },
  ),
  vehicle("boeing-737-800", "Airliner, Boeing 737-800", size(39.5, 34.3, 12.5), "#e2e8f0", {
    category: "aircraft",
    placement: "air",
    slowestMps: fromKnots(110),
    speeds: [
      range("approach", fromKnots(110), fromKnots(160)),
      range("low altitude", fromKnots(160), fromKnots(250)),
      range("cruise at high altitude", fromKnots(250), fromKnots(470)),
    ],
    parts: [
      box(size(39.5, 3.8, 4), "#e2e8f0", 3.5),
      box(size(5, 34.3, 0.5), "#93c5fd", 3),
      { ...box(size(4, 0.4, 7), "#93c5fd", 9), center: [0, -17.5, 9] },
    ],
  }),
  define({
    id: "canopy",
    name: "Parachute canopy, 26 ft",
    category: "aircraft",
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
      box(PERSON, "#00ffff", 0.915, 0.8),
      box(size(2.8, 7.92, 0.9), "#00ff00", 6.7, 0.62),
      { kind: "line", from: [0, 0, 1.83], to: [0, 0, 6.3], color: "#ffffff" },
    ],
  }),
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
    parts: [box(object.sizeM, "#ff4d6d", undefined, 0.6)],
  });
  return { definition, missing: true };
}
