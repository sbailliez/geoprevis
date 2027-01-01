import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { z } from "zod";
import { exportFileKind } from "../src/core/exportShot.ts";
import { parseProject } from "../src/core/model.ts";
import { MAX_PLACE_TEXT } from "../src/core/places.ts";
import { writeExport } from "./exportFiles.ts";
import { GOOGLE_TILES_PATH, type GoogleTiles } from "./googleTiles.ts";
import { type PlaceSearch, SearchError } from "./placeSearch.ts";
import { type ProjectStore, RevisionConflict } from "./projectStore.ts";
import { sendFile } from "./staticFiles.ts";

/** A POST with JSON makes the browser ask for permission first, so a foreign website cannot start a search. */
const PlaceRequest = z.strictObject({
  text: z.string().trim().min(1).max(MAX_PLACE_TEXT),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const EXPORT_PATH = "/api/export/";
/** The first 3 bytes of each JPEG file. */
const JPEG_START = 0xffd8ff;

export interface AppOptions {
  store: ProjectStore;
  google: GoogleTiles;
  /** Folder with the built page. */
  pageDir: string;
  /** Folder with Cesium.js, Workers, Assets, Widgets and ThirdParty. */
  cesiumDir: string;
  /** Folder with a local tileset.json. It replaces the Google tiles. */
  localTilesDir?: string;
  /** Folder for the exported images and data. */
  exportDir: string;
  /** Permits the Google city in the exported images. */
  exportCityImage?: boolean;
  /** Without it, the search for a place is off. */
  places?: PlaceSearch;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
}

/**
 * Accepts only the page of this server. The Host check stops a foreign name that points to 127.0.0.1. The
 * Origin check stops a foreign website that sends a request to this server.
 */
function checkCaller(req: IncomingMessage): void {
  const port = req.socket.localPort;
  const names = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!names.includes(req.headers.host ?? "")) throw new HttpError(403, "This host name is not permitted");
  const { origin } = req.headers;
  if (origin !== undefined && !names.some((name) => origin === `http://${name}`)) {
    throw new HttpError(403, "This origin is not permitted");
  }
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && site !== "none") {
    throw new HttpError(403, "A request from a different site is not permitted");
  }
}

async function readBody(req: IncomingMessage, type: string): Promise<Buffer> {
  if (req.headers["content-type"]?.split(";")[0] !== type) throw new HttpError(415, `Send ${type}`);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "The request is too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "The request is not correct JSON");
  }
}

async function route(req: IncomingMessage, res: ServerResponse, options: AppOptions): Promise<void> {
  checkCaller(req);
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    throw new HttpError(400, "The address is not correct");
  }
  const { store, google } = options;
  const cityPermitted = Boolean(options.localTilesDir || options.exportCityImage);

  if (path === "/api/project" && req.method === "PUT") {
    const expected = req.headers["if-match"];
    if (!expected) throw new HttpError(428, "The If-Match header is necessary");
    const body = parseJson(await readBody(req, "application/json"));
    let project: ReturnType<typeof parseProject>;
    try {
      project = parseProject(body);
    } catch (error) {
      throw new HttpError(422, (error as Error).message);
    }
    sendJson(res, 200, { revision: await store.write(project, expected) });
    return;
  }
  if (path.startsWith(EXPORT_PATH) && req.method === "PUT") {
    const name = path.slice(EXPORT_PATH.length);
    const kind = exportFileKind(name);
    if (!kind) throw new HttpError(400, "This file name is not permitted");
    if (kind === "city" && !cityPermitted) {
      throw new HttpError(
        403,
        "The export of the Google city is off, because Google does not permit saved images of it.",
      );
    }
    const body = await readBody(req, kind === "data" ? "application/json" : "image/jpeg");
    if (kind === "data") parseJson(body);
    else if (body.length < 3 || body.readUIntBE(0, 3) !== JPEG_START) {
      throw new HttpError(422, "The image is not a JPEG file");
    }
    await writeExport(options.exportDir, name, body);
    sendJson(res, 200, { name });
    return;
  }
  if (path === "/api/places" && req.method === "POST") {
    const body = PlaceRequest.safeParse(parseJson(await readBody(req, "application/json")));
    if (!body.success) throw new HttpError(422, "The search text or the position is not correct");
    if (!options.places) throw new HttpError(403, "The place search is off");
    sendJson(res, 200, { places: await options.places.search(body.data.text, body.data) });
    return;
  }
  if (req.method !== "GET") throw new HttpError(405, "This method is not permitted");

  if (path === "/api/project") {
    try {
      // The page asks each second. Without a change, the answer is short.
      const known = req.headers["if-none-match"];
      if (known && known === (await store.revision())) {
        res.writeHead(304, { "cache-control": "no-store" });
        res.end();
        return;
      }
      sendJson(res, 200, await store.read());
    } catch (error) {
      throw new HttpError(422, (error as Error).message);
    }
    return;
  }
  if (path === "/api/status") {
    sendJson(res, 200, {
      tilesUrl: options.localTilesDir ? "/local-tiles/tileset.json" : `${GOOGLE_TILES_PATH}root.json`,
      citySource: options.localTilesDir ? "local" : "google",
      exportCityImage: cityPermitted,
      exportDir: options.exportDir,
      searchHost: options.places?.host ?? null,
      rootRequests: google.rootRequests,
    });
    return;
  }
  if (path.startsWith(GOOGLE_TILES_PATH)) {
    await google.handle(url, res, req.headers["if-none-match"]);
    return;
  }
  if (path.startsWith("/cesium/") && (await sendFile(options.cesiumDir, path.slice(8), res))) return;
  if (options.localTilesDir && path.startsWith("/local-tiles/")) {
    if (await sendFile(options.localTilesDir, path.slice(13), res)) return;
  }
  if (await sendFile(options.pageDir, path === "/" ? "index.html" : path.slice(1), res)) return;
  throw new HttpError(404, "Not found");
}

export function createApp(options: AppOptions): Server {
  return createServer((req, res) => {
    route(req, res, options).catch((error: unknown) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (error instanceof HttpError || error instanceof SearchError)
        sendJson(res, error.status, { error: error.message });
      else if (error instanceof RevisionConflict) sendJson(res, 409, { error: error.message });
      else {
        console.error(error);
        sendJson(res, 500, { error: "The server had an error. Look at the terminal." });
      }
    });
  });
}
