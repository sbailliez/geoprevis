/** Makes the pictures of the documentation in a fictional city. Run `npm run build` first. */
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { createApp } from "../server/app.ts";
import { GoogleTiles } from "../server/googleTiles.ts";
import { ProjectStore } from "../server/projectStore.ts";
import { BUILT_IN_OBJECTS } from "../src/core/catalog.ts";
import { moveBy } from "../src/core/geo.ts";
import {
  type CameraKey,
  emptyProject,
  type PlacedObject,
  type Placement,
  type Shot,
} from "../src/core/model.ts";
import { DEMO_CITY, WATER_M, writeDemoCity } from "./demoCity.ts";

const ROOT = join(import.meta.dirname, "..");
const ASSETS = join(ROOT, "docs", "assets");

const at = (east: number, north: number, up: number) => {
  const { lat, lon } = moveBy(DEMO_CITY, north, east);
  return { lat, lon, heightM: DEMO_CITY.heightM + up };
};
const camera = (
  e: number,
  n: number,
  up: number,
  heading: number,
  pitch: number,
  lensMm = 24,
): CameraKey => ({
  ...at(e, n, up),
  heading,
  pitch,
  lensMm,
});
type Spot = [east: number, north: number, up: number, yaw: number];
const place = ([e, n, up, yaw]: Spot): Placement => ({ ...at(e, n, up), yaw });
function object(
  definitionId: string,
  start: Spot,
  end?: Spot,
  motion: PlacedObject["motion"] = "steady",
): PlacedObject {
  const definition = BUILT_IN_OBJECTS.find((d) => d.id === definitionId);
  if (!definition) throw new Error(`No type ${definitionId}`);
  const { name, sizeM } = definition;
  const id = `${definitionId}-1`;
  return {
    id,
    label: name,
    definitionId,
    sizeM,
    start: place(start),
    ...(end && { end: place(end) }),
    motion,
  };
}
const shot = (
  id: string,
  name: string,
  cameraStart: CameraKey,
  objects: PlacedObject[],
  cameraEnd?: CameraKey,
): Shot => ({
  id,
  name,
  notes: "",
  clipSeconds: 4,
  cameraStart,
  ...(cameraEnd && { cameraEnd }),
  objects,
});

const SHOTS: Shot[] = [
  shot(
    "1A",
    "Helicopter over the park",
    camera(-70, -560, 95, 14, -5),
    [object("aw139", [-22, -465, 84, 62], [40, -430, 92, 62])],
    camera(-40, -520, 100, 14, -5),
  ),
  shot("2A", "Avenue at street level", camera(4, -335, 2.2, 0, 3), [
    object("bus", [-3.5, -309, 0, 180]),
    object("taxi", [8.5, -318, 0, 0]),
    object("fire-engine", [3.6, -290, 0, 0]),
    object("man", [0.4, -326, 0, 90], [6, -326, 0, 90]),
  ]),
  shot("3A", "Ships on the river", camera(620, -560, 42, 36, -6), [
    object("carrier-nimitz", [900, -190, WATER_M, 236]),
    object("container-ship", [1420, 420, WATER_M, 300]),
    object("tugboat", [690, -455, WATER_M, 60]),
    object("nyc-ferry", [770, -440, WATER_M, 285]),
  ]),
  shot("4A", "Fall from a roof", camera(0, -326, 14.5, 18, 0), [
    object("human", [12, -290, 27, 200], [12, -290, 0.15, 200], "fall"),
  ]),
];

async function main(): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "geoprevis-docs-"));
  const city = join(dir, "city");
  const exportDir = join(dir, "exports");
  await mkdir(city);
  await mkdir(ASSETS, { recursive: true });
  await writeDemoCity(city);
  const store = new ProjectStore(join(dir, "project"));
  await store.create({ ...emptyProject("demo-film"), shots: SHOTS });
  const app = createApp({
    store,
    google: new GoogleTiles({}),
    pageDir: join(ROOT, "dist"),
    cesiumDir: join(ROOT, "node_modules/cesium/Build/Cesium"),
    localTilesDir: city,
    exportDir,
  });
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1.5 });
    page.on("pageerror", (error) => console.error(error.message));
    await page.goto(`http://127.0.0.1:${(app.address() as AddressInfo).port}`);
    await takePictures(page);
    await page.getByRole("button", { name: "Export all shots" }).click();
    await page.locator(".result", { hasText: "files saved" }).waitFor({ timeout: 60_000 });
    for (const [from, to] of [
      ["2A_pov.jpg", "export-city.jpg"],
      ["2A_start_guide.jpg", "export-guide.jpg"],
      ["3A_start_guide.jpg", "ships.jpg"],
      ["1A_start_guide.jpg", "frame-a.jpg"],
      ["1A_end_guide.jpg", "frame-b.jpg"],
      ["1A_shot.json", "example-shot.json"],
    ] as const)
      await copyFile(join(exportDir, from), join(ASSETS, to));
  } finally {
    await browser.close();
    app.closeAllConnections();
    app.close();
    await rm(dir, { recursive: true });
  }
}

async function takePictures(page: Page): Promise<void> {
  const open = async (id: string): Promise<void> => {
    await page.locator(".current").click();
    await page.locator(".shots button", { hasText: id }).click();
    await page.waitForTimeout(900);
    await page.locator(".tiles", { hasText: "City loaded" }).waitFor();
    await page.mouse.move(900, 500);
  };
  const take = (name: string, sidebar = false) =>
    sidebar
      ? page.locator("#sidebar").screenshot({ path: join(ASSETS, name) })
      : page.screenshot({ path: join(ASSETS, name) });
  await open("1A");
  await take("editor.png");
  await page.locator(".compass").scrollIntoViewIfNeeded();
  await page.locator(".editor").screenshot({ path: join(ASSETS, "object-controls.png") });
  await page.getByRole("button", { name: "+ Add object" }).click();
  await page.getByRole("searchbox", { name: "Find an object type" }).fill("ship");
  await take("object-types.png", true);
  await page.keyboard.press("Escape");
  await open("4A");
  await page.getByRole("slider", { name: "Time" }).fill("0.4");
  await take("gravity.png");
}

await main();
