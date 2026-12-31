import { mkdir, mkdtemp } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { emptyProject, type Project } from "../../src/core/model.ts";
import { CITY, writeCity } from "../fixtures/city.ts";

const root = join(import.meta.dirname, "..", "..");
const camera = { lat: CITY.lat, lon: CITY.lon, heightM: 40, heading: 0, pitch: -20, lensMm: 24 };

function demo(): Project {
  const project = emptyProject("Demo");
  const shot = { notes: "", clipSeconds: 4, cameraStart: camera, objects: [] };
  project.shots.push({ ...shot, id: "1A", name: "First" });
  project.shots.push({
    ...shot,
    id: "1B",
    name: "Second",
    cameraEnd: { ...camera, heightM: 60, lensMm: 50 },
  });
  return project;
}

const test = base.extend<{ store: ProjectStore; editor: Page }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the fixtures from this pattern.
  store: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), "geoprevis-browser-"));
    const store = new ProjectStore(join(dir, "project"));
    await store.create(demo());
    await use(store);
  },
  editor: async ({ page, store }, use) => {
    const city = join(store.dir, "..", "city");
    await mkdir(city);
    await writeCity(city);
    const app = createApp({
      store,
      google: new GoogleTiles({}),
      pageDir: join(root, "dist"),
      cesiumDir: join(root, "node_modules/cesium/Build/Cesium"),
      localTilesDir: city,
    });
    await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("dialog", (dialog) => {
      problems.push(dialog.message());
      void dialog.accept();
    });
    await page.goto(`http://127.0.0.1:${(app.address() as AddressInfo).port}`);
    await expect(page.locator(".tiles")).toContainText("City loaded");
    await use(page);
    expect(problems).toEqual([]);
    app.closeAllConnections();
    await new Promise((resolve) => app.close(resolve));
  },
});

const saved = async (page: Page, store: ProjectStore): Promise<Project> => {
  await expect(page.locator(".save")).toHaveText("Saved");
  return (await store.read()).project;
};
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

async function placeOnGround(page: Page, name: string): Promise<void> {
  await press(page, `+ ${name}`);
  const box = await page.locator("#frame canvas").boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.7);
}

test("puts a person on the ground and saves it", async ({ editor, store }) => {
  await placeOnGround(editor, "Person, 6 ft");
  await expect(editor.locator(".readout")).toContainText("Person, 6 ft: on the surface");
  const object = (await saved(editor, store)).shots[0]?.objects[0];
  expect(object?.start.heightM).toBeCloseTo(CITY.heightM, 0);
  expect(object?.start.lat).toBeGreaterThan(CITY.lat);
  await editor.reload();
  await expect(editor.locator(".objects")).toContainText("Person, 6 ft");
});

test("drops an object with gravity to the ground", async ({ editor, store }) => {
  await placeOnGround(editor, "Person, 6 ft");
  const height = editor.getByRole("spinbutton", { name: "Height, ft above sea" }).nth(1);
  const ground = Number(await height.inputValue());
  await height.fill(`${ground + 60}`);
  await height.press("Tab");
  await expect(editor.locator(".readout")).toContainText("ft above the surface");
  await press(editor, "fall");
  await expect(editor.locator(".readout")).toContainText(
    /falls (59|60|61) ft in 1\.9 s, impact at 4\d\.\d mph/,
  );
  const object = (await saved(editor, store)).shots[0]?.objects[0];
  expect(object?.motion).toBe("fall");
  expect(object?.end?.heightM).toBeCloseTo(CITY.heightM, 0);
});

test("keeps the frame at 16:9 and shows the end camera", async ({ editor }) => {
  await editor.locator(".shots button", { hasText: "1B" }).click();
  await press(editor, "Go to B");
  await expect(editor.locator(".readout")).toContainText("1B · 50 mm");
  const box = await editor.locator("#frame canvas").boundingBox();
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(16 / 9, 1);
});

test("shows a conflict when the file changed", async ({ editor, store }) => {
  const { revision } = await store.read();
  await store.write(emptyProject("Other"), revision);
  await press(editor, "Set B");
  await expect(editor.locator(".save")).toContainText("Not saved: Another window");
  expect((await store.read()).project.name).toBe("Other");
});
