import { expect, it } from "vitest";
import { areaAround, areaOfShots, Plane, positionsOf, sizeOf } from "../../server/openCity/area.ts";
import { seaOf } from "../../server/openCity/coast.ts";
import { type Line, mapParts, readMap } from "../../server/openCity/osm.ts";
import { readPng } from "../../server/openCity/png.ts";
import { cleanRing, type Point, polygonArea, triangulate } from "../../server/openCity/polygon.ts";
import { DEFAULT_HEIGHT_M, readHeights, readMeters } from "../../server/openCity/tags.ts";
import { removeErrors, terrainCredit } from "../../server/openCity/terrain.ts";
import { emptyProject, type Shot } from "../../src/core/model.ts";
import { building, CENTER, line, place, png, square } from "../fixtures/openMap.ts";

const area = areaAround(`${CENTER.lat},${CENTER.lon}`, "300");
const plane = new Plane(area);

it.each([
  ["12", 12],
  ["12 m", 12],
  ["12.5m", 12.5],
  ["12,5", 12.5],
  ["3;4", 3],
  ["39 ft", 11.887],
  ["12'6\"", 3.81],
  ["-5", undefined],
  ["high", undefined],
  ["1e9", undefined],
  ["", undefined],
])("reads the height %s", (text, meters) => {
  const found = readMeters(text);
  if (meters === undefined) expect(found).toBeUndefined();
  else expect(found).toBeCloseTo(meters, 2);
});

it("finds the height of a building from the height, the levels or the default", () => {
  expect(readHeights({ building: "yes", height: "30", "building:levels": "3" })).toMatchObject({ top: 30 });
  expect(readHeights({ building: "yes", "building:levels": "10" })).toEqual({
    min: 0,
    top: 32,
    estimated: false,
  });
  expect(readHeights({ building: "yes" })).toEqual({ min: 0, top: DEFAULT_HEIGHT_M, estimated: true });
  expect(readHeights({ building: "garage" })?.top).toBeLessThan(DEFAULT_HEIGHT_M);
  expect(readHeights({ building: "yes", height: "50000" })?.top).toBe(DEFAULT_HEIGHT_M);
  expect(readHeights({ "building:part": "yes", height: "20", min_height: "20" })).toBeUndefined();
});

it("removes duplicate points and refuses a polygon that crosses itself", () => {
  const ring: Point[] = [
    [0, 0],
    [10, 0],
    [10, 0],
    [10, 10],
    [0, 10],
    [0, 0],
  ];
  expect(cleanRing(ring)).toHaveLength(4);
  expect(
    cleanRing([
      [0, 0],
      [5, 0],
      [10, 0],
    ]),
  ).toBeUndefined();
  const bow: Point[] = [
    [0, 0],
    [10, 10],
    [10, 0],
    [0, 12],
  ];
  expect(triangulate({ outer: bow, holes: [] })).toBeUndefined();
});

it("reads buildings, holes and roads, and counts the elements that are not correct", () => {
  const hole = square([0, 0], 10).map(place);
  const outer = square([0, 0], 40).map(place);
  const elements = [
    building(1, [100, 0], 20, { height: "10" }),
    // Two requests can give the same building.
    building(1, [100, 0], 20, { height: "10" }),
    {
      type: "relation",
      id: 2,
      tags: { type: "multipolygon", building: "yes" },
      members: [
        // The outer ring comes in two pieces, and the second piece goes in the opposite direction.
        { type: "way", role: "outer", geometry: outer.slice(0, 3) },
        { type: "way", role: "outer", geometry: outer.slice(2).reverse() },
        { type: "way", role: "inner", geometry: hole },
      ],
    },
    line(3, { building: "yes" }, square([0, 100], 20).slice(0, 4)),
    { type: "way", id: 4, tags: { building: "yes" }, geometry: [{ lat: 400, lon: 0 }] },
    { type: "way", id: 5, tags: { building: "yes", height: 7 } },
    null,
    line(6, { highway: "primary" }, [
      [0, 0],
      [50, 0],
    ]),
    line(7, { building: "yes", location: "underground" }, square([0, 0], 20)),
  ];
  const map = readMap(elements, plane);
  expect(map.buildings.map(({ id }) => id)).toEqual([1, 2]);
  expect(map.buildings[1]?.polygons[0]?.holes).toHaveLength(1);
  expect(polygonArea(map.buildings[1]?.polygons[0] as never)).toBeCloseTo(1500, 0);
  expect(map.roads).toHaveLength(1);
  expect(map.skipped).toEqual({ buildings: 3, others: 1 });
});

it("uses open water with a negative layer, but not water in a tunnel", () => {
  const water = (id: number, tags: Record<string, string>) =>
    line(id, { natural: "water", ...tags }, square([0, 0], 20));
  const elements = [
    water(1, { layer: "-1" }),
    water(2, { layer: "-1", tunnel: "culvert" }),
    water(3, { location: "underground" }),
    building(4, [0, 0], 20, { layer: "-1" }),
  ];
  const map = readMap(elements, plane);
  expect(map.water.map(({ id }) => id)).toEqual([1]);
  expect(map.buildings).toEqual([]);
});

it("puts the water on the right of the coastline", () => {
  const coast = (id: number, nodes: number[], points: Point[]): Line => ({ id, tags: {}, nodes, points });
  // The line goes to the north in the middle, so the land is in the west.
  const north = [
    coast(
      2,
      [2, 3],
      [
        [60, 50],
        [60, 120],
      ],
    ),
    coast(
      1,
      [1, 2],
      [
        [60, -20],
        [60, 50],
      ],
    ),
  ];
  const sea = seaOf(north, 100, 100);
  expect(sea).toHaveLength(1);
  expect(polygonArea(sea?.[0] as never)).toBeCloseTo(4000, 3);
  // A counterclockwise ring is an island in the sea.
  const island = square([50, 50], 20).map(([x, y]): Point => [x, y]);
  const around = seaOf([coast(3, [1, 2, 3, 4, 1], island)], 100, 100);
  expect(polygonArea(around?.[0] as never)).toBeCloseTo(9600, 3);
  expect(seaOf([], 100, 100)).toEqual([]);
  // A line that ends in the area does not tell where the water is.
  expect(seaOf([north[1] as Line], 100, 100)).toBeUndefined();
});

it("reads each filter of a PNG picture", () => {
  const rows = [
    [1, 10, 20, 30, 5, 5, 5, 0, 0, 1],
    [2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [4, 1, 0, 0, 0, 0, 0, 2, 0, 0],
  ];
  expect([...readPng(png(3, rows), 3).pixels]).toEqual([
    ...[10, 20, 30, 15, 25, 35, 15, 25, 36],
    ...[11, 21, 31, 16, 26, 36, 16, 26, 37],
    ...[12, 21, 31, 16, 26, 36, 18, 26, 37],
  ]);
  const half = [3, 10, 10, 10, 10, 10, 10, 10, 10, 10];
  expect([...readPng(png(3, [half, half, half]), 3).pixels].slice(0, 9)).toEqual([
    10, 10, 10, 15, 15, 15, 17, 17, 17,
  ]);
});

it("refuses a PNG picture that is not correct", () => {
  const rows = [
    [0, 1, 2, 3, 4, 5, 6],
    [0, 1, 2, 3, 4, 5, 6],
  ];
  expect(() => readPng(Buffer.from("<html>"), 2)).toThrow("not a PNG");
  expect(() => readPng(png(2, rows), 256)).toThrow("not 256");
  expect(() => readPng(png(2, rows, 3), 2)).toThrow("not permitted");
  expect(() => readPng(png(2, rows.slice(1)), 2)).toThrow("not complete");
  expect(() => readPng(png(2, [[9, 1, 2, 3, 4, 5, 6], rows[0] as number[]]), 2)).toThrow("unknown filter");
  // A small file that becomes very large.
  expect(() => readPng(png(2, [Array(1e6).fill(0)]), 2)).toThrow();
});

it("removes holes and buildings from the terrain, but keeps a cliff and a slope", () => {
  const size = 60;
  const at = (x: number, y: number): number => y * size + x;
  const heights = Float32Array.from({ length: size * size }, (_, i) => (i % size < 40 ? 5 : 30));
  heights[at(10, 10)] = -1093;
  for (let y = 30; y < 35; y++) for (let x = 15; x < 20; x++) heights[at(x, y)] = 40;
  const fixed = removeErrors(heights, size, size, 10);
  expect(fixed[at(10, 10)]).toBe(5);
  expect(fixed[at(17, 32)]).toBe(5);
  expect(fixed[at(39, 20)]).toBe(5);
  expect(fixed[at(40, 20)]).toBe(30);
  const slope = Float32Array.from({ length: size * size }, (_, i) => (i % size) * 3);
  expect(removeErrors(slope, size, size, 10)[at(30, 30)]).toBe(90);
});

it("keeps the top of a hill and of a ridge, and the bottom of a valley", () => {
  const [size, pixelM] = [80, 7.5];
  const terrain = (height: (dx: number, dy: number) => number): Float32Array =>
    Float32Array.from({ length: size * size }, (_, i) =>
      height(((i % size) - 40) * pixelM, (Math.floor(i / size) - 40) * pixelM),
    );
  const middle = 40 * size + 40;
  // The steepest part of each form is 40 %.
  const hill = terrain((x, y) => 40 * Math.exp(-(x * x + y * y) / 2 / 60 ** 2));
  const ridge = terrain((x) => Math.max(0, 90 - Math.abs(x) * 0.4));
  const valley = ridge.map((value) => 100 - value);
  for (const form of [hill, ridge, valley]) {
    const fixed = removeErrors(form, size, size, pixelM);
    expect(Math.max(...fixed.map((value, i) => Math.abs(value - (form[i] as number))))).toBeLessThan(1);
  }
  // A building on the hill still goes away. It is 45 m wide, and its walls are not vertical in the data.
  const built = terrain((x, y) => {
    const wall = Math.max(Math.abs(x), Math.abs(y));
    return (hill[middle] as number) * 0.5 + (wall < 20 ? 35 : wall < 28 ? 20 : 0);
  });
  expect(removeErrors(built, size, size, pixelM)[middle]).toBeCloseTo(20, 0);
});

it("changes a ridge, a hill and a valley only near a building", () => {
  const [size, pixelM] = [200, 7.5];
  const terrain = (height: (x: number, y: number) => number): Float32Array =>
    Float32Array.from({ length: size * size }, (_, i) =>
      height(((i % size) - 100) * pixelM, (Math.floor(i / size) - 100) * pixelM),
    );
  const ridge = (x: number) => 10 + Math.max(0, 90 - Math.abs(x) * 0.4);
  const forms = [
    ridge,
    (x: number) => 110 - ridge(x),
    (x: number, y: number) => 60 * Math.exp(-(x * x + y * y) / 2 / 80 ** 2),
  ];
  for (const form of forms)
    for (const high of [8, 12])
      for (const east of [0, 15, 30, 45, 60]) {
        const bare = terrain(form);
        const isHouse = (x: number, y: number) => Math.max(Math.abs(x - east), Math.abs(y)) < 11;
        const fixed = removeErrors(
          terrain((x, y) => form(x, y) + (isHouse(x, y) ? high : 0)),
          size,
          size,
          pixelM,
        );
        const far = fixed.filter((value, i) => {
          const [x, y] = [((i % size) - 100) * pixelM, (Math.floor(i / size) - 100) * pixelM];
          return Math.hypot(x - east, y) > 100 && Math.abs(value - (bare[i] as number)) > 1;
        });
        expect(far.length).toBe(0);
      }
});

it("gives the credit of the supplier of the area", () => {
  expect(terrainCredit(area)).toBe("Terrain: Mapzen, U.S. Geological Survey, NOAA");
  expect(terrainCredit(areaAround("-36.85,174.76", "500"))).toContain("Land Information New Zealand");
});

it("makes an area around a place, or from what the cameras see", () => {
  expect(sizeOf(area).width).toBeCloseTo(600, 0);
  expect(sizeOf(area).height).toBeCloseTo(600, 0);
  expect(() => areaAround("40.7", "300")).toThrow("lat,lon");
  expect(() => areaAround("40.7,-74", undefined)).toThrow("--radius is necessary");
  expect(() => areaAround("40.7,-74", "9000")).toThrow("3000");
  expect(() => areaAround("89,0", "300")).toThrow("lat,lon");

  const project = emptyProject("Film");
  expect(() => areaOfShots(project)).toThrow("no shots");
  const cameraStart = { lat: 40.7, lon: -74, heightM: 30, heading: 0, pitch: 0, lensMm: 35 };
  const shot: Shot = { id: "1A", name: "", notes: "", clipSeconds: 4, cameraStart, objects: [] };
  project.shots.push(shot);
  const seen = areaOfShots(project);
  // The camera looks north.
  expect(seen.north - 40.7).toBeGreaterThan(5 * (40.7 - seen.south));
  project.shots.push({ ...shot, id: "1B", cameraStart: { ...cameraStart, lat: 41 } });
  expect(() => areaOfShots(project)).toThrow("The limit is 6 × 6 km");
});

it("includes the curve of an object, and uses the frame format", () => {
  const project = emptyProject("Film");
  // The camera looks at the ground in front of it.
  const cameraStart = { lat: 40.7, lon: -74, heightM: 70, heading: 0, pitch: -35, lensMm: 24 };
  const shot: Shot = { id: "1A", name: "", notes: "", clipSeconds: 4, cameraStart, objects: [] };
  project.shots.push(shot);
  const wide = areaOfShots(project);
  project.frame = "9:16";
  const high = areaOfShots(project);
  expect(sizeOf(wide).height).toBeLessThan(1500);
  // The top of a high frame sees the horizon.
  expect(sizeOf(high).height).toBeGreaterThan(2500);
  delete project.frame;

  const point = (lat: number, lon: number) => ({ lat, lon, heightM: 0 });
  const start = { ...point(40.7, -74), yaw: 0 };
  const sizeM = { length: 5, width: 2, height: 1.5 };
  const car = { id: "car", label: "", definitionId: "sedan", sizeM, start, motion: "steady" as const };
  const via = [point(40.701, -73.985), point(40.703, -73.985)];
  shot.objects.push({ ...car, end: { ...point(40.704, -74), yaw: 0 }, via });
  const curved = areaOfShots(project);
  // The curve goes to the east of its two points, and the margin is 300 m.
  const metersEast = (curved.east + 73.985) * 84_400;
  expect(metersEast).toBeGreaterThan(330);
  expect(metersEast).toBeLessThan(900);
  expect(positionsOf(project, shot)).toContainEqual(via[0]);
});

it("uses the same parts of the map for an area that is near", () => {
  const near = mapParts(areaAround("40.7101,-73.9901", "400"));
  expect(near).toEqual(mapParts(areaAround("40.7100,-73.9899", "450")));
  expect(mapParts(areaAround("40.7061,-73.9969", "3000")).length).toBeLessThanOrEqual(12);
});
