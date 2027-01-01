import { randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { subtract, type Vec3 } from "../../src/core/geo.ts";
import type { Project, Shot } from "../../src/core/model.ts";
import { sampleCity } from "../sampleProject.ts";
import { type Area, describeArea, MAX_SIDE_M, type Place, Plane, positionsOf, viewOf } from "./area.ts";
import { type BuildingCount, drawBuildings } from "./buildings.ts";
import { seaOf } from "./coast.ts";
import type { Net } from "./download.ts";
import {
  CELL_M,
  Ground,
  type MeshAt,
  PARK_ABOVE_M,
  PIER_M,
  ROAD_ABOVE_M,
  TILE_M,
  type WaterBody,
} from "./ground.ts";
import { type Glb, Mesh, toGlb } from "./mesh.ts";
import { loadMap, type MapData, readMap, type Shape } from "./osm.ts";
import {
  cutPolygon,
  edges,
  innerPoint,
  inPolygon,
  orient,
  type Point,
  type Polygon,
  type Triangle,
  triangulate,
} from "./polygon.ts";
import { bridgeDecks, drawBridges, drawRoads, supportLimits } from "./roads.ts";
import type { Rgb } from "./tags.ts";
import { type Elevation, loadTerrain, terrainCredit } from "./terrain.ts";

export const CITY_DIR = "city";
const CACHE_DIR = ".city-cache";
export const CITY_MARKER = "city.json";
const MADE_BY = "geoprevis city";
export const MAP_CREDIT = "© OpenStreetMap contributors";

const PARK: Rgb = [0.5, 0.58, 0.42];
const PIER: Rgb = [0.57, 0.56, 0.53];
/** The camera is never this far away, so each tile loads at each detail setting. */
const ROOT_ERROR_M = 1e6;

export interface CityReport {
  folder: string;
  area: Area;
  areaText: string;
  credits: string;
  buildings: BuildingCount;
  skippedOthers: number;
  bridges: number;
  tiles: number;
  megabytes: number;
  requests: { map: number; terrain: number };
  seconds: { download: number; build: number };
  warnings: string[];
}

/** Makes the tileset in `<project>/city`. The old city stays until the new city is complete. */
export async function makeCity(
  projectDir: string,
  area: Area,
  net: Net,
  mapUrl: string,
): Promise<CityReport> {
  const folder = join(projectDir, CITY_DIR);
  const replace = await isOldCity(folder);
  const cacheDir = join(projectDir, CACHE_DIR);
  const start = performance.now();
  const map = await loadMap(net, area, cacheDir, mapUrl);
  const terrain = await loadTerrain(net, area, cacheDir);
  const downloaded = performance.now();
  net.log("Makes the city");
  const credits = `${MAP_CREDIT}; ${terrainCredit(area)}`;
  const plane = new Plane(area);
  const data = readMap(map.elements, plane);
  const { meshes, ...counts } = buildCity(data, plane, terrain.elevation);
  const isNear = (points: Point[]): boolean =>
    [0, 1].every((axis) => {
      const values = points.map((point) => point[axis] as number);
      return Math.max(...values) > 0 && Math.min(...values) < (axis ? plane.height : plane.width);
    });
  if (
    !data.buildings.some(({ polygons }) => polygons.some(({ outer }) => isNear(outer))) &&
    !data.roads.some(({ points }) => points.slice(1).some((point, i) => isNear([points[i] as Point, point])))
  )
    counts.warnings.push(
      "The map has no buildings and no roads in this area. Make sure that the position is correct. If it is, the map server can have no data for it: set a different overpassUrl, and run the command again.",
    );

  const temporary = join(projectDir, `.${CITY_DIR}-${randomUUID()}.tmp`);
  try {
    await mkdir(temporary);
    const bytes = await writeTiles(temporary, meshes, plane, credits);
    const report: CityReport = {
      folder,
      area,
      areaText: describeArea(area),
      credits: credits.replace("; ", " • "),
      ...counts,
      tiles: meshes.size,
      megabytes: Number((bytes / 1e6).toFixed(1)),
      requests: { map: map.requests, terrain: terrain.requests },
      seconds: {
        download: Number(((downloaded - start) / 1000).toFixed(1)),
        build: Number(((performance.now() - downloaded) / 1000).toFixed(1)),
      },
    };
    const { folder: _, ...facts } = report;
    const marker = { madeBy: MADE_BY, madeAt: new Date().toISOString(), ...facts };
    await writeFile(join(temporary, CITY_MARKER), `${JSON.stringify(marker, null, 2)}\n`);
    await putInPlace(temporary, folder, replace);
    return report;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

/** True for a city of this command. A different folder with this name is an error, because its files would be lost. */
async function isOldCity(folder: string): Promise<boolean> {
  try {
    if (!(await lstat(folder)).isDirectory()) throw notOurs(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
  const names = await readdir(folder);
  if (sampleCity(dirname(folder)))
    throw new Error(
      `${folder} is the fictional city of the sample. I did not change it. Use a different project, or remove this folder and run the command again.`,
    );
  if (!names.length) return true;
  const known = names.every((name) =>
    /^(tile-(\d+-\d+|around)\.glb|tileset\.json|city\.json|\.DS_Store)$/.test(name),
  );
  if (!known || !names.includes(CITY_MARKER)) throw notOurs(folder);
  try {
    const marker = JSON.parse(await readFile(join(folder, CITY_MARKER), "utf8")) as {
      madeBy?: unknown;
    } | null;
    if (marker?.madeBy === MADE_BY) return true;
  } catch {
    // The error below tells the person what to do.
  }
  throw notOurs(folder);
}

/** The area of an open city. Other tilesets have no such file. */
async function areaOf(dir: string): Promise<Area | undefined> {
  let marker: (Partial<CityReport> & { madeBy?: unknown }) | null;
  try {
    marker = JSON.parse(await readFile(join(dir, CITY_MARKER), "utf8"));
  } catch {
    return undefined;
  }
  return marker?.madeBy === MADE_BY ? marker.area : undefined;
}

const isIn = (area: Area, { lat, lon }: Place): boolean =>
  lat >= area.south && lat <= area.north && lon >= area.west && lon <= area.east;

const cityCommand = (dir: string): string => `npm run geoprevis -- city "${dirname(dir)}"`;

/** Outside its area, an open city has only a plate without a true height. */
export async function checkInCity(dir: string | undefined, points: Place[]): Promise<void> {
  const area = dir && (await areaOf(dir));
  if (!area) return;
  for (const point of points)
    if (!isIn(area, point)) {
      const at = `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;
      throw new Error(
        `${at} is not in the area of the open city. Make a city for this place: ${cityCommand(dir)} --at ${at} --radius 1500\nThat area replaces the area of the other shots. The largest radius is ${MAX_SIDE_M / 2} m.`,
      );
    }
}

/** A problem for each shot with a camera or an object outside the area of the open city. */
export async function shotsOutsideCity(dir: string, project: Project, shots: Shot[]): Promise<string[]> {
  const area = await areaOf(dir);
  if (!area) return [];
  return shots
    .filter((shot) => !positionsOf(project, shot).every((point) => isIn(area, point)))
    .map(
      ({ id }) =>
        `${id}: a camera or an object is not in the area of the open city, so its picture is not complete. Make the city again: ${cityCommand(dir)}`,
    );
}

/** Approximately 1 m, because the area of a city comes from rounded calculations. */
const EDGE_DEGREES = 1e-5;

/** A warning for each shot that sees farther than the area. A different format, lens or direction can cause this. */
export async function viewsOutsideCity(dir: string, project: Project, shots: Shot[]): Promise<string[]> {
  const area = await areaOf(dir);
  if (!area) return [];
  const wider = {
    south: area.south - EDGE_DEGREES,
    west: area.west - EDGE_DEGREES,
    north: area.north + EDGE_DEGREES,
    east: area.east + EDGE_DEGREES,
  };
  return shots
    .filter((shot) => !viewOf(project, shot).every((point) => isIn(wider, point)))
    .map(
      ({ id }) =>
        `${id}: the camera sees past the edge of the open city, so buildings can be missing there. To get the area of all shots, run: ${cityCommand(dir)}`,
    );
}

const notOurs = (folder: string): Error =>
  new Error(
    `${folder} contains files that the command city did not make. I did not change it. Move it to a different place.`,
  );

async function putInPlace(temporary: string, folder: string, replace: boolean): Promise<void> {
  if (!replace) {
    await rename(temporary, folder);
    return;
  }
  const old = `${temporary}.old`;
  await rename(folder, old);
  try {
    await rename(temporary, folder);
  } catch (error) {
    await rename(old, folder);
    throw error;
  }
  await rm(old, { recursive: true, force: true });
}

type Counts = Pick<CityReport, "buildings" | "skippedOthers" | "bridges" | "warnings">;

export function buildCity(
  map: MapData,
  plane: Plane,
  elevation: Elevation,
): Counts & { meshes: Map<string, Mesh> } {
  const warnings: string[] = [];
  const width = Math.ceil(plane.width / CELL_M) * CELL_M;
  const height = Math.ceil(plane.height / CELL_M) * CELL_M;
  const heightAt = (x: number, y: number): number => {
    const { lat, lon } = plane.toMap(x, y);
    return elevation(lat, lon);
  };
  const meshes = new Map<string, Mesh>();
  const meshAt: MeshAt = (x, y) => {
    const part = (value: number, size: number): number =>
      Math.floor(Math.min(size - 1, Math.max(0, value)) / TILE_M);
    const key = `${part(x, width)}-${part(y, height)}`;
    const mesh = meshes.get(key) ?? new Mesh();
    meshes.set(key, mesh);
    return mesh;
  };
  const cut = (shapes: Shape[]): Polygon[] =>
    shapes.flatMap(({ polygons }) => polygons.flatMap((polygon) => cutPolygon(polygon, width, height) ?? []));

  let failed = 0;
  /** The triangles of the complete polygons, because a cut through a hole can make a polygon that is not correct. */
  const surface = (shapes: Shape[]): Triangle[] =>
    shapes.flatMap(({ polygons }) =>
      polygons.flatMap((polygon) => {
        const part = cutPolygon(polygon, width, height);
        const triangles = part && (triangulate(polygon) ?? triangulate(part));
        if (part && !triangles) failed += 1;
        return triangles ?? [];
      }),
    );

  const sea = seaOf(map.coast, width, height);
  if (!sea) warnings.push("The coastline of the map has a gap, so the city has no sea");
  const water: WaterBody[] = [
    { polygons: sea ?? [], triangles: surface([{ id: 0, tags: {}, polygons: sea ?? [] }]), levelM: 0 },
  ];
  for (const shape of map.water) {
    const polygons = cut([shape]);
    if (polygons.length)
      water.push({
        polygons,
        triangles: surface([shape]),
        levelM: levelOf(shape, polygons, sea ?? [], heightAt),
      });
  }
  const ground = new Ground(width, height, water, heightAt);
  ground.draw(meshAt);
  const around = new Mesh();
  ground.drawSurroundings(around);
  ground.cover(surface(map.parks), PARK_ABOVE_M, PARK, meshAt);
  drawRoads(map.roads, ground, ROAD_ABOVE_M, meshAt);
  for (const polygon of cut(map.piers)) if (!drawPier(polygon, ground, meshAt)) failed += 1;
  const inArea = map.bridges.flatMap((shape) => {
    const polygons = cut([shape]);
    return polygons.length ? [{ ...shape, polygons }] : [];
  });
  const decks = bridgeDecks(map.roads, map.bridges, ground);
  const bridges = drawBridges(decks, inArea, ground, meshAt);
  failed += bridges.failed;
  if (failed)
    warnings.push(
      `Water, parks, piers or bridges that are not correct on the map and are not in the city: ${failed}`,
    );
  const buildings = drawBuildings(
    map.buildings,
    map.parts,
    ground,
    meshAt,
    supportLimits(map.buildings, decks),
  );
  buildings.skipped += map.skipped.buildings;
  meshes.set("around", around);
  const skippedOthers = map.skipped.others + failed;
  return { meshes, buildings, bridges: bridges.drawn, skippedOthers, warnings };
}

/** The sea and a river with a tide are at 0 m. Other water is almost as low as the lowest part of its shore. */
function levelOf(
  { tags }: Shape,
  polygons: Polygon[],
  sea: Polygon[],
  heightAt: (x: number, y: number) => number,
): number {
  const shore = polygons.flatMap(({ outer }) => outer);
  if (tags.tidal === "yes" || shore.some((point) => sea.some((part) => inPolygon(point, part)))) return 0;
  const heights = shore.map(([x, y]) => heightAt(x, y)).sort((a, b) => a - b);
  return (heights[Math.floor(heights.length / 5)] ?? 0) - 0.3;
}

/** A pier on the land is a part of the ground. It gives false for a polygon that is not correct. */
function drawPier(pier: Polygon, ground: Ground, meshAt: MeshAt): boolean {
  const polygon = orient(pier);
  const triangles = triangulate(polygon);
  if (!triangles) return false;
  const [x, y] = innerPoint(triangles);
  if (!ground.isWet(x, y)) return true;
  const mesh = meshAt(x, y);
  const low = ground.lowestAt(x, y);
  const top = low + PIER_M;
  for (const triangle of triangles)
    mesh.face(
      triangle.map(([px, py]) => [px, py, top] as const),
      PIER,
    );
  for (const [a, b] of [polygon.outer, ...polygon.holes].flatMap(edges))
    mesh.face(
      [
        [...a, low - 0.5],
        [...b, low - 0.5],
        [...b, top],
        [...a, top],
      ],
      PIER,
    );
  return true;
}

/** The sphere around the box of a tile, from the center of the earth. */
function sphereOf({ transform, box }: Glb): { center: Vec3; radius: number } {
  const at = (i: number): number => transform[i] as number;
  const [x = 0, y = 0, z = 0] = box;
  const center = [0, 1, 2].map((k) => at(k) * x + at(4 + k) * y + at(8 + k) * z + at(12 + k));
  return { center: center as unknown as Vec3, radius: Math.hypot(...box.slice(3)) };
}

async function writeTiles(
  dir: string,
  meshes: Map<string, Mesh>,
  plane: Plane,
  credits: string,
): Promise<number> {
  const children: object[] = [];
  const boxes: { center: Vec3; radius: number }[] = [];
  let bytes = 0;
  for (const [key, mesh] of [...meshes].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!mesh.indices.length) continue;
    const glb = toGlb(mesh, plane, credits);
    const uri = `tile-${key}.glb`;
    await writeFile(join(dir, uri), glb.bytes);
    bytes += glb.bytes.length;
    boxes.push(sphereOf(glb));
    children.push({
      transform: glb.transform,
      boundingVolume: { box: glb.box },
      geometricError: 0,
      content: { uri },
    });
  }
  // The program loads nothing when the camera does not see the root. So the root contains each tile, also the plate.
  const center = boxes.reduce((a, b) => (b.radius > a.radius ? b : a)).center;
  const radius = Math.max(...boxes.map((box) => Math.hypot(...subtract(box.center, center)) + box.radius));
  const tileset = {
    asset: { version: "1.1" },
    geometricError: ROOT_ERROR_M,
    root: {
      boundingVolume: { sphere: [...center, radius] },
      geometricError: ROOT_ERROR_M,
      refine: "ADD",
      children,
    },
  };
  await writeFile(join(dir, "tileset.json"), JSON.stringify(tileset));
  return bytes;
}
