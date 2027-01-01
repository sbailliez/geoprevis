import type { Server } from "node:http";
import { join } from "node:path";
import { createApp } from "./app.ts";
import { type Config, loadConfig } from "./config.ts";
import { GoogleTiles } from "./googleTiles.ts";
import { preparePage, ROOT } from "./pageBuild.ts";
import { PlaceSearch } from "./placeSearch.ts";
import type { ProjectStore } from "./projectStore.ts";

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
  return createApp({
    store,
    google: new GoogleTiles(settings),
    pageDir: await preparePage(),
    cesiumDir: join(ROOT, "node_modules", "cesium", "Build", "Cesium"),
    ...folders,
    exportCityImage: settings.exportCityImage ?? false,
    places: new PlaceSearch(settings.searchUrl),
  });
}
