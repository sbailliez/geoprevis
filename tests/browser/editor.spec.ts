import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { editObject, editShot, readSurface, renderShots } from "../../server/agentCommands.ts";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { PlaceSearch } from "../../server/placeSearch.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { addObject } from "../../src/core/addObject.ts";
import { projectPoint } from "../../src/core/camera.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { moveBy, seaLevelM, toEarthCentered } from "../../src/core/geo.ts";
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

/** A search service on this computer. It knows the tower of the small city. */
interface SearchService {
  url: string;
  requests: string[];
  status: number;
}

const test = base.extend<{ store: ProjectStore; service: SearchService; editor: Page }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the fixtures from this pattern.
  service: async ({}, use) => {
    const service: SearchService = { url: "", requests: [], status: 200 };
    const server = createServer((req, res) => {
      service.requests.push(req.url ?? "");
      const tower = {
        properties: { name: "<b>Tower</b>", city: "New York", type: "house" },
        geometry: { type: "Point", coordinates: [CITY.lon, moveBy(CITY, 200, 0).lat] },
      };
      const features = req.url?.includes("q=Tower") ? [tower] : [];
      res.writeHead(service.status).end(JSON.stringify({ type: "FeatureCollection", features }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    service.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    await use(service);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the fixtures from this pattern.
  store: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), "geoprevis-browser-"));
    const store = new ProjectStore(join(dir, "project"));
    await store.create(demo());
    await use(store);
  },
  editor: async ({ page, store, service }, use) => {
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
      places: new PlaceSearch(service.url),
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
  const load = async (name: string) => (await readFile(join(dir, name))).toString("base64");
  const images = [await load("1B_pov.jpg"), await load("1B_start_guide.jpg"), await load("1B_end_pov.jpg")];
  const result = await editor.evaluate(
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
        for (let i = 0; i < 1920 * 1080; i++) {
          if (Math.abs((pixels[a]?.data[i * 4] ?? 0) - (pixels[b]?.data[i * 4] ?? 0)) < 40) continue;
          count += 1;
          const x = ((i % 1920) / 1920) * 100;
          const y = (Math.floor(i / 1920) / 1080) * 100;
          const margin = 1;
          if (
            Math.abs(x - at.xPercent) < at.widthPercent / 2 + margin &&
            Math.abs(y - at.yPercent) < at.heightPercent / 2 + margin
          )
            inside += 1;
        }
        return { count, inside };
      };
      return { sizes: pixels.map((p) => [p.width, p.height]), object: changes(0, 1), camera: changes(0, 2) };
    },
    [images, frame] as const,
  );
  expect(result.sizes).toEqual(images.map(() => [1920, 1080]));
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

/** `object` is the position where placeOnGround puts an object. */
async function canvasPoints(page: Page) {
  const box = await page.locator("#frame canvas").boundingBox();
  if (!box) throw new Error("no canvas");
  const at = (x: number, y: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  return { object: at(0.5, 0.7), at };
}
/** Puts a car on the ground and waits until it is saved. */
async function placeCar(page: Page, store: ProjectStore) {
  await placeOnGround(page, "Car, sedan");
  await expect.poll(async () => (await saved(page, store)).shots[0]?.objects.length).toBe(1);
  return (await store.read()).project.shots[0]?.objects[0];
}
const cursor = (page: Page) => page.locator("#frame canvas").evaluate((canvas) => canvas.style.cursor);

test("drags an object on the ground in one undo step", async ({ editor, store }) => {
  const first = await placeCar(editor, store);
  const { object, at } = await canvasPoints(editor);
  const puts: string[] = [];
  editor.on("request", (request) => request.method() === "PUT" && puts.push(request.url()));
  await editor.mouse.move(object.x + 2, object.y - 3);
  await expect.poll(() => cursor(editor)).toBe("grab");
  await editor.mouse.down();
  const target = at(0.3, 0.6);
  await editor.mouse.move(target.x + 2, target.y - 3, { steps: 20 });
  // A slow drag is also one step.
  await editor.waitForTimeout(600);
  await editor.mouse.move(target.x + 2, target.y - 3);
  expect(puts).toEqual([]);
  await editor.mouse.up();
  await expect.poll(() => puts.length).toBe(1);
  const moved = (await saved(editor, store)).shots[0]?.objects[0];
  expect(moved?.start.lon).toBeLessThan(CITY.lon - 0.00005);
  expect(moved?.start.lat).toBeGreaterThan((first?.start.lat ?? 0) + 0.00005);
  expect(moved?.start.heightM).toBeCloseTo(CITY.heightM, 1);
  // The base of the object is where the pointer shows.
  await expect(editor.locator(".readout")).toContainText(/.*: x (29|30|31) %/);
  await expect(editor.locator(".readout")).toContainText("on the surface");
  await expect(editor.locator(".readout")).not.toContainText("not the saved camera");
  await press(editor, "Undo");
  await expect.poll(async () => (await saved(editor, store)).shots[0]?.objects[0]).toEqual(first);
  await press(editor, "Undo");
  await expect.poll(async () => (await saved(editor, store)).shots[0]?.objects).toEqual([]);
});

test("stops a drag with Escape, and keeps an object at the foot of a wall", async ({ editor, store }) => {
  const before = await placeCar(editor, store);
  const { object, at } = await canvasPoints(editor);
  await editor.mouse.move(object.x, object.y - 3);
  await editor.mouse.down();
  await editor.mouse.move(at(0.2, 0.7).x, object.y, { steps: 5 });
  await expect(editor.locator(".readout")).toContainText(/.*: x (19|20|21) %/);
  await editor.keyboard.press("Escape");
  await expect(editor.locator(".readout")).toContainText(/.*: x (49|50|51) %/);
  // The button is still down. This must not move the object or the camera.
  await editor.mouse.move(object.x + 200, object.y, { steps: 5 });
  await editor.mouse.up();
  await expect(editor.locator(".readout")).toContainText("heading 0.0°");
  expect((await saved(editor, store)).shots[0]?.objects[0]).toEqual(before);

  // The tower is before the camera, and its wall is at the center of the picture.
  await editor.mouse.move(object.x, object.y - 3);
  await editor.mouse.down();
  await editor.mouse.move(at(0.5, 0.2).x, at(0.5, 0.2).y, { steps: 8 });
  await editor.mouse.up();
  await expect
    .poll(async () => (await saved(editor, store)).shots[0]?.objects[0]?.start.lat)
    .toBeGreaterThan(CITY.lat + 0.0015);
  expect((await saved(editor, store)).shots[0]?.objects[0]?.start.heightM).toBeCloseTo(CITY.heightM, 1);
});

test("turns the camera with a drag on the city, and changes a height with Shift", async ({
  editor,
  store,
}) => {
  const before = await placeCar(editor, store);
  const { object, at } = await canvasPoints(editor);
  await editor.mouse.move(object.x, object.y - 3);
  await editor.keyboard.down("Shift");
  await editor.mouse.down();
  await editor.mouse.move(object.x, object.y - 60, { steps: 5 });
  await editor.mouse.up();
  await editor.keyboard.up("Shift");
  await expect
    .poll(async () => (await saved(editor, store)).shots[0]?.objects[0]?.start.heightM)
    .toBeGreaterThan(CITY.heightM + 3);
  const lifted = (await saved(editor, store)).shots[0]?.objects[0];
  expect(lifted?.start).toEqual({ ...before?.start, heightM: lifted?.start.heightM });

  const city = at(0.2, 0.8);
  await editor.mouse.move(city.x, city.y);
  await expect.poll(() => cursor(editor)).toBe("");
  await editor.mouse.down();
  await editor.mouse.move(city.x + 100, city.y, { steps: 5 });
  await editor.mouse.up();
  await expect(editor.locator(".readout")).toContainText("heading 25.0°");
  expect((await saved(editor, store)).shots[0]?.objects[0]).toEqual(lifted);
});

test("moves the end of a movement with a drag of its weak copy", async ({ editor, store }) => {
  await placeCar(editor, store);
  await press(editor, "Moves");
  // The timeline appears and moves the picture.
  await expect(editor.locator(".timeline")).toBeVisible();
  const { object, at } = await canvasPoints(editor);
  await editor.mouse.move(object.x, object.y - 3);
  await editor.mouse.down();
  await editor.mouse.move(at(0.75, 0.7).x, object.y - 3, { steps: 8 });
  await editor.mouse.up();
  await expect(editor.locator(".editor")).toContainText("Position at B");
  const ends = async () => (await saved(editor, store)).shots[0]?.objects[0];
  await expect.poll(async () => (await ends())?.end?.lon).toBeGreaterThan(CITY.lon + 0.0001);
  const first = await ends();
  await press(editor, "Go to A");
  await editor.mouse.move(at(0.75, 0.7).x, object.y - 4);
  await expect.poll(() => cursor(editor)).toBe("grab");
  await editor.mouse.down();
  await editor.mouse.move(at(0.65, 0.7).x, object.y - 4, { steps: 8 });
  await editor.mouse.up();
  await expect(editor.locator(".editor")).toContainText("Position at B");
  await expect.poll(async () => (await ends())?.end?.lon).toBeLessThan((first?.end?.lon ?? 0) - 0.00005);
  expect((await ends())?.start).toEqual(first?.start);
});

test("takes a small object far away, but not an object behind a building", async ({ editor, store }) => {
  const { project, revision } = await store.read();
  const next = structuredClone(project);
  const [shot] = next.shots;
  const person = allDefinitions(next).get("human");
  if (!shot || !person) throw new Error("no shot or no type");
  const put = (north: number, east: number) =>
    addObject(shot, person, { ...moveBy(CITY, north, east), heightM: CITY.heightM, yaw: 0 }).start;
  const visible = put(300, 60);
  const hidden = put(300, 0);
  await store.write(next, revision);
  await expect(editor.locator(".objects li")).toHaveCount(2);
  const { at } = await canvasPoints(editor);
  const spot = (place: typeof visible, aside: number) => {
    const point = projectPoint(camera, toEarthCentered({ ...place, heightM: place.heightM + 1 }));
    const { x, y } = at(point?.x ?? 0, point?.y ?? 0);
    return { x: x + aside, y };
  };
  for (const aside of [2, -2]) {
    const { x, y } = spot(visible, aside);
    await editor.mouse.move(x + 60, y);
    await expect.poll(() => cursor(editor)).toBe("");
    await editor.mouse.move(x, y);
    await expect.poll(() => cursor(editor), `${aside} px`).toBe("grab");
  }
  const { x, y } = spot(hidden, 0);
  await editor.mouse.move(x, y);
  await expect.poll(() => cursor(editor)).toBe("");
  await editor.mouse.down();
  await editor.mouse.move(x + 100, y, { steps: 5 });
  await editor.mouse.up();
  await expect(editor.locator(".readout")).toContainText("heading 25.0°");
});

test("finds a place and moves only the camera on the screen", async ({ editor, store, service }) => {
  const before = (await store.read()).project;
  const field = editor.getByRole("searchbox", { name: "Find a place" });
  await field.pressSequentially("Tower");
  await editor.waitForTimeout(300);
  expect(service.requests).toEqual([]);
  await field.press("Enter");
  const result = editor.getByRole("button", { name: "<b>Tower</b>, New York" });
  await expect(result).toBeFocused();
  await expect(editor.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  expect(service.requests).toEqual(["/api?q=Tower&limit=5&lat=40.7&lon=-74.0"]);
  await editor.keyboard.press("Enter");
  // The roof is 100 m above the ground. The camera goes 60 m above the roof and looks down at it.
  await expect(editor.locator(".readout")).toContainText("pitch -40.0°");
  await expect(editor.locator(".readout")).toContainText("The view is not the saved camera");
  const height = editor.getByRole("spinbutton", { name: "Camera height, ft above sea" });
  const feet = (CITY.heightM + 160 - seaLevelM(CITY)) / 0.3048;
  expect(Math.abs(Number(await height.inputValue()) - feet)).toBeLessThan(2);
  expect((await store.read()).project).toEqual(before);
  await expect(editor.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("goes to coordinates without a search, and tells why a search fails", async ({ editor, service }) => {
  const field = editor.getByRole("searchbox", { name: "Find a place" });
  await field.fill("40.7010, -74.0010");
  await field.press("Enter");
  await expect(editor.locator(".readout")).toContainText("-74.001000");
  await field.fill("400, 1");
  await field.press("Enter");
  await expect(editor.locator(".places")).toContainText("The latitude is from -90 to 90");
  expect(service.requests).toEqual([]);
  await field.fill("Nothing");
  await field.press("Enter");
  await expect(editor.locator(".places")).toContainText("No place has this name or address");
  service.status = 429;
  await field.fill("Tower");
  await field.press("Enter");
  await expect(editor.locator(".places")).toContainText("refuses more searches now");
});
