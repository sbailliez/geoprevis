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

it("renames, copies, moves and removes a shot", async () => {
  const ids = async () => (await store.read()).project.shots.map((s) => s.id);
  await geoprevis("object", dir, "1A", "bus", "--at", "30,0,-58");
  const copy = JSON.parse(await geoprevis("shot", dir, "1A", "--copy", "3", "--lens", "85", "--json"));
  expect(copy).toMatchObject({ shot: "3", objects: [{ id: "bus-1" }] });
  expect((await store.read()).project.shots.map((s) => s.cameraStart.lensMm)).toEqual([35, 85]);
  expect(await geoprevis("shot", dir, "1A", "--rename", "2", "--position", "2")).toMatch(/^2 /);
  expect(await ids()).toEqual(["3", "2"]);
  expect(await failure("shot", dir, "2", "--rename", "3")).toContain("Shot 3 exists");
  expect(await failure("shot", dir, "2", "--copy", "a b")).toContain("letters, digits");
  expect(await failure("shot", dir, "9", "--rename", "4")).toContain("Shots: 3, 2");
  expect(await failure("shot", dir, "2", "--position", "3")).toContain("from 1 to 2");
  expect(await failure("shot", dir, "2", "--remove", "--copy", "4")).toContain("only one of");
  expect(await failure("shot", dir, "2", "--remove", "--position", "1")).toContain("without --remove");
  await geoprevis("shot", dir, "3", "--remove");
  expect(await ids()).toEqual(["2"]);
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
