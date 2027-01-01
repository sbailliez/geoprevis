import { resolve } from "node:path";
import type { ParseArgsConfig } from "node:util";
import { addObject } from "../src/core/addObject.ts";
import { normalizeDegrees } from "../src/core/angles.ts";
import { allDefinitions, describeType, searchDefinitions } from "../src/core/catalog.ts";
import { highestFactor } from "../src/core/easing.ts";
import { faceAlong, turnWithPath } from "../src/core/editPath.ts";
import { FRAMES, frameOf, parseFrame, setFrame } from "../src/core/frame.ts";
import { type GeoPoint, seaLevelM } from "../src/core/geo.ts";
import {
  type CameraKey,
  type PlacedObject,
  type Placement,
  type Project,
  parseProject,
  type Shot,
} from "../src/core/model.ts";
import { type PathShape, pathLengthM } from "../src/core/path.ts";
import { MAX_PLACE_TEXT, PLACE_CREDIT, parseCoordinates } from "../src/core/places.ts";
import {
  directionOr,
  fromCamera,
  type Height,
  moveToward,
  parseDirection,
  parseHeight,
  parseRelativePoint,
  parseSpeed,
} from "../src/core/relative.ts";
import { reportText, shotReport } from "../src/core/report.ts";
import { copyShot, moveShot, removeShot, renameShot } from "../src/core/shotList.ts";
import { visibilityLines } from "../src/core/visibility.ts";
import { loadConfig } from "./config.ts";
import { cityPermitted, withHiddenBrowser } from "./hiddenBrowser.ts";
import { areaAround, areaOfShots, describeArea } from "./openCity/area.ts";
import { checkInCity, makeCity, shotsOutsideCity, viewsOutsideCity } from "./openCity/city.ts";
import type { Net } from "./openCity/download.ts";
import { OVERPASS_URL } from "./openCity/osm.ts";
import { PlaceSearch } from "./placeSearch.ts";
import type { ServerFolders } from "./projectServer.ts";
import { ProjectStore, RevisionConflict } from "./projectStore.ts";

const text = { type: "string" } as const;
const flag = { type: "boolean" } as const;
export const AGENT_OPTIONS = {
  json: flag,
  project: text,
  shot: { type: "string", multiple: true },
  "no-city": flag,
  remove: flag,
  rename: text,
  copy: text,
  position: text,
  name: text,
  notes: text,
  seconds: text,
  camera: text,
  heading: text,
  pitch: text,
  lens: text,
  end: text,
  "end-heading": text,
  "end-pitch": text,
  "end-lens": text,
  at: text,
  facing: text,
  to: text,
  direction: text,
  speed: text,
  motion: text,
  via: { type: "string", multiple: true },
  easing: text,
  label: text,
  radius: text,
} as const satisfies ParseArgsConfig["options"];

type Options = {
  [K in keyof typeof AGENT_OPTIONS]?: (typeof AGENT_OPTIONS)[K] extends { multiple: true }
    ? string[]
    : (typeof AGENT_OPTIONS)[K] extends { type: "boolean" }
      ? boolean
      : string;
};

/** Node reads "--pitch -10" as 2 options. This function makes "--pitch=-10" from it. */
export function joinNegativeValues(args: string[]): string[] {
  // The text of a place can start with a negative latitude.
  if (args[0] === "place") {
    const isOption = (arg: string): boolean => /^-(?:-.|[a-z])/i.test(arg);
    return [...args.filter(isOption), "--", ...args.filter((arg) => !isOption(arg) && arg !== "--")];
  }
  const joined: string[] = [];
  for (const arg of args) {
    const before = joined.at(-1);
    if (/^-[\d.]/.test(arg) && before?.startsWith("--") && !before.includes("="))
      joined[joined.length - 1] = `${before}=${arg}`;
    else joined.push(arg);
  }
  return joined;
}

const json = (value: unknown): string => JSON.stringify(value, null, 2);

function numberOf(options: Options, name: keyof Options & string): number | undefined {
  const value = options[name];
  if (value === undefined) return undefined;
  const number = value === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(number)) throw new Error(`--${name} must be a number`);
  return number;
}

/** Gives the coordinates of the places with a name or an address. It sends the text to the search service. */
export async function findPlace(words: string, options: Options): Promise<string> {
  if (!words.trim() || words.length > MAX_PLACE_TEXT)
    throw new Error(`Write a text of 1 to ${MAX_PLACE_TEXT} characters: geoprevis place <text>`);
  const point = parseCoordinates(words);
  if (point) {
    const { lat, lon } = point;
    return options.json
      ? json({ places: [{ name: `${lat}, ${lon}`, kind: "coordinates", lat, lon }] })
      : `${lat},${lon}`;
  }
  const places = await new PlaceSearch((await loadConfig()).searchUrl).search(words);
  if (options.json) return json({ credit: PLACE_CREDIT, places });
  if (!places.length) return "No place has this name or address";
  const lines = places.map(({ lat, lon, name, kind }) => `${lat},${lon}  ${name}${kind ? ` (${kind})` : ""}`);
  return [...lines, PLACE_CREDIT].join("\n");
}

export async function listTypes(words: string, options: Options): Promise<string> {
  let project: Pick<Project, "objectDefinitions"> = { objectDefinitions: [] };
  if (options.project) project = (await new ProjectStore(resolve(options.project)).read()).project;
  const found = searchDefinitions(allDefinitions(project).values(), words);
  if (options.json) return json(found.map(({ shape: _, ...facts }) => facts));
  if (!found.length) return "No type has these words";
  return found
    .map((type) => `${type.id}  ${type.name}\n  ${describeType(type).replaceAll("\n", "\n  ")}`)
    .join("\n");
}

function selectShots(project: Project, ids: string[] | undefined): Shot[] {
  for (const id of ids ?? []) findShot(project, id);
  return project.shots.filter((shot) => !ids || ids.includes(shot.id));
}

function findShot(project: Project, id: string): Shot {
  const shot = project.shots.find((s) => s.id === id);
  if (!shot) throw new Error(`There is no shot ${id}. Shots: ${project.shots.map((s) => s.id).join(", ")}`);
  return shot;
}

export async function checkShots(store: ProjectStore, options: Options): Promise<string> {
  const { project } = await store.read();
  const reports = selectShots(project, options.shot).map((shot) => shotReport(shot, project));
  if (options.json) return json({ project: project.name, frame: frameOf(project), shots: reports });
  const note = reports.find((report) => report.visibilityNote)?.visibilityNote;
  return [...reports.map(reportText), ...(note ? [note] : [])].join("\n\n") || "The project has no shots";
}

export async function renderShots(
  store: ProjectStore,
  folders: ServerFolders,
  options: Options,
): Promise<{ text: string; problems: number }> {
  const { project } = await store.read();
  const shots = selectShots(project, options.shot);
  const ids = shots.map((shot) => shot.id);
  if (!ids.length) throw new Error("The project has no shots");
  const withCity = !options["no-city"] && (await cityPermitted(folders));
  const result = await withHiddenBrowser(store, folders, withCity, (page) => page.render(ids, withCity));
  const files = result.files.map((file) => resolve(folders.exportDir, file));
  // An agent must know which city it sees: Google does not permit its city as input for a model.
  const city = withCity && (folders.localTilesDir ? "local" : "google");
  const cityDir = withCity ? folders.localTilesDir : undefined;
  const outside = cityDir ? await shotsOutsideCity(cityDir, project, shots) : [];
  const partial = cityDir ? await viewsOutsideCity(cityDir, project, shots) : [];
  const { visibility, visibilityNote } = result;
  const warnings = [...partial, ...result.warnings];
  const problems = [...outside, ...result.problems];
  const report = { city, files, visibility, visibilityNote, warnings, problems };
  return {
    text: options.json
      ? json(report)
      : [
          ...files,
          ...(withCity ? [] : ["The images contain only the objects, without the city"]),
          ...visibilityLines(result),
          ...warnings.map((warning) => `WARNING  ${warning}`),
          ...problems.map((problem) => `PROBLEM  ${problem}`),
        ].join("\n"),
    problems: problems.length,
  };
}

/** The points of a path are farther than the object goes at the given speed. */
class PathTooLong extends Error {}

/** Gives the height above the ellipsoid. `base` is the height that a value without "surface" starts from. */
type Resolver = (point: Pick<GeoPoint, "lat" | "lon">, height: Height, base: number) => number;

/**
 * Runs the change to find the positions that need the city. It asks the city for their heights and runs the change
 * again, until each height is known. Then it saves the project.
 */
async function change(
  store: ProjectStore,
  folders: ServerFolders,
  edit: (project: Project, height: Resolver) => void,
): Promise<Project> {
  const { project, revision } = await store.read();
  const key = ({ lat, lon }: Pick<GeoPoint, "lat" | "lon">): string => `${lat},${lon}`;
  const needed = new Map<string, Pick<GeoPoint, "lat" | "lon">>();
  const surfaces = new Map<string, number>();
  const height: Resolver = (point, { surface: onSurface, meters }, base) => {
    if (!onSurface) return base + meters;
    const surface = surfaces.get(key(point));
    if (surface === undefined) needed.set(key(point), { lat: point.lat, lon: point.lon });
    return (surface ?? 0) + meters;
  };
  const attempt = (): Project => {
    needed.clear();
    const draft = structuredClone(project);
    try {
      edit(draft, height);
    } catch (error) {
      // Without the heights of the city, the length of a path is not known.
      if (!(error instanceof PathTooLong && needed.size)) throw error;
    }
    return draft;
  };
  let next = attempt();
  if (needed.size) {
    await withHiddenBrowser(store, folders, true, async (page) => {
      // A known height moves the next position by some millimeters, so the city can get a second question.
      while (needed.size) {
        const points = [...needed.values()];
        await checkInCity(folders.localTilesDir, points);
        const found = await page.surfaceHeights(points);
        points.forEach((point, i) => {
          const surface = found[i];
          if (surface === null || surface === undefined)
            throw new Error(`The city has no surface at ${point.lat.toFixed(6)}, ${point.lon.toFixed(6)}`);
          surfaces.set(key(point), surface);
        });
        next = attempt();
      }
    });
  }
  const checked = parseProject(next);
  try {
    await store.write(checked, revision);
  } catch (error) {
    if (!(error instanceof RevisionConflict)) throw error;
    throw new Error("Another program changed the project during this command. Run the command again.");
  }
  return checked;
}

/** Changes the frame format of all shots, or only shows it when there is no new format. */
export async function editFrame(
  store: ProjectStore,
  folders: ServerFolders,
  format: string | undefined,
  options: Options,
): Promise<string> {
  const project =
    format === undefined
      ? (await store.read()).project
      : await change(store, folders, (draft) => setFrame(draft, parseFrame(format)));
  const frame = frameOf(project);
  const { widthPx, heightPx, sensorWidthMm } = FRAMES[frame];
  if (options.json) return json({ frame, widthPx, heightPx, sensorWidthMm });
  return `Frame ${frame}, ${widthPx} × ${heightPx} pixels`;
}

/** Gives the height of the city at positions from camera A. It changes nothing. */
export async function readSurface(
  store: ProjectStore,
  folders: ServerFolders,
  shotId: string,
  positions: string[],
  options: Options,
): Promise<string> {
  const camera = findShot((await store.read()).project, shotId).cameraStart;
  const points = positions.map((position) => {
    const [forward, right, ...rest] = position.split(",");
    if (!forward || !right || rest.length)
      throw new Error(`"${position}" is not forward,right. Example: 30,4`);
    return fromCamera(camera, parseRelativePoint(`${position},0`));
  });
  await checkInCity(folders.localTilesDir, points);
  const heights = await withHiddenBrowser(store, folders, true, (page) => page.surfaceHeights(points));
  const found = points.map(({ lat, lon }, i) => {
    const height = heights[i] ?? null;
    return {
      position: positions[i],
      lat,
      lon,
      aboveSeaLevelM: height === null ? null : Number((height - seaLevelM({ lat, lon })).toFixed(2)),
      aboveCameraM: height === null ? null : Number((height - camera.heightM).toFixed(2)),
    };
  });
  if (options.json) return json(found);
  return found
    .map(({ position, aboveSeaLevelM, aboveCameraM }) =>
      aboveSeaLevelM === null
        ? `${position}: no surface`
        : `${position}: ${aboveSeaLevelM} m above sea, ${aboveCameraM} m from the height of camera A`,
    )
    .join("\n");
}

/** Makes the open city of a project from public map data. */
export async function buildOpenCity(store: ProjectStore, options: Options, net: Net): Promise<string> {
  const { project } = await store.read();
  if (options.radius !== undefined && options.at === undefined) throw new Error("Use --radius with --at");
  const area = options.at === undefined ? areaOfShots(project) : areaAround(options.at, options.radius);
  net.log(`Area: ${describeArea(area)}`);
  const { overpassUrl = OVERPASS_URL } = await loadConfig();
  const report = await makeCity(store.dir, area, net, overpassUrl);
  const next = ["open", "render"].map((name) => `npm run geoprevis -- ${name} "${store.dir}" --open-city`);
  if (options.json) return json({ ...report, next });
  const { buildings, requests, seconds } = report;
  return [
    `Made ${report.folder}: ${report.tiles} tiles, ${report.megabytes} MB`,
    `  ${buildings.drawn} buildings and ${buildings.parts} building parts, ${report.bridges} bridges`,
    `  ${buildings.estimated} buildings have no height on the map, so their height is an estimate`,
    `  Not correct and not used: ${buildings.skipped} buildings, ${report.skippedOthers} other elements`,
    `  ${requests.map} map requests and ${requests.terrain} terrain requests, ${seconds.download} s. Build: ${seconds.build} s`,
    `  Each picture must show: ${report.credits}`,
    ...report.warnings.map((warning) => `WARNING  ${warning}`),
    "Next:",
    ...next.map((command) => `  ${command}`),
  ].join("\n");
}

function answer(project: Project, shotId: string, options: Options): string {
  const shot = project.shots.find((s) => s.id === shotId);
  if (!shot) return options.json ? json({ removed: shotId }) : `Removed the shot ${shotId}`;
  const report = shotReport(shot, project);
  return options.json ? json(report) : reportText(report);
}

export async function editShot(
  store: ProjectStore,
  folders: ServerFolders,
  id: string,
  options: Options,
): Promise<string> {
  const { remove, rename, copy } = options;
  if ([remove, rename !== undefined, copy !== undefined].filter(Boolean).length > 1)
    throw new Error("Use only one of --remove, --rename and --copy");
  if (remove && options.position !== undefined) throw new Error("Use --position without --remove");
  const finalId = rename ?? copy ?? id;
  const project = await change(store, folders, (draft, height) => {
    if (remove || rename !== undefined || copy !== undefined) findShot(draft, id);
    if (remove) {
      removeShot(draft, id);
      return;
    }
    if (rename !== undefined) renameShot(draft, id, rename);
    if (copy !== undefined) copyShot(draft, id, copy);
    let shot = draft.shots.find((s) => s.id === finalId);
    if (!shot) {
      if (!options.camera) throw new Error(`The shot ${id} is new, so --camera lat,lon,height is necessary`);
      const cameraStart = { lat: 0, lon: 0, heightM: 0, heading: 0, pitch: 0, lensMm: 35 };
      shot = { id, name: "", notes: "", clipSeconds: 4, cameraStart, objects: [] };
      draft.shots.push(shot);
    }
    if (options.name !== undefined) shot.name = options.name;
    if (options.notes !== undefined) shot.notes = options.notes;
    shot.clipSeconds = numberOf(options, "seconds") ?? shot.clipSeconds;
    shot.cameraStart = startCamera(shot.cameraStart, options, height);
    const end = endCamera(shot, options, height);
    if (end) shot.cameraEnd = end;
    else delete shot.cameraEnd;
    const position = numberOf(options, "position");
    if (position === undefined) return;
    if (!Number.isInteger(position) || position < 1 || position > draft.shots.length)
      throw new Error(`--position must be a whole number from 1 to ${draft.shots.length}`);
    moveShot(draft, shot.id, position - 1);
  });
  return answer(project, finalId, options);
}

function startCamera(current: CameraKey, options: Options, height: Resolver): CameraKey {
  const camera = {
    ...current,
    heading: normalizeDegrees(numberOf(options, "heading") ?? current.heading),
    pitch: numberOf(options, "pitch") ?? current.pitch,
    lensMm: numberOf(options, "lens") ?? current.lensMm,
  };
  if (options.camera === undefined) return camera;
  const [lat, lon, up, ...rest] = options.camera.split(",");
  if (!lat?.trim() || !lon?.trim() || !up || rest.length || Number.isNaN(Number(lat) + Number(lon)))
    throw new Error("--camera must be lat,lon,height. Example: 40.7061,-73.9969,surface+1.7");
  const point = { lat: Number(lat), lon: Number(lon) };
  return { ...camera, ...point, heightM: height(point, parseHeight(up), seaLevelM(point)) };
}

function endCamera(shot: Shot, options: Options, height: Resolver): CameraKey | undefined {
  if (options.end === "none") return undefined;
  const names = ["end", "end-heading", "end-pitch", "end-lens"] as const;
  if (names.every((name) => options[name] === undefined)) return shot.cameraEnd;
  const current = shot.cameraEnd ?? shot.cameraStart;
  const camera = {
    ...current,
    heading: normalizeDegrees(numberOf(options, "end-heading") ?? current.heading),
    pitch: numberOf(options, "end-pitch") ?? current.pitch,
    lensMm: numberOf(options, "end-lens") ?? current.lensMm,
  };
  if (options.end === undefined) return camera;
  return { ...camera, ...relative(shot.cameraStart, options.end, height) };
}

function relative(camera: CameraKey, value: string, height: Resolver): GeoPoint {
  const position = parseRelativePoint(value);
  const point = fromCamera(camera, position);
  return { ...point, heightM: height(point, position.up, camera.heightM) };
}

export async function editObject(
  store: ProjectStore,
  folders: ServerFolders,
  shotId: string,
  name: string,
  options: Options,
): Promise<string> {
  const project = await change(store, folders, (draft, height) => {
    const shot = findShot(draft, shotId);
    const existing = shot.objects.find((o) => o.id === name);
    if (options.remove) {
      if (!existing) throw new Error(noObject(shot, name));
      shot.objects = shot.objects.filter((o) => o !== existing);
      return;
    }
    const camera = shot.cameraStart;
    let object = existing;
    const before = existing && { start: existing.start, end: existing.end, via: existing.via };
    if (!object) {
      const definition = allDefinitions(draft).get(name);
      if (!definition) throw new Error(`${noObject(shot, name)}\nFind a type with: geoprevis types <words>`);
      if (!options.at) throw new Error("--at forward,right,up is necessary for a new object");
      const start = { ...relative(camera, options.at, height), yaw: camera.heading };
      object = addObject(shot, definition, start);
    } else if (options.at !== undefined) {
      object.start = { ...object.start, ...relative(camera, options.at, height) };
    }
    if (options.label !== undefined) object.label = options.label;
    moveObject(object, before, shot, options, height);
  });
  return answer(project, shotId, options);
}

const noObject = (shot: Shot, name: string): string =>
  `"${name}" is not a type and not an object of ${shot.id}. Objects: ${shot.objects.map((o) => o.id).join(", ") || "none"}`;

function moveObject(
  object: PlacedObject,
  before: PathShape | undefined,
  shot: Shot,
  options: Options,
  height: Resolver,
): void {
  const { motion, to, speed, direction } = options;
  if (motion !== undefined) {
    if (motion !== "steady" && motion !== "fall" && motion !== "arc")
      throw new Error("--motion must be steady, fall or arc");
    object.motion = motion;
  }
  if ((speed === undefined) !== (direction === undefined))
    throw new Error("Use --speed and --direction together");
  if (speed !== undefined && to !== undefined) throw new Error("Use --to, or --speed with --direction");
  setPath(object, shot, options, height);
  const { start } = object;
  let end: GeoPoint | undefined;
  if (to === "none") {
    delete object.end;
    object.motion = "steady";
  } else if (to !== undefined) {
    end = relative(shot.cameraStart, to, height);
  } else if (speed !== undefined && direction !== undefined) {
    const meters = (parseSpeed(speed) * shot.clipSeconds) / highestFactor(object.easing);
    const { lat, lon, heightM } = object.via?.at(-1) ?? start;
    const compass = parseDirection(direction, shot.cameraStart);
    const endAt = (distance: number): GeoPoint => moveToward({ lat, lon, heightM }, compass, distance);
    end = endAt(object.via?.length ? lastLeg(object, endAt, meters) : meters);
    // An object that starts on a surface stays on it. With points, the last point is the start of this leg.
    const from = object.via?.length ? options.via?.at(-1) : options.at;
    if (from && parseRelativePoint(from).up.surface)
      end.heightM = height(end, parseRelativePoint(from).up, 0);
  } else if (object.motion === "fall" && !object.end) {
    end = { ...start, heightM: height(start, { surface: true, meters: 0 }, 0) };
  }
  if (object.motion === "arc" && !end && !object.end) throw new Error("An arc needs --to");
  if ((object.via?.length || object.easing) && !end && !object.end)
    throw new Error("--via and --easing need --to, or --speed with --direction");
  const facing = options.facing === undefined ? undefined : parseDirection(options.facing, shot.cameraStart);
  if (end) {
    const { lat, lon, heightM } = end;
    const yaw = facing ?? directionOr(start, end, start.yaw);
    object.end = { lat, lon, heightM, yaw };
    object.start = { ...start, yaw } satisfies Placement;
  } else if (facing !== undefined) {
    object.start = { ...start, yaw: facing };
    if (object.end) object.end.yaw = facing;
  } else if (before?.via || object.via) turnWithPath(before ?? object, object);
  if (object.via && (end || facing !== undefined)) faceAlong(object, facing);
}

/** Sets the points between A and B, and the slow start and stop. Only the motion "steady" can have them. */
function setPath(object: PlacedObject, shot: Shot, options: Options, height: Resolver): void {
  const { via, easing } = options;
  const points = via?.filter((point) => point !== "none") ?? [];
  if (points.length && points.length !== via?.length) throw new Error("Use --via none alone");
  if (
    easing !== undefined &&
    easing !== "none" &&
    easing !== "start" &&
    easing !== "stop" &&
    easing !== "both"
  )
    throw new Error("--easing must be start, stop, both or none");
  if (object.motion !== "steady" || options.to === "none") {
    if (points.length || (easing && easing !== "none"))
      throw new Error("Only an object with --motion steady and a position B can have --via or --easing");
    // A fall, a jump and an object that stays have no points and no easing.
    delete object.via;
    delete object.easing;
    return;
  }
  if (points.length) object.via = points.map((point) => relative(shot.cameraStart, point, height));
  else if (via) delete object.via;
  if (easing === "none") delete object.easing;
  else if (easing) object.easing = easing;
}

/** The distance from the last point to B that gives the complete path its length. */
function lastLeg(object: PlacedObject, endAt: (distance: number) => GeoPoint, meters: number): number {
  const lengthTo = (distance: number): number =>
    pathLengthM({ start: object.start, via: object.via, end: { ...endAt(distance), yaw: 0 } });
  const shortest = lengthTo(0);
  if (shortest >= meters)
    throw new PathTooLong(
      `The path to the last point is ${shortest.toFixed(0)} m long. At this speed, the object goes ${meters.toFixed(0)} m`,
    );
  let [low, high] = [0, meters];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (lengthTo(middle) < meters) low = middle;
    else high = middle;
  }
  return high;
}
