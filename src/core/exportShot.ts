import { toDegrees } from "./angles.ts";
import { cameraAt, type FramePosition, horizontalFov, projectObject } from "./camera.ts";
import { definitionFor } from "./catalog.ts";
import { FRAMES, type FrameFormat } from "./frame.ts";
import { aboveSeaLevelM, distanceM, type GeoPoint } from "./geo.ts";
import type { ObjectDefinition, PlacedObject, Shot } from "./model.ts";
import { describeMotion, placementAt, pointTime, steadyFacts } from "./motion.ts";
import { pathLengthM } from "./path.ts";
import { notMeasured } from "./visibility.ts";

/** One moment of the shot: A at t = 0 or B at t = 1. */
export interface ExportMoment {
  name: "A" | "B";
  t: 0 | 1;
  cityFile?: string;
  guideFile?: string;
  /** The visible part of each object of the shot, if geoprevis measured it. */
  visiblePercent?: (number | null)[];
}

const EXPORT_FILE =
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}_(?:(pov|end_pov|start_guide|end_guide)\.jpg|shot\.json)$/;

/** The kind of an export file, or null when the name is not permitted. */
export function exportFileKind(name: string): "city" | "guide" | "data" | null {
  const match = EXPORT_FILE.exec(name);
  if (!match) return null;
  if (!match[1]) return "data";
  return match[1].endsWith("pov") ? "city" : "guide";
}

/** The images of a shot. B exists when the camera or an object moves. */
export function exportMoments(shot: Shot, withCity: boolean): ExportMoment[] {
  const guide = shot.objects.length > 0;
  const moments: ExportMoment[] = [
    {
      name: "A",
      t: 0,
      ...(withCity && { cityFile: `${shot.id}_pov.jpg` }),
      ...(guide && { guideFile: `${shot.id}_start_guide.jpg` }),
    },
  ];
  if (shot.cameraEnd || shot.objects.some((object) => object.end)) {
    moments.push({
      name: "B",
      t: 1,
      // Without a second camera, the city is the same as at A.
      ...(withCity && shot.cameraEnd && { cityFile: `${shot.id}_end_pov.jpg` }),
      ...(guide && { guideFile: `${shot.id}_end_guide.jpg` }),
    });
  }
  return moments;
}

export const dataFile = (shot: Pick<Shot, "id">): string => `${shot.id}_shot.json`;

/** A different shot that writes one of the same files, such as the shots 6A and 6A_end. */
export function exportConflict(shot: Shot, shots: Shot[]): string | undefined {
  // A Mac and Windows see upper case and lower case as the same file name.
  const names = (s: Shot): string[] =>
    [dataFile(s), ...exportMoments(s, true).flatMap((m) => [m.cityFile ?? "", m.guideFile ?? ""])]
      .filter(Boolean)
      .map((name) => name.toLowerCase());
  const own = new Set(names(shot));
  return shots.find((other) => other.id !== shot.id && names(other).some((name) => own.has(name)))?.id;
}

export interface CityInfo {
  source: "google" | "local";
  inImages: boolean;
  credits: string;
  /** Tiles that failed since the page opened. */
  failedTiles: number;
}

/** A part of the object is in the frame. A building can still hide it. */
export const inFrame = (at: FramePosition): boolean =>
  Math.abs(at.xPercent - 50) < 50 + at.widthPercent / 2 &&
  Math.abs(at.yPercent - 50) < 50 + at.heightPercent / 2;

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

const POSITION_STEPS = 24;

interface PathData {
  averageSpeedMps?: number;
  highestSpeedMps?: number;
  pathLengthM?: number;
  /** The points between A and B, and the time at which the object is there. */
  via?: (GeoPoint & { aboveSeaLevelM: number; seconds: number })[];
  easing?: PlacedObject["easing"];
  positions?: ReturnType<typeof positions>;
}

/** The facts about the path of an object that moves. A straight path at a constant speed has no list of positions. */
function pathData(shot: Shot, object: PlacedObject, frame: FrameFormat): PathData {
  const { end, motion, via, easing } = object;
  if (!end) return {};
  if (motion !== "steady") return { averageSpeedMps: round(pathLengthM(object) / shot.clipSeconds, 2) };
  const { lengthM, averageMps, highestMps } = steadyFacts(object, shot.clipSeconds);
  return {
    averageSpeedMps: round(averageMps, 2),
    highestSpeedMps: round(highestMps, 2),
    pathLengthM: round(lengthM, 2),
    ...(via?.length && {
      via: via.map((point, i) => ({
        ...point,
        aboveSeaLevelM: round(aboveSeaLevelM(point), 2),
        seconds: round(pointTime(object, i) * shot.clipSeconds, 2),
      })),
    }),
    ...(easing && { easing }),
    ...((via?.length || easing) && { positions: positions(shot, object, frame) }),
  };
}

/** The place and the center in the frame at equal intervals of the clip. */
function positions(shot: Shot, object: PlacedObject, frame: FrameFormat) {
  return Array.from({ length: POSITION_STEPS + 1 }, (_, i) => {
    const t = i / POSITION_STEPS;
    const { lat, lon, heightM, yaw } = placementAt(object, t, shot.clipSeconds);
    const at = projectObject(cameraAt(shot, t), { lat, lon, heightM, yaw }, object.sizeM, frame);
    return {
      seconds: round(t * shot.clipSeconds, 3),
      // 7 digits of a degree are approximately 1 cm.
      place: { lat: round(lat, 7), lon: round(lon, 7), heightM: round(heightM, 2), yaw: round(yaw, 1) },
      frame: at && { xPercent: round(at.xPercent, 2), yPercent: round(at.yPercent, 2) },
    };
  });
}

/** The facts about a shot for the person or the program that makes the final image. */
export function exportData(
  shot: Shot,
  definitions: ReadonlyMap<string, ObjectDefinition>,
  moments: ExportMoment[],
  city: CityInfo,
  exportedAt: string,
  frame: FrameFormat,
) {
  const { widthPx, heightPx, sensorWidthMm } = FRAMES[frame];
  const speed = (meters: number): number => round(meters / shot.clipSeconds, 2);
  const visibilityNote = shot.objects.length ? notMeasured(city) : undefined;
  return {
    schemaVersion: 1,
    exportedAt,
    shot: shot.id,
    name: shot.name,
    notes: shot.notes,
    clipSeconds: shot.clipSeconds,
    image: { widthPx, heightPx, sensorWidthMm },
    city,
    ...(visibilityNote && { visibilityNote }),
    ...(shot.cameraEnd && { cameraSpeedMps: speed(distanceM(shot.cameraStart, shot.cameraEnd)) }),
    moments: moments.map(({ name, t, cityFile, guideFile, visiblePercent }) => {
      const camera = cameraAt(shot, t);
      return {
        name,
        seconds: t * shot.clipSeconds,
        cityFile,
        guideFile,
        camera: {
          ...camera,
          aboveSeaLevelM: round(aboveSeaLevelM(camera), 2),
          horizontalFovDegrees: round(toDegrees(horizontalFov(camera.lensMm, frame)), 2),
        },
        objects: shot.objects.map((object, i) => {
          const { definition } = definitionFor(object, definitions);
          const place = placementAt(object, t, shot.clipSeconds, definition.terminalMps);
          const at = projectObject(camera, place, object.sizeM, frame);
          return {
            id: object.id,
            place: { ...place, aboveSeaLevelM: round(aboveSeaLevelM(place), 2) },
            /** Percent of the frame from the top left. It is null when a part is behind the camera. */
            frame: at && {
              xPercent: round(at.xPercent, 2),
              yPercent: round(at.yPercent, 2),
              widthPercent: round(at.widthPercent, 2),
              heightPercent: round(at.heightPercent, 2),
              distanceM: round(at.distanceM, 2),
              /** A part of the box is in the frame. It does not tell if a building hides the object. */
              visible: inFrame(at),
            },
            ...(visiblePercent && { visiblePercent: visiblePercent[i] ?? null }),
          };
        }),
      };
    }),
    objects: shot.objects.map((object) => {
      const { definition } = definitionFor(object, definitions);
      return {
        id: object.id,
        label: object.label,
        type: definition.name,
        category: definition.category,
        sizeM: object.sizeM,
        motion: object.end ? object.motion : "none",
        ...pathData(shot, object, frame),
        motionNotes: describeMotion(object, definition, shot.clipSeconds),
      };
    }),
  };
}
