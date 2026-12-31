#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { importLegacy, readDefaultShots } from "../src/core/importLegacy.ts";
import { emptyProject } from "../src/core/model.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { GoogleTiles } from "./googleTiles.ts";
import { PROJECT_FILE, ProjectStore } from "./projectStore.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `geoprevis: frame storyboard shots in a real 3D city

  geoprevis new <folder>                       Make a new project
  geoprevis open <folder> [--port 8790]        Open a project in the browser
        [--tiles <folder>]                     Use a local tileset.json, not Google tiles
        [--export <folder>]                    Save the exports here, not in <folder>/exports
  geoprevis import <old folder> <new folder>   Import a project of the NYC 3D Scout editor
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: "string", default: "8790" },
      tiles: { type: "string" },
      export: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [command, first, second] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return;
  }
  if (command === "new" && first) {
    await create(resolve(first), emptyProject(basename(resolve(first))));
  } else if (command === "import" && first && second) {
    const old = resolve(first);
    const target = resolve(second);
    const html = await readFile(join(old, "tools", "nyc_scout.html"), "utf8");
    const cameras = await readFile(join(old, "assets", "refs", "nyc_3d", "cameras.json"), "utf8");
    const { project, messages } = importLegacy(basename(target), readDefaultShots(html), JSON.parse(cameras));
    await create(target, project);
    for (const message of messages) console.log(`  ${message}`);
    console.log(`  ${project.shots.length} shots`);
  } else if (command === "open" && first) {
    await serve(resolve(first), Number(values.port), {
      ...(values.tiles && { localTilesDir: resolve(values.tiles) }),
      exportDir: resolve(values.export ?? join(first, "exports")),
    });
  } else {
    throw new Error(`I do not know this command.\n\n${HELP}`);
  }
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
  folders: { localTilesDir?: string; exportDir: string },
): Promise<void> {
  const store = new ProjectStore(dir);
  await store.read();
  const config = await loadConfig();
  const pageDir = join(ROOT, "dist");
  if (!existsSync(join(pageDir, "index.html"))) throw new Error("The page is not built. Run: npm run build");
  const app = createApp({
    store,
    google: new GoogleTiles(config),
    pageDir,
    cesiumDir: join(ROOT, "node_modules", "cesium", "Build", "Cesium"),
    ...folders,
    exportCityImage: config.exportCityImage ?? false,
  });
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
