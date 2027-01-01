import { toRadians } from "../../src/core/angles.ts";
import { cameraAt, horizontalFov } from "../../src/core/camera.ts";
import { allDefinitions, definitionFor } from "../../src/core/catalog.ts";
import { FRAMES, type FrameFormat, frameOf } from "../../src/core/frame.ts";
import { aboveSeaLevelM, moveBy } from "../../src/core/geo.ts";
import type { CameraKey, PlacedObject, Project, Shot } from "../../src/core/model.ts";
import { placementAt } from "../../src/core/motion.ts";

/** A rectangle on the map in degrees. */
export interface Area {
  south: number;
  west: number;
  north: number;
  east: number;
}

export const MAX_SIDE_M = 6000;
const MIN_RADIUS_M = 50;
/** A camera sees farther than this, but a building behind this distance is a small part of the picture. */
export const VIEW_M = 2500;
/** The city around each camera and each object. */
const MARGIN_M = 300;
/** A camera can turn between A and B. */
const CAMERA_MOMENTS = [0, 0.25, 0.5, 0.75, 1];
/** An object can move on a curve with many points. */
const OBJECT_MOMENTS = Array.from({ length: 25 }, (_, i) => i / 24);

export type Place = { lat: number; lon: number };
type Point = Place;

export function areaAround(at: string, radius: string | undefined): Area {
  const [lat, lon, ...rest] = at.split(",").map((part) => (part.trim() ? Number(part) : Number.NaN));
  if (lat === undefined || lon === undefined || rest.length || !isPlace(lat, lon))
    throw new Error("--at must be lat,lon. Example: 40.7061,-73.9969");
  const meters = radius?.trim() ? Number(radius) : Number.NaN;
  if (!(meters >= MIN_RADIUS_M && meters <= MAX_SIDE_M / 2))
    throw new Error(
      `--radius is necessary with --at. It must be from ${MIN_RADIUS_M} to ${MAX_SIDE_M / 2} m`,
    );
  return around([{ lat, lon }], meters);
}

/** The area that the cameras see and where the objects are. */
export function areaOfShots(project: Project): Area {
  const points = project.shots.flatMap((shot) => [
    ...viewOf(project, shot),
    ...objectPlaces(project, shot).flatMap((place) => corners(place, MARGIN_M)),
  ]);
  if (!points.length)
    throw new Error("The project has no shots. Make a shot, or use --at <lat,lon> --radius <m>");
  const area = around(points, 0);
  const { width, height } = sizeOf(area);
  if (Math.max(width, height) > MAX_SIDE_M)
    throw new Error(
      `The shots need an area of ${kilometers(width)} × ${kilometers(height)} km. The limit is ${MAX_SIDE_M / 1000} × ${MAX_SIDE_M / 1000} km. Use --at <lat,lon> --radius <m> for one place.`,
    );
  for (const { lat, lon } of points)
    if (!isPlace(lat, lon)) throw new Error("A shot is too near to a pole or to the 180° meridian");
  return area;
}

/** The positions of the cameras and the objects of a shot. */
export const positionsOf = (project: Project, shot: Shot): Place[] => [
  ...CAMERA_MOMENTS.map((t) => cameraAt(shot, t)),
  ...objectPlaces(project, shot),
];

/** The places at the edge of what the cameras of a shot see. */
export const viewOf = (project: Project, shot: Shot): Place[] =>
  CAMERA_MOMENTS.flatMap((t) => viewPoints(cameraAt(shot, t), frameOf(project)));

function objectPlaces(project: Project, shot: Shot): Place[] {
  const definitions = allDefinitions(project);
  const places = (object: PlacedObject): Place[] => {
    const { terminalMps } = definitionFor(object, definitions).definition;
    return OBJECT_MOMENTS.map((t) => placementAt(object, t, shot.clipSeconds, terminalMps));
  };
  return shot.objects.flatMap((object) => [...places(object), ...(object.via ?? [])]);
}

/** The terrain tiles end near the poles. */
const isPlace = (lat: number, lon: number): boolean => Math.abs(lat) <= 80 && Math.abs(lon) <= 179.9;

/** The corners of the frame on the ground, or at the distance `VIEW_M` if that is nearer. */
function viewPoints(camera: CameraKey, frame: FrameFormat): Point[] {
  const side = Math.tan(horizontalFov(camera.lensMm, frame) / 2);
  const top = side / FRAMES[frame].aspect;
  const pitch = toRadians(camera.pitch);
  const height = Math.max(10, aboveSeaLevelM(camera));
  const points = corners(camera, MARGIN_M);
  for (const up of [-top, top])
    for (const right of [-side, -side / 2, 0, side / 2, side]) {
      const forward = Math.cos(pitch) - up * Math.sin(pitch);
      const down = -Math.sin(pitch) - up * Math.cos(pitch);
      const reach = down > 0 ? Math.min(VIEW_M, (height * Math.hypot(forward, right)) / down) : VIEW_M;
      const direction = toRadians(camera.heading) + Math.atan2(right, forward);
      points.push(moveBy(camera, Math.cos(direction) * reach, Math.sin(direction) * reach));
    }
  return points;
}

const corners = (point: Point, meters: number): Point[] => {
  const ground = { lat: point.lat, lon: point.lon, heightM: 0 };
  return [moveBy(ground, meters, meters), moveBy(ground, -meters, -meters)];
};

function around(points: Point[], meters: number): Area {
  const all = points.flatMap((point) => corners(point, meters));
  return {
    south: Math.min(...all.map((p) => p.lat)),
    west: Math.min(...all.map((p) => p.lon)),
    north: Math.max(...all.map((p) => p.lat)),
    east: Math.max(...all.map((p) => p.lon)),
  };
}

/** Changes degrees into meters from the south-west corner, and back. */
export class Plane {
  readonly area: Area;
  readonly width: number;
  readonly height: number;
  private readonly perLat: number;
  private readonly perLon: number;

  constructor(area: Area) {
    this.area = area;
    const center = { lat: (area.south + area.north) / 2, lon: (area.west + area.east) / 2, heightM: 0 };
    const moved = moveBy(center, 1, 1);
    this.perLat = 1 / (moved.lat - center.lat);
    this.perLon = 1 / (moved.lon - center.lon);
    this.width = (area.east - area.west) * this.perLon;
    this.height = (area.north - area.south) * this.perLat;
  }

  toPlane({ lat, lon }: Point): [x: number, y: number] {
    return [(lon - this.area.west) * this.perLon, (lat - this.area.south) * this.perLat];
  }

  toMap(x: number, y: number): Point {
    return { lat: this.area.south + y / this.perLat, lon: this.area.west + x / this.perLon };
  }
}

export function sizeOf(area: Area): { width: number; height: number } {
  const { width, height } = new Plane(area);
  return { width, height };
}

const kilometers = (meters: number): string => (meters / 1000).toFixed(1);

export function describeArea(area: Area): string {
  const { width, height } = sizeOf(area);
  const corner = (lat: number, lon: number): string => `${lat.toFixed(5)},${lon.toFixed(5)}`;
  return `${kilometers(width)} × ${kilometers(height)} km, from ${corner(area.south, area.west)} to ${corner(area.north, area.east)}`;
}
