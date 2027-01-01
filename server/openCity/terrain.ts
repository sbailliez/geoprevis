import type { Area } from "./area.ts";
import { cached, download, type Net } from "./download.ts";
import { type Picture, readPng } from "./png.ts";

const TERRAIN_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
/** A pixel is 7 m wide in New York. */
const ZOOM = 14;
const SIZE = 256;
const MAX_TILE_BYTES = 1_000_000;
const PARALLEL = 6;
/** The data of lower Manhattan has some complete buildings. This width removes a building of 65 m. */
const BUILDING_M = 65;
/** The data also has lines with a height of -1,093 m, where 2 sources meet. */
const GAP_M = 35;
/** A smaller difference is a real form of the ground. */
const STEP_M = 5;
/** A wall is steeper than this, and a hill is not. It is the height divided by the length. */
const STEEP = 0.5;
/** A wall in the data is not vertical: its height changes across some pixels. */
const WALL_PIXELS = 3;
/** A wall is this much higher than a slope of `STEEP`. */
const WALL_M = 1;

/** Gives the height of the ground above sea level. */
export type Elevation = (lat: number, lon: number) => number;

const toX = (lon: number): number => ((lon + 180) / 360) * 2 ** ZOOM * SIZE;
const toY = (lat: number): number =>
  ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM * SIZE;

export async function loadTerrain(
  net: Net,
  area: Area,
  cacheDir: string,
): Promise<{ elevation: Elevation; requests: number }> {
  const pad = 12;
  const first = {
    x: Math.floor((toX(area.west) - pad) / SIZE),
    y: Math.floor((toY(area.north) - pad) / SIZE),
  };
  const last = {
    x: Math.floor((toX(area.east) + pad) / SIZE),
    y: Math.floor((toY(area.south) + pad) / SIZE),
  };
  const width = (last.x - first.x + 1) * SIZE;
  const height = (last.y - first.y + 1) * SIZE;
  const heights = new Float32Array(width * height);
  const tiles: [number, number][] = [];
  for (let x = first.x; x <= last.x; x++) for (let y = first.y; y <= last.y; y++) tiles.push([x, y]);
  net.log(`Terrain: ${tiles.length} tiles`);
  let requests = 0;
  const work = tiles.values();
  const worker = async (): Promise<void> => {
    for (const [x, y] of work) {
      const name = `${ZOOM}-${x}-${y}.png`;
      const { value, downloaded } = await cached(
        cacheDir,
        `terrain-${name}`,
        (bytes) => readPng(bytes, SIZE),
        () => download(net, `${TERRAIN_URL}/${ZOOM}/${x}/${y}.png`, MAX_TILE_BYTES),
      );
      if (downloaded) requests += 1;
      copyHeights(value, heights, width, (x - first.x) * SIZE, (y - first.y) * SIZE);
    }
  };
  try {
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  } catch (error) {
    // The other workers find no more work.
    tiles.length = 0;
    throw error;
  }

  const middle = (area.south + area.north) / 2;
  const pixelM = (40_075_017 * Math.cos((middle * Math.PI) / 180)) / 2 ** ZOOM / SIZE;
  const ground = removeErrors(heights, width, height, pixelM);
  const elevation: Elevation = (lat, lon) => {
    const x = Math.min(width - 1.001, Math.max(0, toX(lon) - first.x * SIZE - 0.5));
    const y = Math.min(height - 1.001, Math.max(0, toY(lat) - first.y * SIZE - 0.5));
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - column, y - row];
    const at = (c: number, r: number): number => ground[r * width + c] as number;
    return (
      (at(column, row) * (1 - u) + at(column + 1, row) * u) * (1 - v) +
      (at(column, row + 1) * (1 - u) + at(column + 1, row + 1) * u) * v
    );
  };
  return { elevation, requests };
}

function copyHeights(
  picture: Picture,
  heights: Float32Array,
  width: number,
  left: number,
  top: number,
): void {
  const { size, channels, pixels } = picture;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * channels;
      const [red, green, blue] = [pixels[at], pixels[at + 1], pixels[at + 2]] as [number, number, number];
      heights[(top + y) * width + left + x] = red * 256 + green + blue / 256 - 32768;
    }
}

/**
 * Removes the narrow holes and the buildings. A building is narrow and has lower ground on two sides, and it has
 * steep walls. A hill, a ridge or a valley can be narrow, but its slopes are not so steep. A cliff is steep, but it
 * has low ground on one side only. So these forms stay. A hole is the same as a building, but upside down.
 */
export function removeErrors(
  heights: Float32Array,
  width: number,
  height: number,
  pixelM: number,
): Float32Array {
  const radius = (meters: number): number => Math.max(1, Math.ceil(meters / pixelM / 2));
  const window = (source: Float32Array, r: number, pick: (a: number, b: number) => number): Float32Array =>
    slide(slide(source, width, height, r, 1, pick), width, height, r, width, pick);
  const removeBlocks = (source: Float32Array, meters: number): Float32Array => {
    const r = radius(meters);
    const flat = window(window(source, r, Math.min), r, Math.max);
    const blocks = blocksOf(source, flat, width, height, pixelM);
    return source.map((value, i) => (blocks[i] ? (flat[i] as number) : value));
  };
  const upsideDown = (source: Float32Array): Float32Array => source.map((value) => -value);
  return removeBlocks(upsideDown(removeBlocks(upsideDown(heights), GAP_M)), BUILDING_M);
}

/** Marks the pixels of each narrow form with steep walls. `flat` is the ground without narrow forms. */
function blocksOf(
  heights: Float32Array,
  flat: Float32Array,
  width: number,
  height: number,
  pixelM: number,
): Uint8Array {
  const at = (i: number): number => heights[i] as number;
  const isNarrow = (i: number): boolean => at(i) - (flat[i] as number) > STEP_M;
  const near: [dx: number, dy: number, rise: number][] = [];
  for (let dy = -WALL_PIXELS; dy <= WALL_PIXELS; dy++)
    for (let dx = -WALL_PIXELS; dx <= WALL_PIXELS; dx++)
      if (dx || dy) near.push([dx, dy, Math.hypot(dx, dy) * pixelM * STEEP + WALL_M]);
  const neighbors = (i: number, use: (k: number, rise: number) => boolean): boolean => {
    const [x, y] = [i % width, Math.floor(i / width)];
    return near.some(
      ([dx, dy, rise]) =>
        x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && use(i + dy * width + dx, rise),
    );
  };
  const marked = new Uint8Array(heights.length);
  const queue: [pixel: number, wall: number][] = [];
  const mark = (i: number, wall: number): void => {
    marked[i] = 1;
    queue.push([i, wall]);
  };
  for (let i = 0; i < heights.length; i++)
    if (isNarrow(i) && neighbors(i, (k, rise) => at(i) - at(k) > rise)) mark(i, i);
  // The center of a wide roof is far from the walls. It is as high as the edge of the roof, or higher.
  // On a ridge, the ground beside the building is also as high, so the search stops at the size of a building.
  const distance = (a: number, b: number): number =>
    Math.hypot((a % width) - (b % width), Math.floor(a / width) - Math.floor(b / width)) * pixelM;
  for (let n = 0; n < queue.length; n++) {
    const [i, wall] = queue[n] as (typeof queue)[number];
    neighbors(i, (k) => {
      if (!marked[k] && isNarrow(k) && at(k) >= at(i) - WALL_M && distance(k, wall) <= BUILDING_M)
        mark(k, wall);
      return false;
    });
  }
  return marked;
}

/** The lowest or the highest value near each pixel, in one direction: `step` is 1 for a row. */
function slide(
  source: Float32Array,
  width: number,
  height: number,
  radius: number,
  step: number,
  pick: (a: number, b: number) => number,
): Float32Array {
  const result = new Float32Array(source.length);
  for (let i = 0; i < source.length; i++) {
    const position = step === 1 ? i % width : Math.floor(i / width);
    const end = (step === 1 ? width : height) - 1;
    let value = source[i] as number;
    for (let k = Math.max(-radius, -position); k <= Math.min(radius, end - position); k++)
      value = pick(value, source[i + k * step] as number);
    result[i] = value;
  }
  return result;
}

/** The suppliers that want their name on a picture. An area can be in two boxes, and then it gets both names. */
const SUPPLIERS: [south: number, west: number, north: number, east: number, name: string][] = [
  [60, -180, 90, 180, "ArcticDEM: DigitalGlobe, Inc., NSF awards 1043681, 1559691 and 1542736"],
  [-44, 112, -10, 154, "© Commonwealth of Australia (Geoscience Australia) 2017"],
  [46.3, 9.5, 49.1, 17.2, "© offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich"],
  [41.6, -141.1, 83.2, -52.6, "Contains information licensed under the Open Government Licence – Canada"],
  [
    34,
    -25,
    72,
    45,
    "Produced using Copernicus data and information funded by the European Union - EU-DEM layers",
  ],
  [14.5, -118.5, 32.8, -86.7, "INEGI, Continental relief, 2016"],
  [
    -47.5,
    166,
    -34,
    179,
    "Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government",
  ],
  [57.9, 4, 81, 32, "© Kartverket"],
  [49.8, -6.5, 55.9, 1.8, "© Environment Agency copyright and/or database right 2015"],
];

export function terrainCredit(area: Area): string {
  const names = SUPPLIERS.filter(
    ([south, west, north, east]) =>
      area.north > south && area.south < north && area.east > west && area.west < east,
  ).map(([, , , , name]) => name);
  return `Terrain: ${["Mapzen", "U.S. Geological Survey", "NOAA", ...names].join(", ")}`;
}
