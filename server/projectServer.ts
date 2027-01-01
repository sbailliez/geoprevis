import { existsSync } from "node:fs";
import type { Server } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { type Config, loadConfig } from "./config.ts";
import { GoogleTiles } from "./googleTiles.ts";
import { PlaceSearch } from "./placeSearch.ts";
import type { ProjectStore } from "./projectStore.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface ServerFolders {
  localTilesDir?: string;
  exportDir: string;
}

/** Makes the server of a project, with the built page and the local configuration. */
export async function createProjectServer(
  store: ProjectStore,
  folders: ServerFolders,
  config?: Config,
): Promise<Server> {
  const settings = config ?? (await loadConfig());
  const pageDir = join(ROOT, "dist");
  if (!existsSync(join(pageDir, "index.html"))) throw new Error("The page is not built. Run: npm run build");
  return createApp({
    store,
    google: new GoogleTiles(settings),
    pageDir,
    cesiumDir: join(ROOT, "node_modules", "cesium", "Build", "Cesium"),
    ...folders,
    exportCityImage: settings.exportCityImage ?? false,
    places: new PlaceSearch(settings.searchUrl),
  });
}
