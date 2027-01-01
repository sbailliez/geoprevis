/** Makes the pictures of the documentation in a fictional city. Run `npm run build` first. */
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { createApp } from "../server/app.ts";
import { WATER_M, writeDemoCity } from "../server/demoCity.ts";
import { GoogleTiles } from "../server/googleTiles.ts";
import { PlaceSearch } from "../server/placeSearch.ts";
import { ProjectStore } from "../server/projectStore.ts";
import { CORNER_SHOT, camera, FALL_SHOT, HELICOPTER_SHOT, object, shot } from "../server/sampleProject.ts";
import { emptyProject, type Shot } from "../src/core/model.ts";

const ROOT = join(import.meta.dirname, "..");
const ASSETS = join(ROOT, "docs", "assets");

const SHOTS: Shot[] = [
  { ...HELICOPTER_SHOT, notes: "" },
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
  { ...FALL_SHOT, id: "4A", notes: "" },
  { ...CORNER_SHOT, id: "5A", notes: "" },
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
  // The editor shows the field of the place search. This service on this computer finds no place.
  const search = createServer((_req, res) => {
    res.end(JSON.stringify({ type: "FeatureCollection", features: [] }));
  });
  await new Promise<void>((done) => search.listen(0, "127.0.0.1", done));
  const app = createApp({
    store,
    google: new GoogleTiles({}),
    pageDir: join(ROOT, "dist"),
    cesiumDir: join(ROOT, "node_modules/cesium/Build/Cesium"),
    localTilesDir: city,
    exportDir,
    places: new PlaceSearch(`http://127.0.0.1:${(search.address() as AddressInfo).port}/api`),
  });
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1.5 });
    page.on("pageerror", (error) => console.error(error.message));
    await page.goto(`http://127.0.0.1:${(app.address() as AddressInfo).port}`);
    await takePictures(page);
    const exportAll = async (): Promise<void> => {
      await page.getByRole("button", { name: "Export all shots" }).click();
      await page.locator(".result", { hasText: "files saved" }).waitFor({ timeout: 90_000 });
    };
    await exportAll();
    for (const [from, to] of [
      ["2A_pov.jpg", "export-city.jpg"],
      ["2A_start_guide.jpg", "export-guide.jpg"],
      ["3A_start_guide.jpg", "ships.jpg"],
      ["1A_start_guide.jpg", "frame-a.jpg"],
      ["1A_end_guide.jpg", "frame-b.jpg"],
      ["1A_shot.json", "example-shot.json"],
    ] as const)
      await copyFile(join(exportDir, from), join(ASSETS, to));
    await openShot(page, "2A");
    await page.getByRole("button", { name: "9:16", exact: true }).click();
    await page.getByRole("button", { name: "Export shot", exact: true }).click();
    await page.locator(".result", { hasText: "2A" }).waitFor({ timeout: 60_000 });
    await page.locator(".result", { hasText: "files saved" }).waitFor({ timeout: 60_000 });
    await copyFile(join(exportDir, "2A_start_guide.jpg"), join(ASSETS, "frame-9x16.jpg"));
  } finally {
    await browser.close();
    app.closeAllConnections();
    app.close();
    search.closeAllConnections();
    search.close();
    await rm(dir, { recursive: true });
  }
}

async function openShot(page: Page, id: string): Promise<void> {
  await page.locator(".current").click();
  await page.locator(".shots button", { hasText: id }).first().click();
  await page.waitForTimeout(900);
  await page.locator(".tiles", { hasText: "City loaded" }).waitFor();
  await page.mouse.move(900, 500);
}

async function takePictures(page: Page): Promise<void> {
  const open = (id: string) => openShot(page, id);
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
  await open("5A");
  await page.getByRole("slider", { name: "Time" }).fill("0.41");
  await take("path.png");
}

await main();
