import { type Cesium3DTileset, Color, type Viewer } from "cesium";
import { FRAMES, type FrameFormat } from "../core/frame.ts";
import type { Shot } from "../core/model.ts";
import type { VisibleObject } from "./objects.ts";
import { measureVisible } from "./visibility.ts";

/**
 * Permitted error of the tiles in pixels of the saved image. At the Brooklyn Bridge, 16 makes 2,500 requests for a
 * shot. With 8, there are more than 7,300.
 */
const CAPTURE_ERROR = 16;
const CACHE_BYTES = 2 * 1024 ** 3;
const STEP_MS = 40;
/** The number of steps without a request before the city is complete. One step is not sufficient, because a new tile can ask for its children. */
const QUIET_STEPS = 5;
const TIME_LIMIT_MS = 120_000;

export interface CaptureCamera {
  /** Points the camera and waits until the city is complete. */
  point(
    shot: Shot,
    t: number,
    withCity: boolean,
    onProgress: (text: string) => void,
    signal: AbortSignal,
  ): Promise<void>;
  take(withObjects: boolean): HTMLCanvasElement;
  /** The visible part of each object of the shot, in percent. Ask `notMeasured` first. */
  measure(onProgress: (text: string) => void, signal: AbortSignal): Promise<(number | null)[]>;
}

/**
 * Sets the scene to the export size and detail, runs the work, then puts each setting back. The caller does not
 * draw during this time.
 */
export async function captureWith(
  viewer: Viewer,
  frame: HTMLElement,
  tileset: Cesium3DTileset | undefined,
  pose: (shot: Shot, t: number, withObjects: boolean) => void,
  objectsAt: (shot: Shot, t: number) => VisibleObject[],
  pending: () => number,
  work: (camera: CaptureCamera) => Promise<void>,
  format: FrameFormat,
): Promise<void> {
  const { scene } = viewer;
  const { widthPx, heightPx, aspect } = FRAMES[format];
  const { skyBox, skyAtmosphere, sun, moon } = scene;
  const sky = [skyBox, skyAtmosphere, sun, moon].filter((item) => item !== undefined);
  const before = {
    sky: sky.map((item) => item.show),
    background: scene.backgroundColor,
    scale: viewer.resolutionScale,
    paths: viewer.entities.show,
    cache: tileset?.cacheBytes,
  };
  const ratio = 2;
  const render = (): void => {
    scene.requestRender();
    viewer.render();
  };
  let current: { shot: Shot; t: number } | undefined;

  const camera: CaptureCamera = {
    async point(shot, t, withCity, onProgress, signal) {
      if (withCity && !tileset) throw new Error("the city is not loaded");
      current = { shot, t };
      if (tileset) tileset.show = withCity;
      sky.forEach((item, i) => {
        item.show = withCity && (before.sky[i] ?? true);
      });
      scene.backgroundColor = withCity ? before.background : Color.fromCssColorString("#808080");
      pose(shot, t, false);
      render();
      if (!withCity || !tileset) return;
      const limit = performance.now() + TIME_LIMIT_MS;
      for (let quiet = 0; quiet < QUIET_STEPS; quiet = tileset.tilesLoaded ? quiet + 1 : 0) {
        if (performance.now() > limit) throw new Error("the city did not load completely in 2 minutes");
        onProgress(`the city loads… ${pending()}`);
        await new Promise((resolve) => setTimeout(resolve, STEP_MS));
        signal.throwIfAborted();
        render();
      }
      // Cesium lowers the detail without a message when the tiles do not fit in its memory limit.
      const { memoryAdjustedScreenSpaceError: used } = tileset as unknown as Record<string, number>;
      if (used !== undefined && used > tileset.maximumScreenSpaceError * 1.01) {
        throw new Error("the city does not fit in the memory limit at the export detail");
      }
    },
    take(withObjects) {
      if (!current) throw new Error("the camera has no position");
      pose(current.shot, current.t, withObjects);
      // The first render makes the new shapes, and the second render draws them.
      render();
      render();
      const picture = document.createElement("canvas");
      picture.width = widthPx;
      picture.height = heightPx;
      picture.getContext("2d")?.drawImage(scene.canvas, 0, 0, widthPx, heightPx);
      return picture;
    },
    async measure(onProgress, signal) {
      if (!current) throw new Error("the camera has no position");
      if (!tileset?.show) throw new Error("the city is not loaded");
      pose(current.shot, current.t, false);
      const objects = objectsAt(current.shot, current.t);
      return measureVisible(scene, tileset, objects, render, async (i) => {
        onProgress(`measures object ${i + 1} of ${objects.length}`);
        // Without this, a click on Stop has no effect before the last object.
        await new Promise((resolve) => setTimeout(resolve));
        signal.throwIfAborted();
      });
    },
  };

  try {
    viewer.useDefaultRenderLoop = false;
    viewer.entities.show = false;
    frame.style.width = `${widthPx / ratio}px`;
    frame.style.height = `${heightPx / ratio}px`;
    viewer.resolutionScale = ratio / window.devicePixelRatio;
    viewer.resize();
    const { width, height } = scene.canvas;
    if (Math.abs(width / height / aspect - 1) > 0.003) {
      throw new Error(`the picture has the wrong shape, ${width} × ${height}`);
    }
    if (tileset) {
      // Cesium divides the error by the pixel ratio. Without this correction, the detail depends on the screen.
      tileset.maximumScreenSpaceError = CAPTURE_ERROR / ratio;
      tileset.cacheBytes = Math.max(tileset.cacheBytes, CACHE_BYTES);
    }
    await work(camera);
  } finally {
    sky.forEach((item, i) => {
      item.show = before.sky[i] ?? true;
    });
    scene.backgroundColor = before.background;
    viewer.entities.show = before.paths;
    viewer.resolutionScale = before.scale;
    if (tileset) {
      tileset.show = true;
      if (before.cache !== undefined) tileset.cacheBytes = before.cache;
    }
    viewer.useDefaultRenderLoop = true;
  }
}
