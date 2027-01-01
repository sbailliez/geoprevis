import { execFile } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeEach, expect, it } from "vitest";
import { ProjectStore } from "../../server/projectStore.ts";
import { seaLevelM } from "../../src/core/geo.ts";
import { emptyProject } from "../../src/core/model.ts";

const cli = join(import.meta.dirname, "..", "..", "server", "cli.ts");
const run = promisify(execFile);
let dir: string;
let store: ProjectStore;

const geoprevis = async (...args: string[]): Promise<string> =>
  (await run(process.execPath, [cli, ...args])).stdout;
const failure = (...args: string[]): Promise<string> =>
  geoprevis(...args).then(
    () => "no error",
    (error: { stderr: string }) => error.stderr,
  );
const shot = async () => (await store.read()).project.shots[0];

beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), "geoprevis-agent-")), "film");
  store = new ProjectStore(dir);
  await store.create(emptyProject("Film"));
  await geoprevis("shot", dir, "1A", "--camera", "40.7,-74,60", "--heading", "0", "--pitch", "-10");
});

it("makes a shot with a height above sea level and a second camera", async () => {
  const text = await geoprevis("shot", dir, "1A", "--end", "-5,0,2", "--end-pitch", "-20", "--seconds", "8");
  expect(text).toContain("B  35 mm");
  const made = await shot();
  expect(made?.cameraStart).toMatchObject({ pitch: -10, lensMm: 35 });
  expect(made?.cameraStart.heightM).toBeCloseTo(60 + seaLevelM({ lat: 40.7, lon: -74 }), 3);
  expect(made?.cameraEnd?.heightM).toBeCloseTo((made?.cameraStart.heightM ?? 0) + 2, 3);
  expect(made?.cameraEnd?.lat).toBeLessThan(40.7);
  expect(made?.clipSeconds).toBe(8);
  await geoprevis("shot", dir, "1A", "--end", "none");
  expect((await shot())?.cameraEnd).toBeUndefined();
});

it("adds an object with a speed, changes it and removes it", async () => {
  const args = ["--at", "100,-20,-15", "--speed", "40mph", "--direction", "right", "--json"];
  const report = JSON.parse(await geoprevis("object", dir, "1A", "aw139", ...args));
  expect(report.objects[0]).toMatchObject({ id: "aw139-1", averageSpeedMps: 17.88 });
  expect(report.warnings).toEqual([]);
  const made = (await shot())?.objects[0];
  const city = ["--at", "30,-4,-58", "--speed", "25mph", "--direction", "away"];
  expect(await geoprevis("object", dir, "1A", "bus", ...city)).toContain("25.0 mph, city street");
  expect(made?.end?.heightM).toBe(made?.start.heightM);
  expect(made?.start.yaw).toBeCloseTo(90, 1);

  await geoprevis("object", dir, "1A", "aw139-1", "--to", "none", "--facing", "toward", "--label", "Police");
  const changed = (await shot())?.objects[0];
  expect(changed).toMatchObject({ label: "Police", start: { ...made?.start, yaw: 180 } });
  expect(changed?.end).toBeUndefined();

  await geoprevis("object", dir, "1A", "aw139-1", "--remove");
  expect((await shot())?.objects.map((o) => o.id)).toEqual(["bus-1"]);
});

it("warns about an object outside the frame and about a roof", async () => {
  const outside = await geoprevis("object", dir, "1A", "sedan", "--at", "-30,0,0");
  expect(outside).toContain("WARNING  sedan-1: it is not in the frame");
  const roof = await geoprevis("object", dir, "1A", "bus", "--at", "80,0,-30", "--to", "120,0,0");
  expect(roof).toContain("bus-1: its height changes by 30 m");
  const checked = JSON.parse(await geoprevis("check", dir, "--json"));
  expect(checked.shots[0].warnings.length).toBeGreaterThan(1);
});

it("tells where an object is between A and B", async () => {
  const crossing = ["--at", "50,-40,-10", "--to", "50,40,-10", "--json"];
  const { objects, warnings } = JSON.parse(await geoprevis("object", dir, "1A", "sedan", ...crossing));
  const parts = objects[0].track.map(
    (point: { frame: { inFramePercent: number } }) => point.frame.inFramePercent,
  );
  expect(parts).toEqual([0, 100, 100, 100, 0]);
  expect(warnings[0]).toContain("only between A and B");
});

it("moves an object through points with a slow start and stop", async () => {
  const through = ["--at", "60,-30,-10", "--via", "80,-10,-10", "--via", "80,10,-10", "--to", "60,30,-10"];
  const report = JSON.parse(await geoprevis("object", dir, "1A", "sedan", ...through, "--json"));
  expect(report.objects[0].pathLengthM).toBeGreaterThan(70);
  expect(report.objects[0].via).toHaveLength(2);
  const made = (await shot())?.objects[0];
  // The front looks where the object goes: away at A, and toward the camera at B.
  expect(made?.start.yaw).toBeGreaterThan(20);
  expect(made?.start.yaw).toBeLessThan(70);
  expect(made?.end?.yaw).toBeGreaterThan(110);

  const slow = await geoprevis("object", dir, "1A", "sedan-1", "--easing", "both", "--facing", "left");
  expect(slow).toContain("accelerates and brakes");
  const sideways = (await shot())?.objects[0];
  expect(sideways?.start.yaw).toBe(270);
  // The object keeps its angle to the path.
  const turn = (made?.end?.yaw ?? 0) - (made?.start.yaw ?? 0);
  expect(sideways?.end?.yaw).toBeCloseTo((270 + turn) % 360, 3);

  await geoprevis("object", dir, "1A", "sedan-1", "--motion", "arc");
  const jump = (await shot())?.objects[0];
  expect(jump?.motion).toBe("arc");
  expect(Object.keys(jump ?? {})).not.toContain("via");
  expect(Object.keys(jump ?? {})).not.toContain("easing");
});

it("calculates position B from a speed and the length of the path", async () => {
  const through = ["--at", "60,-30,-10", "--via", "80,0,-10", "--direction", "right", "--speed"];
  const speedOf = async (...args: string[]) =>
    JSON.parse(await geoprevis("object", dir, "1A", "sedan", ...through, ...args, "--json")).objects.at(-1);
  expect(await speedOf("40mph")).toMatchObject({ averageSpeedMps: 17.88, pathLengthM: 71.53 });
  expect(await speedOf("40mph", "--easing", "both")).toMatchObject({ highestSpeedMps: 17.88 });
  expect(await failure("object", dir, "1A", "sedan", ...through, "5mph")).toContain("the last point is");
});

it("refuses points without a movement", async () => {
  const add = ["object", dir, "1A", "sedan", "--at", "60,0,-10"];
  expect(await failure(...add, "--via", "70,0,-10")).toContain("--to");
  expect(await failure(...add, "--easing", "start", "--motion", "fall", "--to", "60,0,-20")).toContain(
    "steady",
  );
  expect(await failure(...add, "--easing", "slow", "--to", "90,0,-10")).toContain("start, stop, both");
  expect((await shot())?.objects).toEqual([]);
});

it("does not change the file after an error", async () => {
  const before = await store.read();
  expect(await failure("object", dir, "1A", "dragon", "--at", "1,2,3")).toContain("geoprevis types");
  expect(await failure("object", dir, "1A", "bus", "--at", "1,2,3", "--speed", "40mph")).toContain(
    "together",
  );
  expect(await failure("object", dir, "1A", "bus", "--at", "1,2,3", "--motion", "arc")).toContain("--to");
  expect(await failure("shot", dir, "2A")).toContain("--camera");
  expect(await failure("shot", dir, "2A", "--camera", "40,x,3")).toContain("lat,lon,height");
  expect(await failure("shot", dir, "1A", "--lens", "2000")).toContain("lensMm");
  expect(await failure("check", dir, "--shot", "9Z")).toContain("Shots: 1A");
  expect(await store.read()).toEqual(before);
});

it("lists the types with their size", async () => {
  expect(await geoprevis("types", "city", "bus")).toMatch(/^bus {2}City bus/);
  const [bus] = JSON.parse(await geoprevis("types", "city", "bus", "--json"));
  expect(bus).toMatchObject({ id: "bus", sizeM: { length: 12.5 } });
  expect(bus.shape).toBeUndefined();
  expect(await geoprevis("types", "bus")).not.toContain("Airbus");
  expect(await geoprevis("types", "copter")).toContain("aw139");
});
