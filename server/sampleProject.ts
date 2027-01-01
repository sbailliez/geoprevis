import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BUILT_IN_OBJECTS } from "../src/core/catalog.ts";
import { moveBy } from "../src/core/geo.ts";
import {
  type CameraKey,
  emptyProject,
  type PlacedObject,
  type Placement,
  type Project,
  type Shot,
} from "../src/core/model.ts";
import { DEMO_CITY, writeDemoCity } from "./demoCity.ts";
import { PROJECT_FILE, ProjectStore } from "./projectStore.ts";

const at = (east: number, north: number, up: number) => {
  const { lat, lon } = moveBy(DEMO_CITY, north, east);
  return { lat, lon, heightM: DEMO_CITY.heightM + up };
};
export const camera = (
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
export function object(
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
export const shot = (
  id: string,
  name: string,
  cameraStart: CameraKey,
  objects: PlacedObject[],
  cameraEnd?: CameraKey,
  notes = "",
): Shot => ({
  id,
  name,
  notes,
  clipSeconds: 4,
  cameraStart,
  ...(cameraEnd && { cameraEnd }),
  objects,
});

export const HELICOPTER_SHOT = shot(
  "1A",
  "Helicopter over the park",
  camera(-70, -560, 95, 14, -5),
  [object("aw139", [-22, -465, 84, 62], [40, -430, 92, 62])],
  camera(-40, -520, 100, 14, -5),
  `Press Play. The helicopter and the camera move from A to B.
Press B in "Start and end", then move the helicopter with the compass. Its speed is at the top left.
Undo takes each change back.`,
);

const STREET_SHOT = shot(
  "2A",
  "People and vehicles on the avenue",
  camera(4, -335, 2.2, 0, 3),
  [
    object("man", [0.4, -326, 0, 90], [6, -326, 0, 90]),
    object("woman", [14.5, -311, 0.15, 0], [14.5, -305.5, 0.15, 0]),
    object("bus", [-3.5, -265, 0, 180], [-3.5, -305, 0, 180]),
    object("taxi", [8.5, -318, 0, 0], [8.5, -270, 0, 0]),
    object("fire-engine", [3.6, -290, 0, 0]),
  ],
  undefined,
  `Each object has its true size. Press Play, then select the 50 mm lens and press "Save view" in A.
Press "+ Add object", find a dog or a bicycle, and click on the street.
Press "Moves", then move it to its end with the compass.`,
);

export const FALL_SHOT = shot(
  "3A",
  "Fall from a roof",
  camera(0, -326, 14.5, 18, 0),
  [object("human", [12, -290, 27, 200], [12, -290, 0.15, 200], "fall")],
  undefined,
  `Move the slider at the bottom of the picture. Gravity controls the fall, and the top left shows its time and impact speed.
Press "Moves" for a constant speed. A warning tells you that a body cannot go down in this way.
Press "Falls" to repair it.`,
);

const road = ([e, n]: [east: number, north: number]) => at(e, n, 0);
const TAXI = object("taxi", [5.5, -344, 0, 0], [30, -322.5, 0, 90]);
export const CORNER_SHOT: Shot = {
  ...shot(
    "4A",
    "Taxi turns the corner",
    camera(-15, -316, 13, 118, -20),
    [{ ...TAXI, via: [road([5.8, -332]), road([14, -322.8])], easing: "start" }],
    undefined,
    `Press Play. The taxi starts slowly and goes through 2 points.
Press 1 in "Path", then drag the taxi in the picture. The curve follows.
Select a different speed, and read the acceleration and the turn at the top left.`,
  ),
  clipSeconds: 8,
};

export const sampleProject = (): Project => ({
  ...emptyProject("Sample"),
  shots: [HELICOPTER_SHOT, STREET_SHOT, FALL_SHOT, CORNER_SHOT],
});

const CITY_DIR = "city";
const MARK_FILE = "SAMPLE.txt";
const MARK_TEXT = `geoprevis made this fictional city for the sample project.
While this file is here, each command uses this city for the project, not the Google city.
`;

/** The folder of the fictional city, if the project is a sample. */
export function sampleCity(dir: string): string | undefined {
  const city = join(dir, CITY_DIR);
  return existsSync(join(city, MARK_FILE)) ? city : undefined;
}

/** Makes the parts of the sample that are missing. It gives false if the project exists. */
export async function makeSample(dir: string): Promise<boolean> {
  const exists = existsSync(join(dir, PROJECT_FILE));
  const city = join(dir, CITY_DIR);
  if (!sampleCity(dir)) {
    for (const [found, path] of [
      [exists, join(dir, PROJECT_FILE)],
      [existsSync(city), city],
    ] as const)
      if (found)
        throw new Error(
          `${path} exists, and it is not a sample. I did not change it.\nUse a different folder: npm run geoprevis -- sample <folder>`,
        );
  }
  // The tileset is the last file of the city. If it is missing, the command stopped too early.
  if (!existsSync(join(city, "tileset.json"))) {
    await mkdir(city, { recursive: true });
    await writeFile(join(city, MARK_FILE), MARK_TEXT);
    await writeDemoCity(city);
  }
  if (!exists) await new ProjectStore(dir).create(sampleProject());
  return !exists;
}
