import { randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Area, describeArea, Plane } from "./area.ts";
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
import { Mesh, toGlb } from "./mesh.ts";
import { loadMap, type MapData, readMap, type Shape } from "./osm.ts";
import {
  cutPolygon,
  edges,
  innerPoint,
  inPolygon,
  orient,
  type Polygon,
  type Triangle,
  triangulate,
} from "./polygon.ts";
import { bridgeDecks, drawBridges, drawRoads, supportLimits } from "./roads.ts";
import type { Rgb } from "./tags.ts";
import { type Elevation, loadTerrain, terrainCredit } from "./terrain.ts";

export const CITY_DIR = "city";
const CACHE_DIR = ".city-cache";
const MARKER = "city.json";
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
  const { meshes, ...counts } = buildCity(readMap(map.elements, plane), plane, terrain.elevation);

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
    await writeFile(join(temporary, MARKER), `${JSON.stringify(marker, null, 2)}\n`);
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
  const known = names.every((name) =>
    /^(tile-(\d+-\d+|around)\.glb|tileset\.json|city\.json|\.DS_Store)$/.test(name),
  );
  if (!known || !names.includes(MARKER)) throw notOurs(folder);
  try {
    const marker = JSON.parse(await readFile(join(folder, MARKER), "utf8")) as { madeBy?: unknown } | null;
    if (marker?.madeBy === MADE_BY) return true;
  } catch {
    // The error below tells the person what to do.
  }
  throw notOurs(folder);
}

/** Outside its area, an open city has only a plate without a true height. Other tilesets have no such file. */
export async function checkInCity(
  dir: string | undefined,
  points: { lat: number; lon: number }[],
): Promise<void> {
  if (!dir) return;
  let marker: (Partial<CityReport> & { madeBy?: unknown }) | null;
  try {
    marker = JSON.parse(await readFile(join(dir, MARKER), "utf8"));
  } catch {
    return;
  }
  const area = marker?.area;
  if (marker?.madeBy !== MADE_BY || !area) return;
  for (const { lat, lon } of points)
    if (!(lat >= area.south && lat <= area.north && lon >= area.west && lon <= area.east))
      throw new Error(
        `${lat.toFixed(6)}, ${lon.toFixed(6)} is not in the area of the open city. Make the city again for a larger area.`,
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

async function writeTiles(
  dir: string,
  meshes: Map<string, Mesh>,
  plane: Plane,
  credits: string,
): Promise<number> {
  const children: object[] = [];
  let bytes = 0;
  for (const [key, mesh] of [...meshes].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!mesh.indices.length) continue;
    const glb = toGlb(mesh, plane, credits);
    const uri = `tile-${key}.glb`;
    await writeFile(join(dir, uri), glb.bytes);
    bytes += glb.bytes.length;
    children.push({
      transform: glb.transform,
      boundingVolume: { box: glb.box },
      geometricError: 0,
      content: { uri },
    });
  }
  const { south, west, north, east } = plane.area;
  const radians = [west, south, east, north].map((degrees) => (degrees * Math.PI) / 180);
  const tileset = {
    asset: { version: "1.1" },
    geometricError: ROOT_ERROR_M,
    root: {
      boundingVolume: { region: [...radians, -500, 9500] },
      geometricError: ROOT_ERROR_M,
      refine: "ADD",
      children,
    },
  };
  await writeFile(join(dir, "tileset.json"), JSON.stringify(tileset));
  return bytes;
}
