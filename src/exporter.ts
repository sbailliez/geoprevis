import { allDefinitions } from "./core/catalog.ts";
import { dataFile, exportConflict, exportData, exportMoments } from "./core/exportShot.ts";
import { frameOf } from "./core/frame.ts";
import type { Shot } from "./core/model.ts";
import {
  type MomentVisibility,
  notMeasured,
  type VisibilityReport,
  visibilityWarnings,
} from "./core/visibility.ts";
import type { Scene } from "./scene/scene.ts";
import type { AppState } from "./state.ts";

export interface ServerStatus {
  tilesUrl: string;
  citySource: "google" | "local";
  /** The local configuration permits the city in saved images. */
  exportCityImage: boolean;
  exportDir: string;
  /** The server of the place search, or null when the search is off. */
  searchHost: string | null;
}

export interface ExportResult extends VisibilityReport {
  files: string[];
  problems: string[];
}

const JPEG_QUALITY = 0.94;
const CREDITS_MARGIN = 12;
const CREDITS_LINE = 20;

/** Saves the images and the data of the shots. It returns one line for each problem and each warning. */
export async function exportShots(
  shots: Shot[],
  state: AppState,
  scene: Scene,
  server: ServerStatus,
  onProgress: (text: string) => void,
  signal: AbortSignal,
): Promise<ExportResult> {
  const { project } = state;
  const definitions = allDefinitions(project);
  const frame = frameOf(project);
  const withCity = server.exportCityImage;
  const problems: string[] = [];
  const files: string[] = [];
  const visibility: MomentVisibility[] = [];
  const visibilityNote = shots.some((shot) => shot.objects.length)
    ? notMeasured({ source: server.citySource, inImages: withCity })
    : undefined;
  const put = async (name: string, body: Blob): Promise<void> => {
    const response = await fetch(`/api/export/${name}`, {
      method: "PUT",
      headers: { "content-type": body.type },
      body,
      signal,
    });
    if (!response.ok) {
      const { error } = (await response.json()) as { error?: string };
      throw new Error(error ?? `Error ${response.status}`);
    }
    files.push(name);
  };

  // A flight to the selected shot continues, because stop() would leave the camera in the middle.
  if (state.playing) state.stop();
  await scene.capture(async (camera) => {
    for (const [index, shot] of shots.entries()) {
      const title = `${shot.id}, shot ${index + 1} of ${shots.length}`;
      try {
        const other = exportConflict(shot, project.shots);
        if (other) throw new Error(`shot ${other} uses the same file names. Change one name`);
        const moments = exportMoments(shot, withCity);
        const images: [string, Blob][] = [];
        const owners = new Set<string>();
        for (const moment of moments) {
          if (!moment.cityFile && !moment.guideFile) continue;
          const show = (text: string): void => onProgress(`${title} · position ${moment.name} · ${text}`);
          await camera.point(shot, moment.t, withCity, show, signal);
          for (const [file, objects] of [
            [moment.cityFile, false],
            [moment.guideFile, true],
          ] as const) {
            if (file)
              images.push([file, await toJpeg(camera.take(objects), withCity ? scene.credits() : "")]);
          }
          if (withCity) owners.add(scene.credits());
          // The pictures of this moment are complete, so the measurement cannot change them.
          if (!visibilityNote && shot.objects.length)
            moment.visiblePercent = await camera.measure(show, signal);
        }
        onProgress(`${title} · saves the files`);
        for (const [name, image] of images) await put(name, image);
        const failedTiles = scene.tiles.failed;
        const credits = [...owners].join(" / ");
        const city = { source: server.citySource, inImages: withCity, credits, failedTiles };
        const data = exportData(shot, definitions, moments, city, new Date().toISOString(), frame);
        // The data goes last. Thus a data file always has all its images.
        const json = `${JSON.stringify(data, null, 2)}\n`;
        await put(dataFile(shot), new Blob([json], { type: "application/json" }));
        for (const { name, visiblePercent } of moments) {
          if (!visiblePercent) continue;
          const objects = shot.objects.map(({ id, label }, i) => ({
            id,
            label,
            visiblePercent: visiblePercent[i] ?? null,
          }));
          visibility.push({ shot: shot.id, moment: name, objects });
        }
      } catch (error) {
        if (signal.aborted) return;
        problems.push(`${shot.id}: ${(error as Error).message}`);
      }
    }
  }, frame);
  if (withCity && scene.tiles.failed) {
    problems.push(
      `${scene.tiles.failed} tiles failed. Look for holes in the images, or reload and export again`,
    );
  }
  if (signal.aborted) problems.push("You stopped the export");
  return {
    files,
    problems,
    visibility,
    ...(visibilityNote && { visibilityNote }),
    warnings: visibilityWarnings(visibility),
  };
}

/** Divides a text into lines that are not wider than the limit. One word can be wider. */
export function wrapText(text: string, limit: number, widthOf: (line: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && widthOf(longer) <= limit) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Writes the credits of the city in the corner. In a narrow picture, they use more than one line. */
async function toJpeg(picture: HTMLCanvasElement, credits: string): Promise<Blob> {
  const context = picture.getContext("2d");
  if (!context) throw new Error("the browser cannot make the image");
  if (credits) {
    context.font = "16px system-ui, sans-serif";
    context.textAlign = "right";
    context.shadowColor = "#000";
    context.shadowBlur = 4;
    context.fillStyle = "#fff";
    const limit = picture.width - 2 * CREDITS_MARGIN;
    const lines = wrapText(credits, limit, (line) => context.measureText(line).width);
    for (const [i, line] of lines.reverse().entries()) {
      const y = picture.height - CREDITS_MARGIN - i * CREDITS_LINE;
      context.fillText(line, picture.width - CREDITS_MARGIN, y, limit);
    }
  }
  return new Promise((resolve, reject) =>
    picture.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("the browser cannot make the image"))),
      "image/jpeg",
      JPEG_QUALITY,
    ),
  );
}
