import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, it } from "vitest";
import { areaAround, areaOfShots, Plane } from "../../server/openCity/area.ts";
import { drawBuildings } from "../../server/openCity/buildings.ts";
import {
  buildCity,
  checkInCity,
  makeCity,
  shotsOutsideCity,
  viewsOutsideCity,
} from "../../server/openCity/city.ts";
import { download, type Net } from "../../server/openCity/download.ts";
import { Ground } from "../../server/openCity/ground.ts";
import { Mesh } from "../../server/openCity/mesh.ts";
import { OVERPASS_URL, readMap } from "../../server/openCity/osm.ts";
import { bridgeDecks } from "../../server/openCity/roads.ts";
import { loadTerrain } from "../../server/openCity/terrain.ts";
import { addObject } from "../../src/core/addObject.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { dot, seaLevelM, toEarthCentered, type Vec3 } from "../../src/core/geo.ts";
import { emptyProject, type ObjectDefinition, type Shot } from "../../src/core/model.ts";
import {
  building,
  CENTER,
  fakeNet,
  GROUND_M,
  line,
  place,
  square,
  terrainTile,
} from "../fixtures/openMap.ts";

const area = areaAround(`${CENTER.lat},${CENTER.lon}`, "300");
const plane = new Plane(area);
const [centerX, centerY] = plane.toPlane(CENTER);
const TOWER = building(1, [0, 200], 40, { height: "100" });
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "geoprevis-city-"));
});

/** The heights of all points near a position, in meters above sea level. */
function heightsNear(
  elements: unknown[],
  [east, north]: [number, number],
  meters: number,
  elevation: (lat: number, lon: number) => number = () => GROUND_M,
) {
  const city = buildCity(readMap(elements, plane), plane, elevation);
  const heights: number[] = [];
  for (const [key, { positions }] of city.meshes) {
    if (key === "around") continue;
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, h] = positions.slice(i, i + 3) as [number, number, number];
      if (Math.hypot(x - centerX - east, y - centerY - north) < meters) heights.push(h);
    }
  }
  return { city, heights, top: Math.max(...heights), low: Math.min(...heights) };
}

it("writes a tileset with correct files, positions and credits", async () => {
  const { net, requests } = fakeNet([TOWER]);
  const report = await makeCity(dir, area, net, OVERPASS_URL);
  expect(report.buildings).toMatchObject({ drawn: 1, skipped: 0 });
  expect(report.credits).toBe("© OpenStreetMap contributors • Terrain: Mapzen, U.S. Geological Survey, NOAA");
  const tileset = JSON.parse(await readFile(join(dir, "city", "tileset.json"), "utf8"));
  expect(tileset.asset.version).toBe("1.1");
  // The root contains each tile, also the plate around the city.
  const [rootX, rootY, rootZ, rootRadius] = tileset.root.boundingVolume.sphere;
  for (const { transform: t, boundingVolume } of tileset.root.children) {
    const b = boundingVolume.box;
    for (let corner = 0; corner < 8; corner++) {
      const [i, j, k] = [1, 2, 4].map((bit) => (corner & bit ? 1 : -1)) as [number, number, number];
      const [x, y, z] = [b[0] + i * b[3], b[1] + j * b[7], b[2] + k * b[11]];
      const [px, py, pz] = [0, 1, 2].map((n) => t[n] * x + t[4 + n] * y + t[8 + n] * z + t[12 + n]);
      expect(Math.hypot(px - rootX, py - rootY, pz - rootZ)).toBeLessThan(rootRadius + 1);
    }
  }
  expect(tileset.root.children).toHaveLength(report.tiles);

  let highest = -Infinity;
  for (const { transform, boundingVolume, content, geometricError } of tileset.root.children) {
    expect(geometricError).toBe(0);
    const file = await readFile(join(dir, "city", content.uri));
    expect(file.toString("latin1", 0, 4)).toBe("glTF");
    expect(file.readUInt32LE(8)).toBe(file.length);
    const jsonLength = file.readUInt32LE(12);
    const glb = JSON.parse(file.toString("utf8", 20, 20 + jsonLength));
    expect(glb.asset.copyright.split("; ")).toEqual([
      "© OpenStreetMap contributors",
      "Terrain: Mapzen, U.S. Geological Survey, NOAA",
    ]);
    const start = 28 + jsonLength;
    expect(file.length).toBe(start + glb.buffers[0].byteLength);
    const [positions, , indices] = glb.accessors;
    const view = glb.bufferViews[2];
    for (let i = 0; i < indices.count; i++)
      expect(file.readUInt32LE(start + view.byteOffset + i * 4)).toBeLessThan(positions.count);
    // The box of the tile contains each point. In the file, y is up and -z is north.
    const { box } = boundingVolume;
    for (let i = 0; i < positions.count; i++) {
      const [x, y, z] = [0, 1, 2].map((k) => file.readFloatLE(start + i * 12 + k * 4)) as [
        number,
        number,
        number,
      ];
      const point = [x, -z, y];
      point.forEach((value, k) => {
        expect(Math.abs(value - box[k])).toBeLessThanOrEqual(box[3 + k * 4] + 0.01);
      });
      if (content.uri === "tile-around.glb") continue;
      // The distance from a plane on the roof of the tower, in meters.
      const roof = { lat: CENTER.lat, lon: CENTER.lon, heightM: GROUND_M + 100 + seaLevelM(CENTER) };
      const world = [0, 1, 2].map(
        (k) => transform[k] * x + transform[4 + k] * -z + transform[8 + k] * y + transform[12 + k],
      ) as unknown as Vec3;
      const up = [transform[8], transform[9], transform[10]] as Vec3;
      highest = Math.max(highest, dot(world, up) - dot(toEarthCentered(roof), up));
    }
  }
  expect(highest).toBeCloseTo(0, 1);

  // The services get no data of the project, and a second city of the same area asks for nothing.
  for (const { init } of requests) expect(init.headers).toEqual({ "user-agent": "open-city-builder/1.0" });
  const again = fakeNet([]);
  expect((await makeCity(dir, area, again.net, OVERPASS_URL)).buildings.drawn).toBe(1);
  expect(again.requests).toEqual([]);
  expect((await readdir(dir)).sort()).toEqual([".city-cache", "city"]);
});

it("draws the parts of a building and not the outline that covers them", () => {
  const outline = building(1, [0, 0], 40, { height: "100" });
  const part = (id: number, east: number, tags: Record<string, string>) =>
    line(id, { "building:part": "yes", ...tags }, [
      [east - 10, -20],
      [east + 10, -20],
      [east + 10, 20],
      [east - 10, 20],
      [east - 10, -20],
    ]);
  const parts = [part(2, -10, { height: "30" }), part(3, 10, { height: "60" })];
  const found = heightsNear([outline, ...parts], [0, 0], 30);
  expect(found.top).toBeCloseTo(GROUND_M + 60, 0);
  expect(found.city.buildings).toMatchObject({ drawn: 1, parts: 2 });
  // One small part does not replace the building.
  const tower = heightsNear(
    [
      outline,
      building(2, [0, 0], 8, { building: "no", "building:part": "yes", min_height: "100", height: "140" }),
    ],
    [0, 0],
    30,
  );
  expect(tower.top).toBeCloseTo(GROUND_M + 140, 0);
  expect(tower.heights.some((h) => Math.abs(h - GROUND_M - 100) < 0.01)).toBe(true);
});

it("puts a building on a slope without a gap", () => {
  const north = (lat: number): number => (lat - CENTER.lat) * 111_000;
  const { heights } = heightsNear(
    [building(1, [0, 0], 60, { height: "30" })],
    [0, 0],
    45,
    (lat) => 50 + north(lat) / 4,
  );
  // The ground goes from 42.5 to 57.5 m below the building.
  expect(Math.min(...heights)).toBeLessThan(42.5);
  expect(Math.max(...heights)).toBeGreaterThan(42.5 + 29);
});

it("counts a bad building and continues", () => {
  const bow = line(2, { building: "yes", height: "20" }, [
    [-50, 0],
    [-30, 20],
    [-30, 0],
    [-50, 24],
    [-50, 0],
  ]);
  const { city } = heightsNear([TOWER, bow], [0, 0], 1);
  expect(city.buildings).toMatchObject({ drawn: 1, skipped: 1 });
});

it("gives different heights to the ground, a park and a road", () => {
  const park = line(2, { leisure: "park" }, square([0, 0], 100));
  const road = line(3, { highway: "primary" }, [
    [-100, 0],
    [100, 0],
  ]);
  const { heights } = heightsNear([park, road], [0, 0], 40);
  const levels = [...new Set(heights.map((h) => h.toFixed(2)))].sort();
  expect(levels).toEqual(["12.00", "12.06", "12.14"]);
});

it("puts a bridge above the water and its ends on the ground", () => {
  const river = line(2, { natural: "water", tidal: "yes" }, [
    [-60, -290],
    [60, -290],
    [60, 290],
    [-60, 290],
    [-60, -290],
  ]);
  const roads = [
    line(
      3,
      { highway: "primary" },
      [
        [-290, 0],
        [-280, 0],
      ],
      [1, 2],
    ),
    line(
      4,
      { highway: "primary", bridge: "yes" },
      [
        [-280, 0],
        [280, 0],
      ],
      [2, 3],
    ),
    line(
      5,
      { highway: "primary" },
      [
        [280, 0],
        [290, 0],
      ],
      [3, 4],
    ),
  ];
  const deck = line(6, { man_made: "bridge", height: "20" }, [
    [-60, -10],
    [60, -10],
    [60, 10],
    [-60, 10],
    [-60, -10],
  ]);
  const elements = [river, ...roads, deck];
  const middle = heightsNear(elements, [0, 0], 12);
  expect(middle.low).toBeCloseTo(0, 1);
  expect(middle.top).toBeGreaterThan(19);
  expect(middle.top).toBeLessThan(22);
  expect(middle.city.bridges).toBe(1);
  expect(heightsNear(elements, [-280, 0], 8).top).toBeLessThan(GROUND_M + 1);
});

/** A street with a bridge in the middle. It gives the height of the deck at each point. */
function deckOf(half: number, elevation: (east: number) => number, more: unknown[] = []): number[] {
  const street = { highway: "primary" };
  const elements = [
    line(
      3,
      street,
      [
        [-290, 0],
        [-half, 0],
      ],
      [1, 2],
    ),
    line(
      4,
      { ...street, bridge: "yes" },
      [
        [-half, 0],
        [half, 0],
      ],
      [2, 3],
    ),
    line(
      5,
      street,
      [
        [half, 0],
        [290, 0],
      ],
      [3, 4],
    ),
    ...more,
  ];
  const map = readMap(elements, plane);
  const water = map.water.map(({ polygons }) => ({ polygons, levelM: 0 }));
  const ground = new Ground(plane.width, plane.height, water, (x) => elevation(x - centerX));
  return [...bridgeDecks(map.roads, map.bridges, ground).values()].flat().map(({ height }) => height);
}

it("keeps the ends of a bridge on its streets", () => {
  const ravine = (east: number) => 60 - 30 * Math.max(0, Math.min(1, (50 - Math.abs(east)) / 20));
  for (const height of deckOf(50, ravine)) expect(height).toBeGreaterThan(59);
  const steep = deckOf(30, (east) => 50 + east / 10);
  expect(steep[0]).toBeCloseTo(47, 0);
  expect(steep.at(-1)).toBeCloseTo(53, 0);
  const river = line(2, { natural: "water", tidal: "yes" }, [
    [-25, -280],
    [25, -280],
    [25, 280],
    [-25, 280],
    [-25, -280],
  ]);
  for (const height of deckOf(30, () => 12, [river])) expect(height).toBeGreaterThan(11.9);
});

it("has no step in a deck where two roads come together", () => {
  const [street, bridge] = [{ highway: "primary" }, { highway: "primary", bridge: "yes" }];
  const way = (id: number, tags: Record<string, string>, points: [number, number][], nodes: number[]) =>
    line(id, tags, points, nodes);
  const a: [number, number] = [-150, 20];
  const b: [number, number] = [-150, -20];
  const middle: [number, number] = [-120, 0];
  const c: [number, number] = [150, 0];
  const elements = [
    way(1, street, [[-290, 60], a], [1, 2]),
    way(2, street, [[-290, -60], b], [3, 4]),
    way(3, bridge, [a, middle], [2, 5]),
    way(4, bridge, [b, middle], [4, 5]),
    way(5, bridge, [middle, c], [5, 6]),
    way(6, street, [c, [290, 0]], [6, 7]),
  ];
  const map = readMap(elements, plane);
  const ground = new Ground(plane.width, plane.height, [], (x) =>
    x - centerX < -130 ? 40 : x - centerX > 140 ? 28 : 10,
  );
  const decks = [...bridgeDecks(map.roads, map.bridges, ground).values()];
  for (const deck of decks)
    for (const [i, { at, height }] of deck.slice(1).entries()) {
      const before = deck[i] as (typeof deck)[number];
      const long = Math.hypot(at[0] - before.at[0], at[1] - before.at[1]);
      expect(Math.abs(height - before.height) / long).toBeLessThan(0.05);
    }
  const ends = decks.map((deck) => [deck[0]?.height, deck.at(-1)?.height]);
  expect(ends[0]?.[0]).toBeCloseTo(40, 1);
  expect(ends[1]?.[0]).toBeCloseTo(40, 1);
  expect(ends[2]?.[1]).toBeCloseTo(28, 1);
});

it("does not make millions of points for a wrong bridge", () => {
  const far = line(4, { highway: "primary", bridge: "yes" }, [
    [-100, 0],
    [5_000_000, 0],
  ]);
  const map = readMap([far], plane);
  const ground = new Ground(plane.width, plane.height, [], () => 5);
  expect([...bridgeDecks(map.roads, [], ground).values()].flat().length).toBeLessThan(150);
});

const tower = (height: string) => building(1, [0, 0], 40, { height });
const levels = building(1, [0, 0], 40, { "building:levels": "30" });
const piece = (id: number, center: [number, number], size: number, tags: Record<string, string>) =>
  building(id, center, size, { building: "no", "building:part": "yes", ...tags });

it.each([
  ["a low wing", [piece(2, [0, -12], 16, { height: "16" })], 100],
  ["an entrance", [piece(2, [0, -17], 5, { min_height: "3", height: "4" })], 100],
  ["a low part on the complete outline", [piece(2, [0, 0], 40, { height: "8" })], 100],
  [
    "a room on the roof and a low wing",
    [piece(2, [0, 0], 8, { min_height: "100", height: "104" }), piece(3, [0, -17], 5, { height: "4" })],
    100,
  ],
  ["a narrow top", [piece(2, [0, 0], 10, { min_height: "30", height: "100" })], 30],
  [
    "a narrow top and a mast",
    [
      piece(2, [0, 0], 10, { min_height: "30", height: "100" }),
      piece(3, [0, 0], 3, { min_height: "100", height: "130" }),
    ],
    30,
  ],
])("gives the correct height to the outline of a tower with %s", (_, parts, height) => {
  // No part is near this corner.
  const { top } = heightsNear([tower("100"), ...parts], [20, 20], 3);
  expect(top).toBeCloseTo(GROUND_M + height, 0);
});

it("gives the correct height to an outline with only levels and a narrow top", () => {
  const top = piece(2, [0, 0], 10, { min_height: "40", height: "120" });
  expect(heightsNear([levels, top], [20, 20], 3).top).toBeCloseTo(GROUND_M + 40, 0);
});

it("gives a part without a height the height of its building", () => {
  const known = heightsNear([tower("100"), piece(2, [0, 0], 40, {})], [0, 0], 30);
  expect(known.top).toBeCloseTo(GROUND_M + 100, 0);
  expect(known.city.buildings.estimated).toBe(0);
  const unknown = heightsNear([building(1, [0, 0], 40, {}), piece(2, [0, 0], 40, {})], [0, 0], 30);
  expect(unknown.city.buildings.estimated).toBe(1);
});

it("draws a river with an island at the edge of the area", () => {
  const ring = (points: [number, number][]) => [...points, points[0] as [number, number]].map(place);
  const island: [number, number][] = [
    [59.4, -286.7],
    [47.7, -263.8],
    [36.6, -240.8],
    [10.1, -242.7],
    [-11.4, -236.9],
    [-25.2, -255.1],
    [-43, -266],
    [-43.3, -286.7],
    [-47.3, -309.5],
    [-32.9, -328],
    [-12.5, -341.7],
    [10.6, -333.3],
    [34.4, -329.9],
    [36.3, -304.2],
  ];
  const river = {
    type: "relation",
    id: 1,
    tags: { type: "multipolygon", natural: "water", tidal: "yes" },
    members: [
      {
        type: "way",
        role: "outer",
        geometry: ring([
          [-200, -800],
          [200, -800],
          [200, 800],
          [-200, 800],
        ]),
      },
      { type: "way", role: "inner", geometry: ring(island) },
    ],
  };
  const found = heightsNear([river], [-150, 0], 20);
  expect(found.top).toBe(0);
  expect(found.city.warnings).toEqual([]);
  expect(heightsNear([river], [0, -270], 8).top).toBeGreaterThan(5);
  const bow = line(2, { leisure: "park" }, [
    [-50, 0],
    [-30, 20],
    [-30, 0],
    [-50, 24],
    [-50, 0],
  ]);
  const bad = heightsNear([bow], [0, 0], 1).city;
  expect(bad.warnings).toEqual([expect.stringContaining("not correct on the map")]);
  expect(bad.skippedOthers).toBe(1);
});

it("does not trust the words and the sizes of the map", () => {
  const words = building(1, [0, 0], 20, { height: "20", "roof:shape": "constructor" });
  const road = line(2, { highway: "toString" }, [
    [-100, 60],
    [100, 60],
  ]);
  const { city } = heightsNear([words, road], [0, 0], 30);
  expect(city.buildings).toMatchObject({ drawn: 1, skipped: 0 });
  for (const { positions } of city.meshes.values()) expect(positions.every(Number.isFinite)).toBe(true);
  // This outline is 10,000 km long.
  const long = line(3, { building: "yes", height: "20" }, [
    [-5_000_000, 0],
    [5_000_000, 0],
    [0, 10],
    [-5_000_000, 0],
  ]);
  const start = performance.now();
  heightsNear([long, piece(4, [0, 2], 1, { height: "5" })], [0, 0], 30);
  expect(performance.now() - start).toBeLessThan(5000);
});

it("counts a building that gives an error and draws the others", () => {
  const map = readMap([building(1, [-50, 0], 20, {}), building(2, [50, 0], 20, {})], plane);
  const ground = new Ground(plane.width, plane.height, [], () => 5);
  const count = drawBuildings(map.buildings, [], ground, (x) => {
    if (x < centerX) throw new Error("An unknown problem");
    return new Mesh();
  });
  expect(count).toMatchObject({ drawn: 1, skipped: 1 });
});

it("waits and tries again when the server is busy", async () => {
  const busy = new Response("", { status: 429, headers: { "retry-after": "7" } });
  const stopped = Response.json({ elements: [], remark: "runtime error: Query timed out" });
  const { net, waits } = fakeNet([TOWER], [busy, new Response("", { status: 504 }), stopped]);
  const report = await makeCity(dir, area, net, OVERPASS_URL);
  expect(report.buildings.drawn).toBe(1);
  expect(waits.slice(0, 3)).toEqual([7000, 20_000, 40_000]);
});

it("keeps the old city when the next one fails", async () => {
  await makeCity(dir, area, fakeNet([TOWER]).net, OVERPASS_URL);
  const before = await readFile(join(dir, "city", "city.json"), "utf8");
  await rm(join(dir, ".city-cache"), { recursive: true });
  const refused = fakeNet([], [new Response("", { status: 400 })]);
  await expect(makeCity(dir, area, refused.net, OVERPASS_URL)).rejects.toThrow("error 400");
  const down = fakeNet(
    [],
    Array.from({ length: 5 }, () => new Response("", { status: 503 })),
  );
  await expect(makeCity(dir, area, down.net, OVERPASS_URL)).rejects.toThrow("after 5 attempts");
  expect(await readFile(join(dir, "city", "city.json"), "utf8")).toBe(before);
});

it("does not touch a folder that it did not make", async () => {
  const city = join(dir, "city");
  const make = () => makeCity(dir, area, fakeNet([TOWER]).net, OVERPASS_URL);
  await mkdir(city);
  await writeFile(join(city, "tileset.json"), "{}");
  await expect(make()).rejects.toThrow("did not make");
  await writeFile(join(city, "city.json"), "null");
  await expect(make()).rejects.toThrow("did not make");
  expect(await readFile(join(city, "tileset.json"), "utf8")).toBe("{}");
  await rm(city, { recursive: true });
  await make();
  await writeFile(join(city, "my notes.txt"), "Important");
  await expect(make()).rejects.toThrow("did not make");
  expect(await readFile(join(city, "my notes.txt"), "utf8")).toBe("Important");
  await rm(city, { recursive: true });
  await symlink(tmpdir(), city);
  await expect(make()).rejects.toThrow("did not make");
});

it("gives no height outside the area of the city", async () => {
  await makeCity(dir, area, fakeNet([TOWER]).net, OVERPASS_URL);
  await checkInCity(join(dir, "city"), [CENTER]);
  const outside = checkInCity(join(dir, "city"), [{ lat: 40.8, lon: -74 }]);
  await expect(outside).rejects.toThrow("not in the area");
  await expect(outside).rejects.toThrow(`city "${dir}" --at 40.800000,-74.000000 --radius 1500`);
  await expect(outside).rejects.toThrow("replaces the area of the other shots");
  await checkInCity(dir, [{ lat: 40.8, lon: -74 }]);
});

it("gives a problem for each shot with a camera or an object outside the city", async () => {
  await makeCity(dir, area, fakeNet([TOWER]).net, OVERPASS_URL);
  const camera = { ...CENTER, heightM: 40, heading: 0, pitch: 0, lensMm: 35 };
  const far = { lat: 40.75, lon: -74, heightM: 0 };
  const shot = { name: "", notes: "", clipSeconds: 4, cameraStart: camera, objects: [] };
  const project = emptyProject("Film");
  project.shots = [
    { ...shot, id: "1A" },
    { ...shot, id: "1B", cameraEnd: { ...camera, ...far } },
    { ...shot, id: "1C", objects: [] },
  ];
  const bus = allDefinitions(project).get("bus") as ObjectDefinition;
  addObject(project.shots[2] as Shot, bus, { ...far, yaw: 0 });
  const problems = await shotsOutsideCity(join(dir, "city"), project, project.shots);
  expect(problems.map((problem) => problem.slice(0, 3))).toEqual(["1B:", "1C:"]);
  expect(problems[0]).toContain(`city "${dir}"`);
  expect(await shotsOutsideCity(dir, project, project.shots)).toEqual([]);
});

it("warns about a shot that sees past the edge of the city", async () => {
  const camera = { ...CENTER, heightM: 40, heading: 0, pitch: 0, lensMm: 24 };
  const project = emptyProject("Film");
  project.frame = "9:16";
  project.shots = [{ id: "1A", name: "", notes: "", clipSeconds: 4, cameraStart: camera, objects: [] }];
  await makeCity(dir, areaOfShots(project), fakeNet([TOWER]).net, OVERPASS_URL);
  const warnings = () => viewsOutsideCity(join(dir, "city"), project, project.shots);
  expect(await warnings()).toEqual([]);
  project.frame = "16:9";
  expect(await warnings()).toEqual([expect.stringContaining("1A: the camera sees past the edge")]);
  expect(await shotsOutsideCity(join(dir, "city"), project, project.shots)).toEqual([]);
});

it("warns about an empty map and asks for it again", async () => {
  const empty = await makeCity(dir, area, fakeNet([]).net, OVERPASS_URL);
  expect(empty.warnings).toEqual([expect.stringContaining("no buildings and no roads")]);
  // The parts of the map are larger than the area.
  const outside = [
    building(1, [1500, 0], 20, {}),
    line(2, { highway: "primary" }, [
      [1500, 50],
      [1600, 50],
    ]),
  ];
  const other = await makeCity(join(dir, "other"), area, fakeNet(outside).net, OVERPASS_URL);
  expect(other.warnings).toEqual([expect.stringContaining("no buildings and no roads")]);
  const next = await makeCity(dir, area, fakeNet([TOWER]).net, "https://map.example/api");
  expect(next.buildings.drawn).toBe(1);
  expect(next.warnings).toEqual([]);
});

it("stops the downloads of the terrain after an error", async () => {
  const wide = areaAround(`${CENTER.lat},${CENTER.lon}`, "3000");
  let requests = 0;
  const net: Net = {
    ...fakeNet([]).net,
    fetch: async () => {
      requests += 1;
      if (requests === 1) return new Response("", { status: 403 });
      await new Promise((done) => setTimeout(done, 5));
      return new Response(new Uint8Array(terrainTile(GROUND_M)));
    },
  };
  await expect(loadTerrain(net, wide, dir)).rejects.toThrow("error 403");
  await new Promise((done) => setTimeout(done, 300));
  expect(requests).toBeLessThan(13);
});

it("gives the reason of a network problem", async () => {
  const net: Net = {
    ...fakeNet([]).net,
    fetch: async () => {
      throw new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND map.example") });
    },
  };
  await expect(download(net, "https://map.example/", 10)).rejects.toThrow("ENOTFOUND map.example");
});

it("uses an empty folder", async () => {
  await mkdir(join(dir, "city"));
  expect((await makeCity(dir, area, fakeNet([TOWER]).net, OVERPASS_URL)).buildings.drawn).toBe(1);
});
