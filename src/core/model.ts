import { z } from "zod";
import { FRAME_FORMATS } from "./frame.ts";

export const SCHEMA_VERSION = 1;
export const CLIP_SECONDS = [4, 6, 8] as const;
export const LENSES_MM = [16, 24, 35, 50, 85] as const;

const Finite = z.number().finite();
const Point = {
  lat: Finite.min(-90).max(90),
  lon: Finite.min(-180).max(180),
  /** Above the WGS84 ellipsoid. */
  heightM: Finite,
};
const Meters = Finite.positive().max(2000);
const Offset = z.tuple([Finite, Finite, Finite]);
const Color = z.string().regex(/^#[0-9a-f]{6}$/i);

export const CameraKey = z.strictObject({
  ...Point,
  /** Compass direction, 0 = north. */
  heading: Finite,
  /** 0 = horizon, -90 = straight down. */
  pitch: Finite.min(-90).max(90),
  lensMm: Finite.min(4).max(1200),
});

export const Placement = z.strictObject({
  ...Point,
  /** Compass direction of the front of the object, 0 = north. */
  yaw: Finite,
});

export const Size = z.strictObject({ length: Meters, width: Meters, height: Meters });

/** Part positions use x = right, y = front, z = up. The origin is the ground point below the object. */
export const Part = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("box"),
    size: Size,
    center: Offset,
    color: Color,
    opacity: Finite.min(0).max(1).default(0.7),
  }),
  z.strictObject({
    kind: z.literal("cylinder"),
    radius: Meters,
    height: Meters,
    center: Offset,
    color: Color,
    opacity: Finite.min(0).max(1).default(0.7),
  }),
  /** A closed solid. Each face is a convex list of point numbers, counterclockwise when you look from outside. */
  z
    .strictObject({
      kind: z.literal("solid"),
      points: z.array(Offset).min(4).max(1000),
      faces: z
        .array(z.array(z.int().min(0)).min(3))
        .min(4)
        .max(1000),
      color: Color,
      opacity: Finite.min(0).max(1).default(1),
    })
    .refine((part) => part.faces.every((face) => face.every((i) => i < part.points.length)), {
      message: "A face uses a point that does not exist",
    }),
  z.strictObject({ kind: z.literal("line"), from: Offset, to: Offset, color: Color }),
]);

export const Id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, "Use letters, digits, _ and - only");

const Speed = Finite.positive().max(1000);
const SpeedRange = z.strictObject({
  name: z.string().min(1).max(40),
  minMps: Finite.min(0),
  maxMps: Speed,
});

export const ObjectDefinition = z.strictObject({
  id: Id,
  name: z.string().min(1).max(80),
  category: z.string().min(1).max(40),
  tags: z.array(z.string().max(40)).default([]),
  sizeM: Size,
  /** "ground" must touch a surface. "air" starts in front of the camera. "any" can be on a surface or in the air. */
  placement: z.enum(["ground", "air", "any"]),
  /** Usual speeds, from slow to fast. */
  speeds: z.array(SpeedRange).max(10).default([]),
  /** An airplane cannot fly more slowly than this. */
  slowestMps: Speed.optional(),
  climbMps: Speed.optional(),
  sinkMps: Speed.optional(),
  /** Highest speed of a fall through air. Without it, a fall has no air resistance. */
  terminalMps: Speed.optional(),
  /** Where the size and the speeds come from. */
  source: z.string().max(500).optional(),
  /** The values that have no source. */
  estimates: z.string().max(200).optional(),
  shape: z.strictObject({ kind: z.literal("parts"), parts: z.array(Part).min(1).max(200) }),
});

export const MAX_PATH_POINTS = 20;

const ObjectFields = z.strictObject({
  id: Id,
  label: z.string().min(1).max(80),
  definitionId: Id,
  /** A copy of the size. It draws a box when the definition is missing. */
  sizeM: Size,
  start: Placement,
  end: Placement.optional(),
  /** steady: constant speed. fall: gravity from rest at A. arc: a jump or a throw from A to B. */
  motion: z.enum(["steady", "fall", "arc"]).default("steady"),
  /** Points that the object goes through between A and B, in this sequence. */
  via: z.array(z.strictObject(Point)).max(MAX_PATH_POINTS).optional(),
  /** Without it, the speed is constant. start: from rest. stop: to rest. */
  easing: z.enum(["start", "stop", "both"]).optional(),
});

export const PlacedObject = ObjectFields.refine(
  ({ end, motion, via, easing }) => (!via?.length && !easing) || (end && motion === "steady"),
  { message: 'Only an object with an end and the motion "steady" can have via or easing' },
);

export const Shot = z.strictObject({
  id: Id,
  name: z.string().max(200),
  notes: z.string().max(5000).default(""),
  clipSeconds: Finite.positive().max(600),
  cameraStart: CameraKey,
  cameraEnd: CameraKey.optional(),
  objects: z.array(PlacedObject).max(500),
});

function uniqueIds(items: { id: string }[], ctx: z.RefinementCtx, what: string): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) ctx.addIssue({ code: "custom", message: `Two ${what} have the id ${id}` });
    seen.add(id);
  }
}

export const Project = z
  .strictObject({
    schemaVersion: z.literal(SCHEMA_VERSION),
    name: z.string().min(1).max(200),
    /** The format of the images of all shots. Without it, the format is 16:9. */
    frame: z.enum(FRAME_FORMATS).optional(),
    shots: z.array(Shot).max(2000),
    objectDefinitions: z.array(ObjectDefinition).max(500),
  })
  .superRefine((project, ctx) => {
    uniqueIds(project.shots, ctx, "shots");
    uniqueIds(project.objectDefinitions, ctx, "object definitions");
    for (const shot of project.shots) uniqueIds(shot.objects, ctx, `objects of shot ${shot.id}`);
  });

export type CameraKey = z.infer<typeof CameraKey>;
export type Placement = z.infer<typeof Placement>;
export type Size = z.infer<typeof Size>;
export type Part = z.infer<typeof Part>;
export type ObjectDefinition = z.infer<typeof ObjectDefinition>;
export type PlacedObject = z.infer<typeof PlacedObject>;
export type Shot = z.infer<typeof Shot>;
export type Project = z.infer<typeof Project>;

export const emptyProject = (name: string): Project => ({
  schemaVersion: SCHEMA_VERSION,
  name,
  shots: [],
  objectDefinitions: [],
});

/** Reads a project and gives an error that a person can use. */
export function parseProject(value: unknown): Project {
  const version = (value as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === "number" && version > SCHEMA_VERSION) {
    throw new Error(
      `This project uses format ${version}. This version of geoprevis reads format ${SCHEMA_VERSION}. Update geoprevis.`,
    );
  }
  const result = Project.safeParse(value);
  if (!result.success) throw new Error(`The project file is not correct:\n${z.prettifyError(result.error)}`);
  return result.data;
}
