#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { importLegacy, readDefaultShots } from "../src/core/importLegacy.ts";
import { emptyProject } from "../src/core/model.ts";
import {
  AGENT_OPTIONS,
  buildOpenCity,
  checkShots,
  editObject,
  editShot,
  joinNegativeValues,
  listTypes,
  readSurface,
  renderShots,
} from "./agentCommands.ts";
import { CITY_DIR } from "./openCity/city.ts";
import { createProjectServer, type ServerFolders } from "./projectServer.ts";
import { PROJECT_FILE, ProjectStore } from "./projectStore.ts";

const HELP = `geoprevis: frame storyboard shots in a real 3D city

  geoprevis new <folder>                       Make a new project
  geoprevis open <folder> [--port 8790]        Open a project in the browser
  geoprevis import <old folder> <new folder>   Import a project of the NYC 3D Scout editor

  open, render, surface, shot and object accept these options:
        --tiles <folder>                       Use a local tileset.json, not Google tiles
        --open-city                            Use the city of the command city, not Google tiles
        --export <folder>                      Save the exports here, not in <folder>/exports

Commands for a script or an agent. Each one accepts --json.

  geoprevis types [words]                      Find object types, with their size and speeds
        [--project <folder>]                   Include the types of this project
  geoprevis check <folder> [--shot <id>]...    Facts and warnings of each shot, without the city
  geoprevis render <folder> [--shot <id>]...   Export the images and the data, without a window
        [--no-city]                            Draw only the objects. This does not load the city
  geoprevis city <folder>                      Make a city from open data, for the area of the shots
        [--at <lat,lon> --radius <m>]          Make the city of this area
  geoprevis surface <folder> <shot> <forward,right>...   Height of the city at positions from camera A
  geoprevis shot <folder> <shot>               Make or change a shot
        [--camera <lat,lon,height>]            Camera A. Necessary for a new shot
        [--heading <deg>] [--pitch <deg>] [--lens <mm>]
        [--end <forward,right,up> | none]      Camera B, in meters from camera A
        [--end-heading <deg>] [--end-pitch <deg>] [--end-lens <mm>]
        [--seconds <s>] [--name <text>] [--notes <text>] [--remove]
  geoprevis object <folder> <shot> <type>      Add an object, or change it if you give its id
        [--at <forward,right,up>]              Position A, in meters from camera A
        [--facing <direction>]                 Front of the object
        [--to <forward,right,up> | none]       Position B, in meters from camera A
        [--direction <direction> --speed <speed>]   Calculate position B
        [--motion steady|fall|arc] [--label <text>] [--remove]

  A direction is a compass angle, or left, right, away or toward for camera A.
  A speed has a unit: 40mph, 18mps, 60kmh or 120kn.
  A height is in meters: above sea level for --camera, and above camera A for the others.
  Write surface or surface+1.7 for a height above the highest surface of the city. This loads the city.
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    args: joinNegativeValues(process.argv.slice(2)),
    options: {
      port: { type: "string", default: "8790" },
      tiles: { type: "string" },
      "open-city": { type: "boolean" },
      export: { type: "string" },
      help: { type: "boolean", short: "h" },
      ...AGENT_OPTIONS,
    },
  });
  const [command, first, second, third, ...rest] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return;
  }
  const folders = (folder: string): ServerFolders => {
    const tiles = values["open-city"] ? openCityOf(resolve(folder), values.tiles) : values.tiles;
    return {
      ...(tiles && { localTilesDir: resolve(tiles) }),
      exportDir: resolve(values.export ?? join(folder, "exports")),
    };
  };
  const extra = (used: number): void => {
    if (positionals.length > used) throw new Error(`I do not know "${positionals[used]}".\n\n${HELP}`);
  };
  if (command === "types") {
    console.log(await listTypes(positionals.slice(1).join(" "), values));
  } else if (command === "new" && first) {
    extra(2);
    await create(resolve(first), emptyProject(basename(resolve(first))));
  } else if (command === "import" && first && second) {
    extra(3);
    const old = resolve(first);
    const target = resolve(second);
    const html = await readFile(join(old, "tools", "nyc_scout.html"), "utf8");
    const cameras = await readFile(join(old, "assets", "refs", "nyc_3d", "cameras.json"), "utf8");
    const { project, messages } = importLegacy(basename(target), readDefaultShots(html), JSON.parse(cameras));
    await create(target, project);
    for (const message of messages) console.log(`  ${message}`);
    console.log(`  ${project.shots.length} shots`);
  } else if (command === "open" && first) {
    extra(2);
    await serve(resolve(first), Number(values.port), folders(first));
  } else if (command === "check" && first) {
    extra(2);
    console.log(await checkShots(new ProjectStore(resolve(first)), values));
  } else if (command === "render" && first) {
    extra(2);
    const { text, problems } = await renderShots(new ProjectStore(resolve(first)), folders(first), values);
    console.log(text);
    if (problems) process.exitCode = 1;
  } else if (command === "city" && first) {
    extra(2);
    // The answer goes to the output, so that a program can read the JSON.
    const net = { fetch, wait: (ms: number) => wait(ms), log: (text: string) => console.error(text) };
    console.log(await buildOpenCity(new ProjectStore(resolve(first)), values, net));
  } else if (command === "surface" && first && second && third) {
    const store = new ProjectStore(resolve(first));
    console.log(await readSurface(store, folders(first), second, [third, ...rest], values));
  } else if (command === "shot" && first && second) {
    extra(3);
    console.log(await editShot(new ProjectStore(resolve(first)), folders(first), second, values));
  } else if (command === "object" && first && second && third && !rest.length) {
    console.log(await editObject(new ProjectStore(resolve(first)), folders(first), second, third, values));
  } else {
    throw new Error(`I do not know this command.\n\n${HELP}`);
  }
}

function openCityOf(folder: string, tiles: string | undefined): string {
  if (tiles) throw new Error("Use --open-city or --tiles, not the two together");
  const dir = join(folder, CITY_DIR);
  if (existsSync(join(dir, "tileset.json"))) return dir;
  throw new Error(`This project has no open city. Make it with: npm run geoprevis -- city "${folder}"`);
}

async function create(dir: string, project: Parameters<ProjectStore["create"]>[0]): Promise<void> {
  try {
    await new ProjectStore(dir).create(project);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    throw new Error(`${join(dir, PROJECT_FILE)} exists. I did not change it.`);
  }
  console.log(`Made ${join(dir, PROJECT_FILE)}`);
}

async function serve(dir: string, port: number, folders: ServerFolders): Promise<void> {
  const store = new ProjectStore(dir);
  await store.read();
  const app = await createProjectServer(store, folders);
  app.on("error", (error: NodeJS.ErrnoException) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${port} is in use. Use --port.` : error.message);
    process.exitCode = 1;
  });
  app.listen(port, "127.0.0.1", () => console.log(`Open http://127.0.0.1:${port}  (${dir})`));
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
