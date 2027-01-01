/** Corrects the timing of a generated clip, so that an object follows the path of the shot. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { cameraAt, projectObject } from "../src/core/camera.ts";
import { BUILT_IN_OBJECTS } from "../src/core/catalog.ts";
import type { exportData } from "../src/core/exportShot.ts";
import { FRAME_FORMATS, FRAMES } from "../src/core/frame.ts";
import { placementAt } from "../src/core/motion.ts";
import { retime, type TimePoint } from "../src/core/retime.ts";

const HELP = `Corrects the timing of a generated clip. ffmpeg is necessary.

  npm run retime -- <shot.json> <clip.mp4> <new clip.mp4> <positions> [--object <id>] [--vertical]

  <positions>    Center of the object in the clip, in percent of the frame, at equal intervals
                 from the first to the last frame. Example: 65.2,67.8,71.7,77.3,85.0
  --object <id>  The object that you measured. The default is the first object of the shot.
  --vertical     The positions are from the top. Without it, they are from the left.`;
const FRAMES_PER_SECOND = 24;
const PLAN_STEPS = 96;

type ShotData = ReturnType<typeof exportData>;

/** Calculates the position of the object in the frame during the shot. */
function plannedPositions(data: ShotData, id: string | undefined, vertical: boolean): number[] {
  const [a, b] = data.moments;
  const object = id ? data.objects.find((o) => o.id === id) : data.objects[0];
  const start = a?.objects.find((o) => o.id === object?.id)?.place;
  const end = b?.objects.find((o) => o.id === object?.id)?.place;
  if (!a || !b || !object || !start || !end) throw new Error("The shot has no such object that moves");
  const { widthPx, heightPx } = data.image;
  const format = FRAME_FORMATS.find((f) => FRAMES[f].widthPx === widthPx && FRAMES[f].heightPx === heightPx);
  if (!format) throw new Error(`I do not know the image size ${widthPx} × ${heightPx} of the data file`);
  const { terminalMps } = BUILT_IN_OBJECTS.find((d) => d.name === object.type) ?? {};
  const motion = object.motion === "fall" || object.motion === "arc" ? object.motion : "steady";
  return Array.from({ length: PLAN_STEPS + 1 }, (_, i) => {
    const t = i / PLAN_STEPS;
    const camera = cameraAt({ cameraStart: a.camera, cameraEnd: b.camera }, t);
    const place = placementAt({ start, end, motion }, t, data.clipSeconds, terminalMps);
    const frame = projectObject(camera, place, object.sizeM, format);
    if (!frame) throw new Error("The object goes behind the camera");
    return vertical ? frame.yPercent : frame.xPercent;
  });
}

/** Writes the change of timing as an expression for the setpts filter of ffmpeg. */
function timeExpression(points: TimePoint[]): string {
  return points.slice(1).reduceRight((rest, to, i) => {
    const from = points[i] ?? to;
    const rate = (to.planned - from.planned) / (to.clip - from.clip || 1);
    const line = `${from.planned.toFixed(5)}+(T-${from.clip.toFixed(5)})*${rate.toFixed(5)}`;
    return rest ? `if(lt(T,${to.clip.toFixed(5)}),${line},${rest})` : line;
  }, "");
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    object: { type: "string" },
    vertical: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
const [dataFile, clip, output, list] = positionals;
if (values.help || !dataFile || !clip || !output || !list) {
  console.log(HELP);
  process.exit(values.help ? 0 : 1);
}
try {
  const measured = list.split(",").map(Number);
  if (measured.some(Number.isNaN)) throw new Error("The positions must be numbers with a comma between them");
  const data = JSON.parse(readFileSync(dataFile, "utf8")) as ShotData;
  // The last frame starts one frame before the end of the clip.
  const seconds = data.clipSeconds - 1 / FRAMES_PER_SECOND;
  const points = retime(measured, plannedPositions(data, values.object, values.vertical ?? false), seconds);
  const video = [
    `setpts='(${timeExpression(points)})/TB'`,
    // Some more frames at the end give the interpolation a next frame for the last one.
    "tpad=stop_mode=clone:stop_duration=0.5",
    `minterpolate=fps=${FRAMES_PER_SECOND}:mi_mode=mci:mc_mode=aobmc:vsbmc=1`,
  ].join(",");
  const encode = ["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "copy"];
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-y", "-i", clip, "-vf", video, ...encode, "-t", String(data.clipSeconds), output],
    { stdio: "inherit" },
  );
  console.log(`Saved ${output}`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
