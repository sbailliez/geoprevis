import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { editObject, editShot, readSurface, renderShots } from "../../server/agentCommands.ts";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { addObject } from "../../src/core/addObject.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { moveBy } from "../../src/core/geo.ts";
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
      exportDir: join(store.dir, "exports"),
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

async function openShot(page: Page, id: string): Promise<void> {
  await page.locator(".current").click();
  await page.locator(".shots button", { hasText: id }).click();
}

async function placeOnGround(page: Page, name: string): Promise<void> {
  await press(page, "+ Add object");
  await page.getByRole("searchbox", { name: "Find an object type" }).fill(name);
  await press(page, `Add ${name}`);
  await expect(page.locator(".placing")).toContainText(name);
  const box = await page.locator("#frame canvas").boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.7);
}

interface FrameBox {
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
}

/** Compares image 1 and image 2 with image 0. It gives the changed pixels, and the box around them in percent. */
async function compareImages(page: Page, dir: string, names: string[], frame: FrameBox) {
  const images = await Promise.all(names.map((name) => readFile(join(dir, name), "base64")));
  return page.evaluate(
    async ([sources, at]) => {
      const pixels = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/jpeg;base64,${source}`;
          await image.decode();
          const { naturalWidth: width, naturalHeight: height } = image;
          const context = new OffscreenCanvas(width, height).getContext("2d");
          context?.drawImage(image, 0, 0);
          return { width, height, data: context?.getImageData(0, 0, width, height).data ?? [] };
        }),
      );
      const changes = (a: number, b: number) => {
        let [count, inside] = [0, 0];
        let [left, right, top, bottom] = [100, 0, 100, 0];
        const { width = 0, height = 0 } = pixels[a] ?? {};
        for (let i = 0; i < width * height; i++) {
          if (Math.abs((pixels[a]?.data[i * 4] ?? 0) - (pixels[b]?.data[i * 4] ?? 0)) < 40) continue;
          count += 1;
          const x = ((i % width) / width) * 100;
          const y = (Math.floor(i / width) / height) * 100;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
          const margin = 1;
          if (
            Math.abs(x - at.xPercent) < at.widthPercent / 2 + margin &&
            Math.abs(y - at.yPercent) < at.heightPercent / 2 + margin
          )
            inside += 1;
        }
        return { count, inside, box: [left, right, top, bottom] };
      };
      return { sizes: pixels.map((p) => [p.width, p.height]), object: changes(0, 1), camera: changes(0, 2) };
    },
    [images, frame] as const,
  );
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
  const height = editor.getByRole("spinbutton", { name: "Object height, ft above sea" });
  const ground = Number(await height.inputValue());
  await height.fill(`${ground + 60}`);
  await height.press("Tab");
  await expect(editor.locator(".readout")).toContainText("ft above the surface");
  await press(editor, "Falls");
  await expect(editor.locator(".readout")).toContainText(
    /falls (59|60|61) ft in 1\.9 s, impact at 4\d\.\d mph/,
  );
  const object = (await saved(editor, store)).shots[0]?.objects[0];
  expect(object?.motion).toBe("fall");
  expect(object?.end?.heightM).toBeCloseTo(CITY.heightM, 0);
});

test("keeps the frame at 16:9 and shows the end camera", async ({ editor }) => {
  await openShot(editor, "1B");
  await press(editor, "Go to B");
  await expect(editor.locator(".readout")).toContainText("1B · 50 mm");
  const box = await editor.locator("#frame canvas").boundingBox();
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(16 / 9, 1);
});

test("changes the frame of the project, and undo takes it back", async ({ editor, store }) => {
  const canvas = editor.locator("#frame canvas");
  const shape = async () => {
    const box = await canvas.boundingBox();
    return (box?.width ?? 0) / (box?.height ?? 1);
  };
  const before = JSON.stringify((await store.read()).project);
  for (const [name, aspect] of [
    ["9:16", 9 / 16],
    ["2.39:1", 2.39],
  ] as const) {
    await press(editor, name);
    await expect.poll(shape).toBeCloseTo(aspect, 1);
    await expect(editor.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await saved(editor, store)).frame).toBe(name);
    const [stage, box] = [await editor.locator("#stage").boundingBox(), await canvas.boundingBox()];
    expect(box?.height).toBeLessThanOrEqual(stage?.height ?? 0);
    expect(box?.width).toBeLessThanOrEqual(stage?.width ?? 0);
    await press(editor, "Undo");
    await expect.poll(shape).toBeCloseTo(16 / 9, 1);
    await expect.poll(async () => JSON.stringify((await store.read()).project)).toBe(before);
  }
});

for (const [format, width, height] of [
  ["9:16", 1080, 1920],
  ["2.39:1", 1920, 804],
] as const) {
  test(`exports ${format} pictures that agree with the data`, async ({ editor, store }) => {
    const limit = { timeout: process.env.CI || process.env.SOFTWARE_GL ? 200_000 : 10_000 };
    test.setTimeout(3 * limit.timeout);
    const { project, revision } = await store.read();
    const bus = allDefinitions(project).get("bus");
    const shot = project.shots[0];
    if (!shot || !bus) throw new Error("no shot or no type");
    // The bus is to the right of the center and above it, so a wrong angle of view moves it.
    const { lat, lon } = moveBy(camera, 60, 14);
    addObject(shot, bus, { lat, lon, heightM: 27, yaw: 90 });
    await store.write({ ...project, frame: format }, revision);
    await expect(editor.locator(".objects")).toContainText(bus.name);
    await expect(editor.getByRole("button", { name: format, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const canvas = editor.locator("#frame canvas");
    const before = await canvas.boundingBox();
    await press(editor, "Export shot");
    await expect(editor.locator(".result")).toContainText("3 files saved", limit);
    const dir = join(store.dir, "exports");
    const data = JSON.parse(await readFile(join(dir, "1A_shot.json"), "utf8"));
    expect(data.image).toMatchObject({ widthPx: width, heightPx: height });
    const { frame } = data.moments[0].objects[0];
    expect(frame.xPercent).toBeGreaterThan(60);
    expect(frame.yPercent).toBeLessThan(45);
    const names = ["1A_pov.jpg", "1A_start_guide.jpg"];
    const { sizes, object } = await compareImages(editor, dir, names, frame);
    expect(sizes).toEqual(names.map(() => [width, height]));
    expect(object.inside / object.count).toBeGreaterThan(0.999);
    const [left = 0, right = 0, top = 0, bottom = 0] = object.box;
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
    expect(Math.abs(middle.x - frame.xPercent)).toBeLessThan(0.5);
    expect(Math.abs(middle.y - frame.yPercent)).toBeLessThan(0.5);
    expect(Math.abs(right - left - frame.widthPercent)).toBeLessThan(1);
    expect(await canvas.boundingBox()).toEqual(before);

    // After a failure, the editor shows its own view again.
    await editor.route("**/api/export/**", (route) =>
      route.fulfill({ status: 500, json: { error: "full" } }),
    );
    await press(editor, "Export shot");
    await expect(editor.locator(".result")).toContainText("1A: full", limit);
    expect(await canvas.boundingBox()).toEqual(before);
  });
}

test("moves an object to the east, then goes back with undo", async ({ editor, store }) => {
  await placeOnGround(editor, "Person, 6 ft");
  await expect.poll(async () => (await saved(editor, store)).shots[0]?.objects.length).toBe(1);
  const first = (await store.read()).project.shots[0]?.objects[0];
  await press(editor, "10 m");
  // The camera looks to the north, so the north is at the top of the compass.
  const top = async (name: string) =>
    (await editor.getByRole("button", { name: `Move the object ${name}`, exact: true }).boundingBox())?.y ??
    0;
  expect(await top("north")).toBeLessThan((await top("east")) - 20);
  await press(editor, "Move the object east");
  await expect
    .poll(async () => (await saved(editor, store)).shots[0]?.objects[0]?.start.lon)
    .toBeGreaterThan((first?.start.lon ?? 0) + 0.0001);
  await press(editor, "Undo");
  await expect.poll(async () => (await saved(editor, store)).shots[0]?.objects[0]).toEqual(first);
  await editor.keyboard.press("ControlOrMeta+Shift+KeyZ");
  await expect
    .poll(async () => (await saved(editor, store)).shots[0]?.objects[0]?.start.lon)
    .toBeGreaterThan((first?.start.lon ?? 0) + 0.0001);
});

test("makes a shot without a dialog and refuses a number that exists", async ({ editor, store }) => {
  await editor.locator(".current").click();
  await editor.getByLabel("Number").fill("1A");
  await press(editor, "Make the shot");
  await expect(editor.getByRole("alert").filter({ visible: true })).toContainText("Shot 1A exists");
  await editor.getByLabel("Number").fill("1C");
  await press(editor, "Make the shot");
  await expect(editor.locator(".current")).toContainText("1C");
  await expect
    .poll(async () => (await saved(editor, store)).shots.map((s) => s.id))
    .toEqual(["1A", "1B", "1C"]);
});

test("shows a conflict when the file changed", async ({ editor, store }) => {
  // Without this, the editor shows the other project before the click.
  await editor.route("**/api/project", (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue(),
  );
  const { revision } = await store.read();
  await store.write(emptyProject("Other"), revision);
  await press(editor, "Save view to B");
  await expect(editor.locator(".save")).toContainText("Not saved: Another window");
  expect((await store.read()).project.name).toBe("Other");
});

test("shows the change of another program, and undo takes it back", async ({ editor, store }) => {
  const { project, revision } = await store.read();
  const next = structuredClone(project);
  const person = allDefinitions(next).get("human");
  if (!next.shots[1] || !person) throw new Error("no shot or no type");
  addObject(next.shots[1], person, { lat: CITY.lat, lon: CITY.lon, heightM: 10, yaw: 0 });
  await store.write(next, revision);
  await expect(editor.locator(".current")).toContainText("1B");
  await expect(editor.locator(".objects")).toContainText("Person, 6 ft");
  await expect(editor.locator(".save")).toHaveText("Saved");
  expect((await store.read()).project).toEqual(next);
  await press(editor, "Undo");
  await expect.poll(async () => (await store.read()).project).toEqual(project);
});

test("finds the surface and exports without a window", async ({ store }) => {
  test.setTimeout(process.env.CI || process.env.SOFTWARE_GL ? 300_000 : 60_000);
  const city = join(store.dir, "..", "city");
  await mkdir(city);
  await writeCity(city);
  const exportDir = join(store.dir, "exports");
  const folders = { localTilesDir: city, exportDir };
  await editShot(store, folders, "1C", {
    camera: `${CITY.lat},${CITY.lon},surface+2`,
    end: "10,0,surface+3",
  });
  const moving = (await store.read()).project.shots[2];
  expect(moving?.cameraStart.heightM).toBeCloseTo(CITY.heightM + 2, 1);
  expect(moving?.cameraEnd?.heightM).toBeCloseTo(CITY.heightM + 3, 1);
  await editObject(store, folders, "1B", "sedan", { at: "60,0,surface", speed: "20mph", direction: "right" });
  await editObject(store, folders, "1B", "human", { at: "200,0,surface", motion: "fall" });
  const [car, person] = (await store.read()).project.shots[1]?.objects ?? [];
  expect(car?.start.heightM).toBeCloseTo(CITY.heightM, 1);
  expect(car?.end?.heightM).toBeCloseTo(CITY.heightM, 1);
  // The tower is there, and its roof is the highest surface.
  expect(person?.start.heightM).toBeCloseTo(CITY.heightM + 100, 1);
  const heights = JSON.parse(await readSurface(store, folders, "1B", ["60,0", "200,0"], { json: true }));
  expect(heights[1].aboveSeaLevelM - heights[0].aboveSeaLevelM).toBeCloseTo(100, 1);
  const { text, problems } = await renderShots(store, folders, { shot: ["1B"], json: true });
  expect(problems).toBe(0);
  expect(JSON.parse(text)).toMatchObject({ city: "local", problems: [] });
  expect((await readdir(exportDir)).length).toBe(5);
  const preview = { ...folders, exportDir: join(store.dir, "preview") };
  await renderShots(store, preview, { shot: ["1B"], "no-city": true });
  expect((await readdir(preview.exportDir)).sort()).toEqual([
    "1B_end_guide.jpg",
    "1B_shot.json",
    "1B_start_guide.jpg",
  ]);
});

test("exports complete images and the data, then shows the view again", async ({ editor, store }) => {
  // Without a graphics card, each picture of the export size takes some seconds.
  const limit = { timeout: process.env.CI || process.env.SOFTWARE_GL ? 200_000 : 10_000 };
  test.setTimeout(3 * limit.timeout);
  await openShot(editor, "1B");
  await placeOnGround(editor, "Person, 6 ft");
  await saved(editor, store);
  const canvas = editor.locator("#frame canvas");
  const before = await canvas.boundingBox();
  await press(editor, "Export shot");
  await expect(editor.locator(".result")).toContainText("5 files saved", limit);
  const dir = join(store.dir, "exports");
  expect((await readdir(dir)).sort()).toEqual([
    "1B_end_guide.jpg",
    "1B_end_pov.jpg",
    "1B_pov.jpg",
    "1B_shot.json",
    "1B_start_guide.jpg",
  ]);

  const data = JSON.parse(await readFile(join(dir, "1B_shot.json"), "utf8"));
  const { frame } = data.moments[0].objects[0];
  expect(frame.visible).toBe(true);
  const names = ["1B_pov.jpg", "1B_start_guide.jpg", "1B_end_pov.jpg"];
  const result = await compareImages(editor, dir, names, frame);
  expect(result.sizes).toEqual(names.map(() => [1920, 1080]));
  // The guide differs from the city image only at the position that the data gives.
  expect(result.object.count).toBeGreaterThan(50);
  expect(result.object.inside / result.object.count).toBeGreaterThan(0.95);
  expect(result.camera.count).toBeGreaterThan(5000);
  expect(await canvas.boundingBox()).toEqual(before);
  await expect(editor.locator(".tiles")).toContainText("City loaded");

  // An export immediately after a click on a shot must not stop the camera on its way.
  await openShot(editor, "1A");
  await press(editor, "Export shot");
  await expect(editor.locator(".result")).toContainText("2 files saved", limit);
  await expect(editor.locator(".readout")).toContainText("1A · 24 mm");
  await expect(editor.locator(".readout")).not.toContainText("not the saved camera");
});
