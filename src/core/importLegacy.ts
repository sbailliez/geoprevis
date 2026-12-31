import { normalizeDegrees } from "./angles.ts";
import { BUILT_IN_OBJECTS } from "./catalog.ts";
import {
  type CameraKey,
  type Placement,
  type Project,
  parseProject,
  SCHEMA_VERSION,
  type Shot,
} from "./model.ts";
import { feetToMeters } from "./units.ts";

interface LegacyCamera {
  lat: number;
  lon: number;
  alt_ft: number;
  heading: number;
  pitch: number;
  lens_mm?: number;
}
interface LegacyPlace {
  lat: number;
  lon: number;
  alt_ft: number;
  yaw?: number;
}
export interface LegacyRecord extends LegacyCamera {
  name?: string;
  duration_sec?: number;
  cam_end?: LegacyCamera;
  subject?: { type?: string; start?: LegacyPlace; end?: LegacyPlace };
}
export interface LegacyDefault extends LegacyCamera {
  id: string;
  name: string;
}

/**
 * The old boxes did not agree on the front. The length of the AW139 was on the x axis, so its yaw was 90
 * degrees less than the compass direction. The front of the canopy and of the person was correct.
 */
const YAW_CORRECTION: Record<string, number> = { aw139: 90 };

/** Reads the DEFAULT_SHOTS list from the text of nyc_scout.html. It does not run the script. */
export function readDefaultShots(html: string): LegacyDefault[] {
  const list = html.match(/const DEFAULT_SHOTS = \[([\s\S]*?)\n\s*\];/)?.[1];
  if (!list) throw new Error("I did not find DEFAULT_SHOTS in the HTML file");
  return [...list.matchAll(/\{(\s*id:[^{}]*)\}/g)].map(([, body = ""]) => {
    const fields: Record<string, string | number> = {};
    for (const [, key = "", text, number] of body.matchAll(/(\w+):\s*(?:"([^"]*)"|(-?[\d.]+))/g)) {
      fields[key] = text ?? Number(number);
    }
    return fields as unknown as LegacyDefault;
  });
}

const toCamera = (c: LegacyCamera): CameraKey => ({
  lat: c.lat,
  lon: c.lon,
  heightM: feetToMeters(c.alt_ft),
  heading: normalizeDegrees(c.heading),
  pitch: c.pitch,
  lensMm: c.lens_mm ?? 24,
});

const toPlacement = (p: LegacyPlace, type: string): Placement => ({
  lat: p.lat,
  lon: p.lon,
  heightM: feetToMeters(p.alt_ft),
  yaw: normalizeDegrees((p.yaw ?? 0) + (YAW_CORRECTION[type] ?? 0)),
});

const sameCamera = (a: LegacyCamera, b: LegacyCamera): boolean =>
  (["lat", "lon", "alt_ft", "heading", "pitch", "lens_mm"] as const).every((key) => a[key] === b[key]);

function toShot(id: string, record: LegacyRecord): Shot {
  const shot: Shot = {
    id,
    name: record.name ?? id,
    notes: "",
    clipSeconds: record.duration_sec && record.duration_sec > 0 ? record.duration_sec : 4,
    cameraStart: toCamera(record),
    objects: [],
  };
  if (record.cam_end) shot.cameraEnd = toCamera(record.cam_end);
  const { subject } = record;
  if (subject?.start) {
    const type = subject.type ?? "canopy";
    const definition = BUILT_IN_OBJECTS.find((d) => d.id === type);
    if (!definition) throw new Error(`Shot ${id} uses the unknown object ${type}`);
    const object: Shot["objects"][number] = {
      id: `${type}-1`,
      label: definition.name,
      definitionId: type,
      sizeM: definition.sizeM,
      start: toPlacement(subject.start, type),
      motion: "steady",
    };
    if (subject.end) object.end = toPlacement(subject.end, type);
    shot.objects.push(object);
  }
  return shot;
}

export function importLegacy(
  name: string,
  defaults: LegacyDefault[],
  cameras: Record<string, LegacyRecord>,
): { project: Project; messages: string[] } {
  const messages: string[] = [];
  const records = new Map<string, LegacyRecord>();
  for (const { id, ...rest } of defaults) records.set(id, rest);
  for (const [id, record] of Object.entries(cameras)) records.set(id, { ...records.get(id), ...record });

  const shots: Shot[] = [];
  const joined = new Map<string, string>();
  for (const [id, record] of records) {
    const parent = id.endsWith("_end") ? records.get(id.slice(0, -4)) : undefined;
    if (parent?.cam_end && sameCamera(parent.cam_end, record)) {
      joined.set(id.slice(0, -4), record.name ? `End: ${record.name}` : "");
      messages.push(`${id} is now the end camera of ${id.slice(0, -4)}`);
    } else {
      if (id.endsWith("_end")) messages.push(`${id} stays a separate shot`);
      shots.push(toShot(id, record));
    }
  }
  for (const shot of shots) shot.notes = joined.get(shot.id) ?? "";
  const project = parseProject({ schemaVersion: SCHEMA_VERSION, name, shots, objectDefinitions: [] });
  return { project, messages };
}
