import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  Cesium3DTileset,
  Math as CesiumMath,
  Color,
  Entity,
  Ion,
  type PerspectiveFrustum,
  PolylineDashMaterialProperty,
  PrimitiveCollection,
  Ray,
  RequestScheduler,
  SceneTransforms,
  SkyAtmosphere,
  Viewer,
} from "cesium";
import { toRadians } from "../core/angles.ts";
import { cameraAt, longSideFov } from "../core/camera.ts";
import { allDefinitions, definitionFor } from "../core/catalog.ts";
import { isNear } from "../core/drag.ts";
import { FRAMES, type FrameFormat, frameOf } from "../core/frame.ts";
import type { GeoPoint, Vec3 } from "../core/geo.ts";
import type { CameraKey, Shot } from "../core/model.ts";
import { placementAt } from "../core/motion.ts";
import { pathLine } from "../core/path.ts";
import type { ObjectHit, Role } from "../dragging.ts";
import type { AppState, Detail } from "../state.ts";
import { type CaptureCamera, captureWith } from "./capture.ts";
import { ObjectRenderer, type VisibleObject } from "./objects.ts";

/** Permitted error of the tiles in pixels. A small value gives more detail and a longer load. */
const DETAIL_ERROR: Record<Detail, number> = { draft: 16, medium: 8, fine: 4 };
const MAX_PIXEL_RATIO = 1.5;
const GIBIBYTE = 1024 ** 3;
/** One place uses 0.4 to 0.5 GiB. Below the limit, a return to an earlier place loads nothing. */
const TILE_MEMORY =
  ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8 ? 3 * GIBIBYTE : GIBIBYTE;

/** A small object far away is easier to select when the pointer is this wide. */
const PICK_PX = 7;

interface RayPicker {
  pickFromRay(ray: Ray, ignored: unknown[]): { position?: Cartesian3 } | undefined;
}

interface RectanglePicker {
  _picking: {
    pick(
      scene: unknown,
      at: Cartesian2,
      width: number,
      height: number,
      limit: number,
    ): { primitive?: unknown; id?: unknown }[];
  };
}

export interface TileStatus {
  ready: boolean;
  pending: number;
  failed: number;
  error: string;
}

export class Scene {
  readonly viewer: Viewer;
  readonly tiles: TileStatus = { ready: false, pending: 0, failed: 0, error: "" };
  private readonly state: AppState;
  private readonly frame: HTMLElement;
  private readonly fitFrame: () => void;
  private fitted: FrameFormat | undefined;
  private capturing = false;
  private readonly objects: ObjectRenderer;
  private tileset: Cesium3DTileset | undefined;
  private opening: Promise<void> | undefined;
  private drawnVersion = -1;
  private surface: { key: string; height: number | undefined } | undefined;

  constructor(stage: HTMLElement, frame: HTMLElement, state: AppState) {
    this.state = state;
    this.frame = frame;
    Ion.defaultAccessToken = "";
    RequestScheduler.maximumRequestsPerServer = 18;
    this.viewer = new Viewer(frame, {
      globe: false,
      baseLayer: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      scene3DOnly: true,
      skyAtmosphere: new SkyAtmosphere(),
      requestRenderMode: true,
      maximumRenderTimeChange: Number.POSITIVE_INFINITY,
    });
    this.viewer.screenSpaceEventHandler.destroy();
    this.viewer.useBrowserRecommendedResolution = false;
    this.viewer.resolutionScale = Math.min(1, MAX_PIXEL_RATIO / window.devicePixelRatio);
    this.viewer.scene.screenSpaceCameraController.enableInputs = false;
    this.objects = new ObjectRenderer(this.viewer.scene.primitives.add(new PrimitiveCollection()));

    // The canvas always has the shape of the export frame. Thus the lens is correct in each window.
    this.fitFrame = (): void => {
      if (this.capturing) return;
      this.fitted = frameOf(state.project);
      const { aspect } = FRAMES[this.fitted];
      const width = Math.min(stage.clientWidth, stage.clientHeight * aspect);
      frame.style.width = `${Math.floor(width)}px`;
      frame.style.height = `${Math.floor(width / aspect)}px`;
      this.viewer.resize();
      this.viewer.scene.requestRender();
    };
    new ResizeObserver(this.fitFrame).observe(stage);
    this.fitFrame();
  }

  loadTiles(url: string): Promise<void> {
    this.opening = this.openTiles(url);
    return this.opening;
  }

  /** Waits for the first answer of the city. The result is false when the page asks for no city. */
  async opened(): Promise<boolean> {
    await this.opening;
    if (this.tiles.error) throw new Error(this.tiles.error);
    return this.hasCity;
  }

  private async openTiles(url: string): Promise<void> {
    try {
      const tileset = await Cesium3DTileset.fromUrl(url, {
        showCreditsOnScreen: true,
        maximumScreenSpaceError: DETAIL_ERROR[this.state.detail],
        // These 2 options lower the detail far from the camera and at the edges of the frame.
        dynamicScreenSpaceError: false,
        foveatedScreenSpaceError: false,
        cacheBytes: TILE_MEMORY,
        maximumCacheOverflowBytes: GIBIBYTE / 2,
      });
      this.viewer.scene.primitives.add(tileset);
      this.tileset = tileset;
      tileset.loadProgress.addEventListener((pending: number, processing: number) => {
        this.tiles.pending = pending + processing;
        this.tiles.ready = this.tiles.pending === 0;
        this.state.notify();
      });
      tileset.tileFailed.addEventListener(() => {
        this.tiles.failed += 1;
        this.state.notify();
      });
    } catch (error) {
      this.tiles.error = await explain(url, error);
    }
    this.state.notify();
  }

  draw(): void {
    if (this.capturing) return;
    const { view, detail, version, project } = this.state;
    if (this.fitted !== frameOf(project)) this.fitFrame();
    this.pointCamera(view);
    if (this.tileset) this.tileset.maximumScreenSpaceError = DETAIL_ERROR[detail];
    const { shot, t } = this.state;
    this.objects.show(shot ? this.objectsOf(shot, t) : []);
    if (version !== this.drawnVersion) {
      this.drawnVersion = version;
      this.drawPaths();
    }
    this.viewer.scene.requestRender();
  }

  get hasCity(): boolean {
    return this.tileset !== undefined;
  }

  /** Runs the work with the scene in the export size. The page does not draw its own view during this time. */
  async capture(work: (camera: CaptureCamera) => Promise<void>, format: FrameFormat): Promise<void> {
    if (this.capturing) throw new Error("An export runs now");
    this.capturing = true;
    const objectsAt = (shot: Shot, t: number) => this.objectsOf(shot, t).filter((object) => !object.ghost);
    const pose = (shot: Shot, t: number, withObjects: boolean): void => {
      this.pointCamera(cameraAt(shot, t));
      this.objects.show(withObjects ? objectsAt(shot, t) : []);
    };
    try {
      const pending = (): number => this.tiles.pending;
      await captureWith(this.viewer, this.frame, this.tileset, pose, objectsAt, pending, work, format);
    } finally {
      this.capturing = false;
      this.fitFrame();
      this.state.notify();
    }
  }

  /** The names of the owners of the city data on the screen. */
  credits(): string {
    const text = this.viewer.creditDisplay.container.textContent ?? "";
    return text.replace(/\s+/g, " ").replace("Data attribution", "").replaceAll("•", " • ").trim();
  }

  private pointCamera(view: CameraKey): void {
    const { camera } = this.viewer;
    camera.setView({
      destination: Cartesian3.fromDegrees(view.lon, view.lat, view.heightM),
      orientation: { heading: toRadians(view.heading), pitch: toRadians(view.pitch), roll: 0 },
    });
    // For Cesium, this is the angle of the long side: horizontal in a wide frame, and vertical in a high frame.
    (camera.frustum as PerspectiveFrustum).fov = longSideFov(view.lensMm);
  }

  /** The point of the city below a position on the page. */
  pick(clientX: number, clientY: number): GeoPoint | null {
    const found = this.viewer.scene.pickPosition(this.onCanvas(clientX, clientY));
    return found ? toGeoPoint(found) : null;
  }

  /** The object below a position on the page. A building hides the objects behind it. */
  objectAt(clientX: number, clientY: number): ObjectHit | null {
    const { shot, t, view } = this.state;
    const ray = this.rayAt(clientX, clientY);
    if (this.capturing || !shot || !ray) return null;
    // Cesium draws the scene to find an object, so most positions stop here.
    const near = this.objectsOf(shot, t).some(({ placement, definition: { sizeM } }) => {
      const { length, width, height } = sizeM;
      const center = { ...placement, heightM: placement.heightM + height / 2 };
      return isNear(view, center, Math.hypot(length, width, height) / 2, ray);
    });
    if (!near) return null;
    const at = this.onCanvas(clientX, clientY);
    const { scene } = this.viewer;
    const hitOf = (found: { primitive?: unknown }): ObjectHit | null => {
      const [, objectId, role] = this.objects.keyOf(found.primitive)?.split("/") ?? [];
      return objectId && role ? { objectId, role: role as Role } : null;
    };
    // All that is visible in the rectangle, from its center to its edge. The public functions of Cesium give only
    // the center, or also the objects behind the city.
    const visible = (scene as unknown as RectanglePicker)._picking.pick(scene, at, PICK_PX, PICK_PX, 50);
    for (const found of visible) {
      const hit = hitOf(found);
      if (hit) return hit;
    }
    // A label can cover the object. At one pixel, the city still hides what is behind it.
    if (!visible.some((found) => found.id instanceof Entity)) return null;
    const first = scene.drillPick(at, 4, 1, 1).find((found) => !(found.id instanceof Entity));
    return first ? hitOf(first) : null;
  }

  rayAt(clientX: number, clientY: number): Vec3 | null {
    const ray = this.viewer.camera.getPickRay(this.onCanvas(clientX, clientY));
    return ray ? [ray.direction.x, ray.direction.y, ray.direction.z] : null;
  }

  onPage(point: GeoPoint): { x: number; y: number } | null {
    const { scene } = this.viewer;
    const found = SceneTransforms.worldToWindowCoordinates(scene, position(point));
    const box = scene.canvas.getBoundingClientRect();
    return found ? { x: found.x + box.left, y: found.y + box.top } : null;
  }

  cityAlong(from: GeoPoint, direction: Vec3): GeoPoint | null {
    const { scene, entities } = this.viewer;
    if (this.capturing || !this.tileset || !scene.sampleHeightSupported) return null;
    const ray = new Ray(position(from), new Cartesian3(...direction));
    // This function of Cesium has no type. It draws one pixel, as sampleHeight does.
    const { position: found } =
      this.objects.hidden(() => (scene as unknown as RayPicker).pickFromRay(ray, entities.values)) ?? {};
    return found ? toGeoPoint(found) : null;
  }

  private onCanvas(clientX: number, clientY: number): Cartesian2 {
    const box = this.viewer.scene.canvas.getBoundingClientRect();
    return new Cartesian2(clientX - box.left, clientY - box.top);
  }

  /** Height of the highest city surface at a position. It is undefined when the tiles are not on the screen. */
  surfaceHeight({ lat, lon }: Pick<GeoPoint, "lat" | "lon">): number | undefined {
    if (this.capturing || !this.tileset || !this.viewer.scene.sampleHeightSupported) return undefined;
    const key = `${lat},${lon},${this.state.detail},${this.tiles.ready}`;
    if (this.surface?.key !== key) {
      // Cesium ignores only the objects in this list. It does not look into a collection.
      const ignored = [...this.objects.primitives(), ...this.viewer.entities.values];
      const height = this.viewer.scene.sampleHeight(Cartographic.fromDegrees(lon, lat), ignored);
      this.surface = { key, height };
    }
    return this.surface.height;
  }

  /** Loads the city at each position in full detail and gives its highest surface. The camera does not move. */
  async surfaceHeights(points: Pick<GeoPoint, "lat" | "lon">[]): Promise<(number | null)[]> {
    const { scene } = this.viewer;
    if (!this.tileset) throw new Error(this.tiles.error || "The city is not loaded");
    const ignored = [...this.objects.primitives(), ...this.viewer.entities.values];
    const positions = points.map(({ lat, lon }) => Cartographic.fromDegrees(lon, lat));
    // Cesium finishes this work only while it draws.
    const draw = setInterval(() => scene.requestRender(), 30);
    try {
      const found = await scene.sampleHeightMostDetailed(positions, ignored);
      return found.map((point) => point?.height ?? null);
    } finally {
      clearInterval(draw);
    }
  }

  private objectsOf(shot: Shot, t: number): VisibleObject[] {
    const definitions = allDefinitions(this.state.project);
    return shot.objects.flatMap((object) => {
      const { definition } = definitionFor(object, definitions);
      const item = (role: string, placement: VisibleObject["placement"], ghost: boolean): VisibleObject => ({
        key: `${shot.id}/${object.id}/${role}`,
        definition,
        placement,
        ghost,
      });
      const place = placementAt(object, t, shot.clipSeconds, definition.terminalMps);
      const now = item("now", place, false);
      return object.end ? [now, item("a", object.start, true), item("b", object.end, true)] : [now];
    });
  }

  private drawPaths(): void {
    const { project, shot, showAllPaths } = this.state;
    const { entities } = this.viewer;
    entities.removeAll();
    const path = (points: GeoPoint[], css: string, dashed: boolean): void => {
      const material = Color.fromCssColorString(css);
      entities.add({
        polyline: {
          positions: points.map(position),
          width: 2.5,
          material: dashed ? new PolylineDashMaterialProperty({ color: material, dashLength: 14 }) : material,
        },
      });
    };
    // The label is below its point, so a street would hide it.
    const disableDepthTestDistance = Number.POSITIVE_INFINITY;
    const label = (at: GeoPoint, text: string, css: string, offset = -14): void => {
      entities.add({
        position: position(at),
        point: { pixelSize: 7, color: Color.fromCssColorString(css), disableDepthTestDistance },
        label: {
          text,
          font: "11px ui-monospace, Menlo, monospace",
          fillColor: Color.fromCssColorString(css),
          pixelOffset: new Cartesian2(0, offset),
          showBackground: true,
          backgroundColor: Color.BLACK.withAlpha(0.55),
          disableDepthTestDistance,
        },
      });
    };
    for (const item of showAllPaths ? project.shots : shot ? [shot] : []) {
      const current = item.id === shot?.id;
      if (item.cameraEnd) {
        path([item.cameraStart, item.cameraEnd], current ? "#22d3ee" : "#7dd3fc", true);
        label(item.cameraStart, current ? "CAM A" : item.id, "#22d3ee");
        if (current) label(item.cameraEnd, "CAM B", "#f472b6");
      } else if (!current) label(item.cameraStart, item.id, "#cbd5e1");
      for (const object of item.objects) {
        if (!object.end) continue;
        path(pathLine(object), "#a3e635", false);
        if (current) {
          // An object stands above its point, so its label is below.
          label(object.start, `${object.label} A`, "#a3e635", 16);
          label(object.end, `${object.label} B`, "#fde047", 16);
          const selected = object.id === this.state.objectId ? this.state.point : undefined;
          object.via?.forEach((at, i) => {
            label(at, `${i + 1}`, i === selected ? "#ffffff" : "#a3e635", 16);
          });
        }
      }
    }
  }
}

const position = (point: GeoPoint): Cartesian3 => Cartesian3.fromDegrees(point.lon, point.lat, point.heightM);

function toGeoPoint(position: Cartesian3): GeoPoint | null {
  const point = Cartographic.fromCartesian(position);
  if (!point) return null;
  return {
    lat: CesiumMath.toDegrees(point.latitude),
    lon: CesiumMath.toDegrees(point.longitude),
    heightM: point.height,
  };
}

/** Asks the server for the reason, because Cesium gives only a status code. */
async function explain(url: string, error: unknown): Promise<string> {
  const status = (error as { statusCode?: number }).statusCode;
  if (status === 401) {
    try {
      const body = (await (await fetch(url)).json()) as { error?: string };
      if (typeof body.error === "string") return body.error;
    } catch {
      // The general message below is sufficient.
    }
  }
  return `The city did not load (${status ?? (error as Error).message ?? "unknown error"}). Reload the page.`;
}
