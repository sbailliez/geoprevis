import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { renderShots } from "../../server/agentCommands.ts";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { moveBy } from "../../src/core/geo.ts";
import { emptyProject, type PlacedObject, type Shot } from "../../src/core/model.ts";
import { CITY, writeCity } from "../fixtures/city.ts";

/** Without a graphics card, each picture of the export size takes some seconds. */
const SOFTWARE = Boolean(process.env.CI || process.env.SOFTWARE_GL);
const LIMIT = SOFTWARE ? 300_000 : 30_000;
const root = join(import.meta.dirname, "..", "..");
const camera = { lat: CITY.lat, lon: CITY.lon, heightM: 40, heading: 0, pitch: -20, lensMm: 24 };
const TOWER_BACK_M = 220;
/** Half of an object at this distance is beside the line from the camera through the edge of the tower. */
const BEHIND_M = 280;
const EDGE_M = (20 / 180) * BEHIND_M;

const catalog = allDefinitions(emptyProject("x"));
function object(type: string, id: string, north: number, east: number, up = 0): PlacedObject {
  const definition = catalog.get(type);
  if (!definition) throw new Error(`no type ${type}`);
  const { lat, lon } = moveBy(CITY, north, east);
  const start = { lat, lon, heightM: CITY.heightM + up, yaw: 90 };
  return { id, label: id, definitionId: type, sizeM: definition.sizeM, start, motion: "steady" };
}
const shot = (change: Partial<Shot>): Shot => ({
  id: "1A",
  name: "",
  notes: "",
  clipSeconds: 4,
  cameraStart: camera,
  objects: [],
  ...change,
});

async function setUp(shots: Shot[]) {
  const dir = await mkdtemp(join(tmpdir(), "geoprevis-visibility-"));
  const city = join(dir, "city");
  await mkdir(city);
  await writeCity(city);
  const store = new ProjectStore(join(dir, "project"));
  await store.create({ ...emptyProject("Demo"), shots });
  return { store, folders: { localTilesDir: city, exportDir: join(dir, "exports") } };
}

test("measures the part of each object that the picture shows", async () => {
  test.setTimeout(LIMIT);
  const objects = [
    object("bus", "front", 150, 0),
    object("bus", "behind", TOWER_BACK_M + 20, 0),
    object("bus", "half", BEHIND_M, EDGE_M),
    object("bus", "outside", 100, 400),
    // Half of its height is below the surface.
    object("bus", "sunk", 120, -60, -(catalog.get("bus")?.sizeM.height ?? 0) / 2),
    // The camera looks down at 11°, so the near bus covers the lower part of the far one.
    object("bus", "near", 120, 45),
    object("bus", "far", 124, 45),
  ];
  const { store, folders } = await setUp([shot({ objects })]);
  const { text, problems } = await renderShots(store, folders, { json: true });
  expect(problems).toBe(0);
  const { visibility, warnings } = JSON.parse(text);
  const percent = Object.fromEntries(
    visibility[0].objects.map((o: { id: string; visiblePercent: number }) => [o.id, o.visiblePercent]),
  );
  expect(percent.front).toBeGreaterThan(97);
  expect(percent.behind).toBe(0);
  expect(Math.abs(percent.half - 50)).toBeLessThan(8);
  expect(percent.outside).toBeNull();
  expect(Math.abs(percent.sunk - 50)).toBeLessThan(20);
  expect(percent.near).toBeGreaterThan(97);
  expect(percent.far).toBeLessThan(60);
  expect(warnings).toEqual([expect.stringContaining("hides 100 % of the part of behind")]);
  const data = JSON.parse(await readFile(join(folders.exportDir, "1A_shot.json"), "utf8"));
  expect(data.moments[0].objects[0].visiblePercent).toBe(percent.front);
  expect(data.visibilityNote).toBeUndefined();

  const plain = await renderShots(store, folders, { "no-city": true });
  expect(plain.text).toContain("because the city is not loaded");
  expect(plain.text).not.toContain("WARNING");
});

test("counts a rotor for its helicopter, and sees another object through it", async () => {
  test.setTimeout(LIMIT);
  const above = { ...camera, heightM: 60, pitch: -90 };
  const objects = [object("aw139", "helicopter", 0, 0, 20), object("human", "person", 8, 3)];
  const { store, folders } = await setUp([shot({ cameraStart: above, objects })]);
  const { text } = await renderShots(store, folders, { json: true });
  for (const { visiblePercent } of JSON.parse(text).visibility[0].objects)
    expect(visiblePercent).toBeGreaterThan(97);
});

const digest = (data: Buffer): string => createHash("sha256").update(data).digest("hex");

/** Exports the shot and gives a digest of each picture. */
async function exportFrom(page: Page, folders: { exportDir: string }): Promise<Map<string, string>> {
  await page.getByRole("button", { name: "Export shot", exact: true }).click();
  await expect(page.locator(".result")).not.toBeEmpty({ timeout: LIMIT });
  const files = (await readdir(folders.exportDir).catch(() => [])).filter((name) => name.endsWith(".jpg"));
  return new Map(
    await Promise.all(
      files
        .sort()
        .map(async (name) => [name, digest(await readFile(join(folders.exportDir, name)))] as const),
    ),
  );
}

test("saves the same pictures with and without the measurement", async ({ page }) => {
  test.setTimeout(3 * LIMIT);
  const end = { ...camera, heightM: 60 };
  const objects = [object("bus", "front", 150, 0), object("aw139", "behind", 240, 0, 5)];
  const { store, folders } = await setUp([shot({ cameraEnd: end, objects })]);
  const app = createApp({
    store,
    google: new GoogleTiles({}),
    pageDir: join(root, "dist"),
    cesiumDir: join(root, "node_modules/cesium/Build/Cesium"),
    ...folders,
  });
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  const open = async (): Promise<void> => {
    await page.goto(`http://127.0.0.1:${(app.address() as AddressInfo).port}`);
    await expect(page.locator(".tiles")).toContainText("City loaded");
  };
  const result = page.locator(".result");
  // The position of the sun comes from the clock when the page opens.
  await page.clock.setFixedTime("2027-01-01T17:00:00Z");
  try {
    await open();
    const measured = await exportFrom(page, folders);
    expect([...measured.keys()]).toEqual([
      "1A_end_guide.jpg",
      "1A_end_pov.jpg",
      "1A_pov.jpg",
      "1A_start_guide.jpg",
    ]);
    await expect(result).toContainText("⚠ 1A at B: the city or another object hides");
    await expect(result).toContainText("1A at A, visible: front");

    // A failure puts each setting back: the next export has the same pictures.
    await page.evaluate(() => {
      const { prototype } = OffscreenCanvasRenderingContext2D;
      const original = prototype.getImageData;
      let calls = 0;
      prototype.getImageData = function (...args) {
        calls += 1;
        if (calls !== 2) return original.apply(this, args);
        throw new Error("test failure");
      };
    });
    await exportFrom(page, folders);
    await expect(result).toContainText("1A: test failure");
    expect(await exportFrom(page, folders)).toEqual(measured);

    // The page believes that this is the Google city, and that its images are permitted.
    await page.route("**/api/status", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), citySource: "google", exportCityImage: true },
      });
    });
    await open();
    expect(await exportFrom(page, folders)).toEqual(measured);
    await expect(result).toContainText("Google does not permit measurements in its city");
    await expect(result).not.toContainText("visible:");
    const data = JSON.parse(await readFile(join(folders.exportDir, "1A_shot.json"), "utf8"));
    expect(data.visibilityNote).toContain("Google does not permit measurements");
    expect(data.moments[0].objects[0]).not.toHaveProperty("visiblePercent");
  } finally {
    app.closeAllConnections();
    await new Promise((resolve) => app.close(resolve));
  }
});
