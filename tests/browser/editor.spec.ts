import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { editObject, editShot, readSurface, renderShots } from "../../server/agentCommands.ts";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { areaAround } from "../../server/openCity/area.ts";
import { makeCity } from "../../server/openCity/city.ts";
import { OVERPASS_URL } from "../../server/openCity/osm.ts";
import { PlaceSearch } from "../../server/placeSearch.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { addObject } from "../../src/core/addObject.ts";
import { projectPoint } from "../../src/core/camera.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { distanceM, moveBy, seaLevelM, toEarthCentered } from "../../src/core/geo.ts";
import { emptyProject, type Project } from "../../src/core/model.ts";
import { pathLengthM } from "../../src/core/path.ts";
import { CITY, writeCity } from "../fixtures/city.ts";
import { building, fakeNet, GROUND_M } from "../fixtures/openMap.ts";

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

test("makes a point on a path, moves it, and goes back with undo", async ({ editor, store }) => {
  const object = async () => (await saved(editor, store)).shots[0]?.objects[0];
  await placeOnGround(editor, "Person, 6 ft");
  await expect(editor.getByRole("button", { name: "+ Add point" })).toBeHidden();
  await press(editor, "Moves");
  await press(editor, "10 m");
  await press(editor, "Move the object east");
  await press(editor, "+ Add point");
  await expect(editor.locator(".editor")).toContainText("Position of point 1");
  await press(editor, "Move the object north");
  await expect
    .poll(async () => {
      const made = await object();
      return (made?.via?.[0]?.lat ?? 0) - (made?.start.lat ?? 0);
    })
    .toBeGreaterThan(0.00005);
  const made = await object();
  const point = made?.via?.[0];
  expect(point?.lon).toBeCloseTo(((made?.start.lon ?? 0) + (made?.end?.lon ?? 0)) / 2, 6);
  // The line is longer than 10 m, because it goes through the point.
  await expect(editor.locator(".readout")).toContainText("Person, 6 ft: 23 m at");

  await editor.getByLabel("Speed of the object").selectOption("Starts slowly");
  await expect(editor.locator(".readout")).toContainText("accelerates with");
  await expect.poll(async () => (await object())?.easing).toBe("start");

  // The point stays when A moves.
  await press(editor, "Go to A");
  await press(editor, "Move the object west");
  await expect.poll(async () => (await object())?.start.lon).toBeLessThan((made?.start.lon ?? 0) - 0.00005);
  expect((await object())?.via).toEqual([point]);

  await press(editor, "Go to point 1");
  await press(editor, "Remove point");
  await expect.poll(async () => (await object())?.via).toBeUndefined();
  await press(editor, "Undo");
  await expect.poll(async () => (await object())?.via).toEqual([point]);
  await expect(editor.getByRole("button", { name: "Go to point 1" })).toBeVisible();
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

test("renames a shot and keeps it selected", async ({ editor, store }) => {
  const ids = async () => (await saved(editor, store)).shots.map((s) => s.id);
  await openShot(editor, "1B");
  await editor.locator(".current").click();
  await press(editor, "Change shot 1B");
  const number = editor.getByLabel("Number");
  await expect(number).toBeFocused();
  for (const [value, message] of [
    ["1A", "Shot 1A exists"],
    ["1a", "use the same files"],
    ["1 B", "letters, digits"],
  ] as const) {
    await number.fill(value);
    await number.press("Enter");
    await expect(editor.getByRole("alert").filter({ visible: true })).toContainText(message);
  }
  expect(await ids()).toEqual(["1A", "1B"]);
  await number.press("Escape");
  await expect(number).toHaveValue("1B");
  await number.fill("9");
  await number.press("Enter");
  await expect(editor.locator(".shots [aria-current]")).toHaveText("9A→BSecond");
  await expect.poll(ids).toEqual(["1A", "9"]);
  // A click on a row also saves the text in the field, and the click is not lost.
  const description = editor.getByLabel("Description");
  await description.fill("");
  await description.press("Enter");
  await expect(description).toHaveValue("9");
  await description.fill("Night");
  await editor.locator(".shots button", { hasText: "First" }).click();
  await expect(editor.locator(".current")).toContainText("1AFirst");
  await expect.poll(async () => (await saved(editor, store)).shots[1]?.name).toBe("Night");
  await expect
    .poll(async () => {
      await editor.keyboard.press("ControlOrMeta+KeyZ");
      return editor.locator(".current").textContent();
    })
    .toContain("1BSecond");
  await expect.poll(ids).toEqual(["1A", "1B"]);
});

test("copies, sorts and removes shots with the keyboard, also the last one", async ({ editor, store }) => {
  const ids = async () => (await saved(editor, store)).shots.map((s) => s.id);
  const key = async (name: string) => {
    await editor.getByRole("button", { name, exact: true }).focus();
    await editor.keyboard.press("Enter");
  };
  await editor.locator(".current").click();
  await key("Change shot 1A");
  await key("Copy");
  await expect(editor.getByLabel("Number")).toHaveValue("1C");
  await expect.poll(ids).toEqual(["1A", "1C", "1B"]);
  await key("Move up");
  await expect.poll(ids).toEqual(["1C", "1A", "1B"]);
  await expect(editor.getByRole("button", { name: "Move up" })).toBeFocused();
  await expect(editor.getByRole("button", { name: "Move up" })).toBeDisabled();
  await key("Sort by number");
  await expect.poll(ids).toEqual(["1A", "1B", "1C"]);
  // The filter hides 1B, so the shot moves past 1A.
  await editor.getByLabel("Find a shot").fill("First");
  await key("Move up");
  await expect.poll(ids).toEqual(["1C", "1A", "1B"]);
  await editor.getByLabel("Find a shot").fill("");

  await key("Remove");
  const message = editor.locator(".message");
  await expect(message).toContainText("Shot 1C is removed.");
  await expect(editor.locator(".shots [aria-current]")).toContainText("1A");
  await expect(message.getByRole("button", { name: "Undo" })).toBeFocused();
  await editor.keyboard.press("Enter");
  await expect(editor.locator(".shots [aria-current]")).toContainText("1C");
  await expect(editor.getByRole("button", { name: "Change shot 1C" })).toBeFocused();
  await expect(message.getByRole("button")).toBeHidden();
  for (const id of ["1C", "1A", "1B"]) {
    await key(`Change shot ${id}`);
    await key("Remove");
    await expect(message).toContainText(`Shot ${id} is removed.`);
  }
  await expect(editor.locator(".shots")).toContainText("This project has no shots.");
  await expect.poll(ids).toEqual([]);
  await editor.keyboard.press("Escape");
  await expect(editor.locator(".current")).toContainText("No shot");
  await expect(editor.getByRole("button", { name: "Export shot" })).toBeDisabled();
  await editor.locator(".current").click();
  await editor.getByLabel("Number").fill("5");
  await press(editor, "Make the shot");
  await expect.poll(ids).toEqual(["5"]);
});

/** Opens a project with the shots 1 to 5 and the fields of one shot. */
async function openFields(page: Page, store: ProjectStore, id: string): Promise<void> {
  const { project, revision } = await store.read();
  const shots = ["1", "2", "3", "4", "5"].map((n) => ({
    ...structuredClone(project.shots[0] as Project["shots"][number]),
    id: n,
    name: `Name ${n}`,
  }));
  await store.write({ ...project, shots }, revision);
  await page.reload();
  await expect(page.locator(".tiles")).toContainText("City loaded");
  await page.locator(".current").click();
  await press(page, `Change shot ${id}`);
}

/** Clicks before the page draws the next frame, as a fast hand does. */
async function clickBeforeFrame(page: Page, name: string | RegExp, clickCount = 1): Promise<void> {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  if (!box) throw new Error("no button");
  await page.evaluate(() => {
    const real = window.requestAnimationFrame;
    const held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => held.push(callback);
    Object.assign(window, {
      release() {
        window.requestAnimationFrame = real;
        for (const callback of held) real(callback);
      },
    });
  });
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount });
  await page.evaluate(() => (window as unknown as { release(): void }).release());
}

test("moves a shot to the correct place before the next frame", async ({ editor, store }) => {
  const ids = async () => (await saved(editor, store)).shots.map((s) => s.id).join();
  await openFields(editor, store, "3");
  await editor.getByLabel("Description").fill("Night");
  await clickBeforeFrame(editor, "Move down");
  await expect.poll(ids).toBe("1,2,4,3,5");
  await press(editor, "Change shot 1");
  await clickBeforeFrame(editor, "Move down", 2);
  await expect.poll(ids).toBe("2,4,1,3,5");
});

test("selects a shot with a new number before the next frame", async ({ editor, store }) => {
  await openFields(editor, store, "3");
  await editor.getByLabel("Number").fill("9");
  await clickBeforeFrame(editor, /^3 ?Name 3$/);
  await expect(editor.locator(".current")).toContainText("9Name 3");
  await editor.locator(".current").click();
  await press(editor, "Change shot 9");
  await editor.getByLabel("Number").fill("8");
  await clickBeforeFrame(editor, "Change shot 9");
  await expect(editor.locator(".shots [aria-current]")).toContainText("8Name 3");
});

test("keeps the open fields on their shot when another program changes the project", async ({
  editor,
  store,
}) => {
  const change = async (edit: (project: Project) => void) => {
    const project = await saved(editor, store);
    edit(project);
    await store.write(project, (await store.read()).revision);
  };
  const ids = async () => (await saved(editor, store)).shots.map((s) => s.id).join();
  const row = (id: string) => editor.locator(".shots li", { hasText: id });
  await openFields(editor, store, "3");
  const number = editor.getByLabel("Number");
  await number.fill("3");
  await change((p) => {
    if (p.shots[4]) p.shots[4].name = "New text";
  });
  await expect(row("New text")).toBeVisible();
  await number.pressSequentially("B");
  await number.press("Enter");
  await expect.poll(ids).toBe("1,2,3B,4,5");

  await change((p) => {
    if (p.shots[2]) p.shots[2].id = "7";
    if (p.shots[0]) p.shots[0].name = "Other text";
  });
  await expect(row("Other text")).toBeVisible();
  await expect(number).toHaveValue("7");

  await editor.getByLabel("Description").fill("For shot 7 only");
  await change((p) => {
    p.shots.splice(2, 1);
  });
  await expect(editor.locator(".message")).toContainText("Shot 7 is not in the project");
  await expect(editor.getByRole("button", { name: "Make the shot" })).toBeVisible();
  await expect.poll(ids).toBe("1,2,4,5");
  expect(JSON.stringify(await saved(editor, store))).not.toContain("For shot 7 only");

  // Without the fields, the editor goes to the shot that changes.
  await change((p) => {
    if (p.shots[0]) p.shots[0].name = "Last text";
  });
  await expect(editor.locator(".shots [aria-current]")).toContainText("Last text");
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
  await editObject(store, folders, "1B", "taxi", {
    at: "60,5,surface",
    via: ["80,5,surface"],
    speed: "25mph",
    direction: "right",
  });
  const taxi = (await store.read()).project.shots[1]?.objects[2];
  expect(taxi?.via?.[0]?.heightM).toBeCloseTo(CITY.heightM, 1);
  expect(taxi?.end?.heightM).toBeCloseTo(CITY.heightM, 1);
  expect(taxi && pathLengthM(taxi)).toBeCloseTo(25 * 0.44704 * 4, 1);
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

test("draws an open city at true heights and with its credits", async ({ store }) => {
  test.setTimeout(process.env.CI || process.env.SOFTWARE_GL ? 300_000 : 60_000);
  const { net } = fakeNet([building(1, [0, 200], 40, { height: "100" })]);
  const area = areaAround(`${CITY.lat},${CITY.lon}`, "400");
  const city = await makeCity(store.dir, area, net, OVERPASS_URL);
  const folders = { localTilesDir: city.folder, exportDir: join(store.dir, "exports") };
  const heights = JSON.parse(await readSurface(store, folders, "1B", ["60,0", "200,0"], { json: true }));
  expect(heights[0].aboveSeaLevelM).toBeCloseTo(GROUND_M, 1);
  expect(heights[1].aboveSeaLevelM).toBeCloseTo(GROUND_M + 100, 1);
  await expect(readSurface(store, folders, "1B", ["900,0"], {})).rejects.toThrow("not in the area");
  // The open city is not Google data, so the export measures what its buildings hide.
  const saved = await store.read();
  const bus = allDefinitions(saved.project).get("bus");
  const demoShot = saved.project.shots[0];
  if (!bus || !demoShot) throw new Error("no bus");
  for (const [north, east] of [
    [120, 0],
    [240, 0],
  ] as const) {
    const point = moveBy(CITY, north, east);
    addObject(demoShot, bus, { ...point, heightM: GROUND_M + seaLevelM(point), yaw: 90 });
  }
  await store.write(saved.project, saved.revision);
  const { text, problems } = await renderShots(store, folders, { shot: ["1A"], json: true });
  expect(problems).toBe(0);
  const measured = JSON.parse(text);
  expect(measured.visibilityNote).toBeUndefined();
  const [front, behind] = measured.visibility[0].objects;
  expect(front.visiblePercent).toBeGreaterThan(90);
  expect(behind.visiblePercent).toBe(0);
  expect(measured.warnings).toEqual([
    expect.stringContaining("1A: the camera sees past the edge"),
    expect.stringContaining("hides 100 %"),
  ]);
  const data = await readFile(join(folders.exportDir, "1A_shot.json"), "utf8");
  expect(data).toContain("© OpenStreetMap contributors");
  expect(data).toContain("Terrain: Mapzen, U.S. Geological Survey, NOAA");

  // This camera is 5 km north of the city and looks away from it. It sees only the plate.
  const { project, revision } = await store.read();
  const [first] = project.shots;
  const outside = { ...camera, lat: CITY.lat + 0.045, pitch: -5 };
  project.shots = [{ ...(first as (typeof project.shots)[number]), id: "9Z", cameraStart: outside }];
  await store.write(project, revision);
  const far = JSON.parse((await renderShots(store, folders, { json: true })).text);
  expect(far.problems).toEqual([expect.stringContaining("9Z: a camera or an object is not in the area")]);
  const facts = JSON.parse(await readFile(join(folders.exportDir, "9Z_shot.json"), "utf8"));
  expect(facts.city.credits).toContain("© OpenStreetMap contributors");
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

/** A click gives the height with an error of some centimeters, and a drag keeps it. */
const expectOnGround = (heightM = 0) => expect(Math.abs(heightM - CITY.heightM)).toBeLessThan(0.1);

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
  expectOnGround(moved?.start.heightM);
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
  expectOnGround((await saved(editor, store)).shots[0]?.objects[0]?.start.heightM);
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

test("drags a point of a path in one undo step", async ({ editor, store }) => {
  const { project, revision } = await store.read();
  const next = structuredClone(project);
  const [shot] = next.shots;
  const sedan = allDefinitions(next).get("sedan");
  if (!shot || !sedan) throw new Error("no shot or no type");
  const place = (north: number, east: number) => ({ ...moveBy(CITY, north, east), heightM: CITY.heightM });
  const added = addObject(shot, sedan, { ...place(50, -15), yaw: 90 });
  added.end = { ...place(50, 15), yaw: 90 };
  added.via = [place(50, 0)];
  await store.write(next, revision);
  await press(editor, "Go to point 1");
  await expect(editor.locator(".editor")).toContainText("Position of point 1");
  const { at } = await canvasPoints(editor);
  const spot = (north: number, east: number) => {
    const point = projectPoint(camera, toEarthCentered(place(north, east)), "16:9");
    const { x, y } = at(point?.x ?? 0, point?.y ?? 0);
    return { x, y: y - 3 };
  };
  const object = async () => (await saved(editor, store)).shots[0]?.objects[0];
  const drag = async () => {
    const [from, to] = [spot(50, 0), spot(65, 4)];
    await editor.mouse.move(from.x, from.y);
    await expect.poll(() => cursor(editor)).toBe("grab");
    await editor.mouse.down();
    await editor.mouse.move(to.x, to.y, { steps: 10 });
    await editor.mouse.up();
    await expect.poll(async () => (await object())?.via?.[0]?.lat).toBeGreaterThan(place(60, 0).lat);
  };
  const before = await object();
  await drag();
  const moved = await object();
  expect(distanceM(moved?.via?.[0] ?? CITY, place(65, 4))).toBeLessThan(1);
  expect(moved?.start).toEqual({ ...before?.start, yaw: moved?.start.yaw });
  // The path now starts to the north of east, and the car turns with it.
  expect(moved?.start.yaw).toBeLessThan(70);
  expect(moved?.end?.yaw).toBeGreaterThan(110);
  await press(editor, "Undo");
  await expect.poll(object).toEqual(before);
  // The car is on its point again.
  await drag();
});

for (const [format, left] of [
  ["9:16", 0.3],
  ["2.39:1", 0.2],
] as const) {
  test(`drags an object in a ${format} frame to the place below the pointer`, async ({ editor, store }) => {
    await press(editor, format);
    await expect.poll(async () => (await saved(editor, store)).frame).toBe(format);
    await placeCar(editor, store);
    const { object, at } = await canvasPoints(editor);
    const target = at(left, 0.75);
    // A press outside the car turns the camera.
    await editor.mouse.move(at(0.9, 0.7).x, object.y);
    await expect.poll(() => cursor(editor)).toBe("");
    await editor.mouse.move(object.x, object.y - 3);
    await expect.poll(() => cursor(editor)).toBe("grab");
    await editor.mouse.down();
    await editor.mouse.move(target.x, target.y - 3, { steps: 10 });
    await editor.mouse.up();
    const start = async () => (await saved(editor, store)).shots[0]?.objects[0]?.start;
    await expect.poll(async () => (await start())?.lon).toBeLessThan(CITY.lon - 0.00001);
    const place = await start();
    expectOnGround(place?.heightM);
    const shown = place && projectPoint(camera, toEarthCentered(place), format);
    expect(shown?.x).toBeCloseTo(left, 2);
    expect(shown?.y).toBeCloseTo(0.75, 2);
  });
}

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
    const point = projectPoint(camera, toEarthCentered({ ...place, heightM: place.heightM + 1 }), "16:9");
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
