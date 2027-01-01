#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { FRAME_FORMATS, parseFrame, setFrame } from "../src/core/frame.ts";
import { importLegacy, readDefaultShots } from "../src/core/importLegacy.ts";
import { emptyProject } from "../src/core/model.ts";
import {
  AGENT_OPTIONS,
  buildOpenCity,
  checkShots,
  editFrame,
  editObject,
  editShot,
  findPlace,
  joinNegativeValues,
  listTypes,
  readSurface,
  renderShots,
} from "./agentCommands.ts";
import { loadConfig } from "./config.ts";
import { hasGoogleAccess, NO_GOOGLE_ACCESS } from "./googleTiles.ts";
import { CITY_DIR, CITY_MARKER } from "./openCity/city.ts";
import { createProjectServer, type ServerFolders } from "./projectServer.ts";
import { PROJECT_FILE, ProjectStore } from "./projectStore.ts";
import { makeSample, sampleCity } from "./sampleProject.ts";

const HELP = `geoprevis: frame storyboard shots in a real 3D city

  geoprevis sample [folder] [--port 8790]      Make a sample project in a fictional city and open it
                                               Without a folder: ~/Documents/geoprevis/sample
  geoprevis new <folder> [--frame 9:16]        Make a new project. The frame is 16:9 without this option
  geoprevis open <folder> [--port 8790]        Open a project in the browser
  geoprevis import <old folder> <new folder>   Import a project of the NYC 3D Scout editor

  open, render, surface, shot and object accept these options:
        --tiles <folder>                       Use a local tileset.json, not Google tiles
        --open-city                            Use the city of the command city, not Google tiles
        --export <folder>                      Save the exports here, not in <folder>/exports

Commands for a script or an agent. Each one accepts --json.

  geoprevis types [words]                      Find object types, with their size and speeds
        [--project <folder>]                   Include the types of this project
  geoprevis place <text>                       Find the coordinates of a place or an address
                                               This sends the text to an OpenStreetMap search service
  geoprevis check <folder> [--shot <id>]...    Facts and warnings of each shot, without the city
  geoprevis frame <folder> [format]            Show or change the frame of all shots: ${FRAME_FORMATS.join(", ")}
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
        [--seconds <s>] [--name <text>] [--notes <text>]
        [--rename <new id>] [--copy <new id>]  Change the id, or copy the shot and change the copy
        [--position <number>]                  Place in the list. The first place is 1
        [--remove]                             Remove the shot
  geoprevis object <folder> <shot> <type>      Add an object, or change it if you give its id
        [--at <forward,right,up>]              Position A, in meters from camera A
        [--facing <direction>]                 Front of the object
        [--to <forward,right,up> | none]       Position B, in meters from camera A
        [--direction <direction> --speed <speed>]   Calculate position B
        [--via <forward,right,up>]... [--via none]  Points between A and B
        [--easing start|stop|both|none]        Start slowly, stop slowly, or both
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
      frame: { type: "string" },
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
    const tiles = values["open-city"]
      ? openCityOf(resolve(folder), values.tiles)
      : (values.tiles ?? sampleCity(folder));
    return {
      ...(tiles && { localTilesDir: resolve(tiles) }),
      exportDir: resolve(values.export ?? join(folder, "exports")),
    };
  };
  const extra = (used: number): void => {
    if (positionals.length > used) throw new Error(`I do not know "${positionals[used]}".\n\n${HELP}`);
  };
  if (values.frame !== undefined && command !== "new")
    throw new Error("--frame is only for new. For a project that exists: geoprevis frame <folder> <format>");
  if (command === "types") {
    console.log(await listTypes(positionals.slice(1).join(" "), values));
  } else if (command === "place") {
    console.log(await findPlace(positionals.slice(1).join(" "), values));
  } else if (command === "sample") {
    extra(2);
    const dir = resolve(first ?? join(homedir(), "Documents", "geoprevis", "sample"));
    const made = await makeSample(dir);
    console.log(made ? `Made a fictional city and 3 shots in ${dir}` : `Your sample project is in ${dir}`);
    await serve(dir, Number(values.port), folders(dir), (url) => {
      const path = /\s/.test(dir) ? `"${dir}"` : dir;
      console.log(`
Press Play in the editor. Hold the mouse on the name of the shot to read what you can try.
To stop, press Control+C. To open it again: npm run geoprevis -- open ${path}
For a real city, see docs/installation.md`);
      openBrowser(url);
    });
  } else if (command === "new" && first) {
    extra(2);
    const project = emptyProject(basename(resolve(first)));
    if (values.frame !== undefined) setFrame(project, parseFrame(values.frame));
    await create(resolve(first), project);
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
  } else if (command === "frame" && first) {
    extra(3);
    console.log(await editFrame(new ProjectStore(resolve(first)), folders(first), second, values));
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
  if (sampleCity(folder) && !existsSync(join(dir, CITY_MARKER)))
    throw new Error(
      `${dir} is the fictional city of the sample, not an open city. Use the command without --open-city.`,
    );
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

async function serve(
  dir: string,
  port: number,
  folders: ServerFolders,
  ready?: (url: string) => void,
): Promise<void> {
  const store = new ProjectStore(dir);
  await store.read();
  if (!folders.localTilesDir && !hasGoogleAccess(await loadConfig())) console.error(`${NO_GOOGLE_ACCESS}\n`);
  const app = await createProjectServer(store, folders);
  app.on("error", (error: NodeJS.ErrnoException) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${port} is in use. Use --port.` : error.message);
    process.exitCode = 1;
  });
  app.listen(port, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    console.log(`Open ${url}  (${dir})`);
    ready?.(url);
  });
}

/** Opens the page for a person. A script, an agent or CI has no terminal, and then this does nothing. */
function openBrowser(url: string): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.env.CI) return;
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", "", url]
        : ["xdg-open", url];
  // The terminal shows the address, so a computer without this program needs no message.
  spawn(command as string, args, { stdio: "ignore", detached: true })
    .on("error", () => undefined)
    .unref();
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
