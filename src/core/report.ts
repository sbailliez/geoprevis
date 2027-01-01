import { cameraAt, type FramePosition, projectObject } from "./camera.ts";
import { allDefinitions, definitionFor } from "./catalog.ts";
import { exportConflict, exportData, exportMoments, inFrame } from "./exportShot.ts";
import { type FrameFormat, frameOf } from "./frame.ts";
import { distanceM } from "./geo.ts";
import type { ObjectDefinition, PlacedObject, Project, Shot } from "./model.ts";
import { placementAt } from "./motion.ts";
import { pathPoints } from "./path.ts";

const STEPS = 24;
const TRACK_STEPS = 4;
/** With less than this part in the frame, the image does not show what the object is. */
const HIDDEN_PERCENT = 10;
/** A smaller object is difficult to see in the image. */
const SMALL_PERCENT = 1;
/** A street is not steeper than this. */
const STEEP = 0.35;

/** The facts of a shot and its problems. It does not know the city. */
export function shotReport(shot: Shot, project: Project) {
  const definitions = allDefinitions(project);
  const frame = frameOf(project);
  const moments = exportMoments(shot, false);
  const city = { source: "local", inImages: false, credits: "", failedTiles: 0 } as const;
  const data = exportData(shot, definitions, moments, city, "", frame);
  const warnings = [
    ...data.objects.flatMap(({ id, motionNotes }) =>
      motionNotes.filter((note) => note.warning).map((note) => `${id}: ${note.text}`),
    ),
    ...shot.objects.flatMap((object) => objectWarnings(shot, object, definitions, frame)),
  ];
  const tracks = new Map(shot.objects.map((object) => [object.id, track(shot, object, definitions, frame)]));
  const conflict = exportConflict(shot, project.shots);
  if (conflict) warnings.push(`the shot ${conflict} writes the same export files`);
  return {
    shot: data.shot,
    name: data.name,
    notes: data.notes,
    clipSeconds: data.clipSeconds,
    cameraSpeedMps: data.cameraSpeedMps,
    moments: data.moments.map(({ name, seconds, camera, objects }) => ({ name, seconds, camera, objects })),
    objects: data.objects.map((object) => ({ ...object, track: tracks.get(object.id) ?? [] })),
    ...(data.visibilityNote && { visibilityNote: data.visibilityNote }),
    warnings,
  };
}

export type ShotReport = ReturnType<typeof shotReport>;

function frameAt(
  shot: Shot,
  object: PlacedObject,
  definition: ObjectDefinition,
  t: number,
  frame: FrameFormat,
) {
  const place = placementAt(object, t, shot.clipSeconds, definition.terminalMps);
  return projectObject(cameraAt(shot, t), place, object.sizeM, frame);
}

/** The part of the rectangle of an object that is in the frame, in percent. */
function inFramePercent({ xPercent, yPercent, widthPercent, heightPercent }: FramePosition): number {
  const part = (center: number, size: number): number =>
    Math.max(0, Math.min(100, center + size / 2) - Math.max(0, center - size / 2)) / size;
  return 100 * part(xPercent, widthPercent) * part(yPercent, heightPercent);
}

/** The position in the frame during the clip. It is null when a part of the object is behind the camera. */
function track(
  shot: Shot,
  object: PlacedObject,
  definitions: ReadonlyMap<string, ObjectDefinition>,
  frame: FrameFormat,
) {
  const { definition } = definitionFor(object, definitions);
  return Array.from({ length: TRACK_STEPS + 1 }, (_, i) => {
    const t = i / TRACK_STEPS;
    const at = frameAt(shot, object, definition, t, frame);
    return {
      seconds: Number((t * shot.clipSeconds).toFixed(2)),
      frame: at && {
        xPercent: Number(at.xPercent.toFixed(1)),
        yPercent: Number(at.yPercent.toFixed(1)),
        inFramePercent: Math.round(inFramePercent(at)),
      },
    };
  });
}

function objectWarnings(
  shot: Shot,
  object: PlacedObject,
  definitions: ReadonlyMap<string, ObjectDefinition>,
  frame: FrameFormat,
): string[] {
  const { definition, missing } = definitionFor(object, definitions);
  const frames = Array.from({ length: STEPS + 1 }, (_, i) =>
    frameAt(shot, object, definition, i / STEPS, frame),
  );
  const visible = frames.filter((frame) => frame !== null).filter(inFrame);
  const warnings: string[] = [];
  if (missing) warnings.push("its type is not in the catalog, so it is a box");
  const ends = [frames[0], frames.at(-1)];
  if (!visible.length) warnings.push("it is not in the frame");
  else if (ends.every((frame) => !frame || inFramePercent(frame) < HIDDEN_PERCENT))
    warnings.push("no exported image shows it, because it is in the frame only between A and B");
  else if (visible.every((f) => Math.max(f.widthPercent, f.heightPercent) < SMALL_PERCENT))
    warnings.push(`it fills less than ${SMALL_PERCENT} % of the frame`);
  if (object.end && object.motion === "steady" && definition.placement === "ground") {
    const points = pathPoints(object);
    const rises = points.slice(1).map((to, i) => {
      const from = points[i] ?? to;
      const rise = Math.abs(to.heightM - from.heightM);
      return rise > 2 && rise > STEEP * distanceM(from, { ...to, heightM: from.heightM }) ? rise : 0;
    });
    const rise = Math.max(...rises);
    const where = points.length > 2 ? "One end or point" : "One end";
    if (rise) warnings.push(`its height changes by ${rise.toFixed(0)} m. ${where} can be on a roof`);
  }
  return warnings.map((text) => `${object.id}: ${text}`);
}

/** The report as text for a person. */
export function reportText(report: ShotReport): string {
  const lines = [`${report.shot}  ${report.name}  ${report.clipSeconds} s`.trimEnd()];
  for (const { name, camera, objects } of report.moments) {
    const { lensMm, heading, pitch, aboveSeaLevelM } = camera;
    lines.push(
      `  ${name}  ${lensMm.toFixed(0)} mm, heading ${heading.toFixed(0)}°, pitch ${pitch.toFixed(0)}°, ${aboveSeaLevelM.toFixed(1)} m above sea`,
    );
    for (const { id, place, frame } of objects) {
      const where = frame
        ? `${frame.xPercent.toFixed(0)} % from the left, ${frame.yPercent.toFixed(0)} % from the top, ${frame.widthPercent.toFixed(0)} % of the width, ${frame.distanceM.toFixed(0)} m away${frame.visible ? "" : ", outside the frame"}`
        : "behind the camera";
      lines.push(`     ${id}: ${where}, base ${place.aboveSeaLevelM.toFixed(1)} m above sea`);
    }
  }
  for (const { id, motionNotes, track: points, via } of report.objects) {
    if (report.moments.length > 1) {
      const parts = points.map(({ seconds, frame }) => `${seconds} s ${frame?.inFramePercent ?? 0} %`);
      lines.push(`  ${id}: part in the frame at ${parts.join(", ")}`);
    }
    if (via) lines.push(`  ${id}: goes through its points at ${via.map((p) => `${p.seconds} s`).join(", ")}`);
    if (motionNotes.length) lines.push(`  ${id}: ${motionNotes.map((note) => note.text).join(", ")}`);
  }
  for (const warning of report.warnings) lines.push(`  WARNING  ${warning}`);
  return lines.join("\n");
}
