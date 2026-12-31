import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { parseProject } from "../src/core/model.ts";
import { GOOGLE_TILES_PATH, type GoogleTiles } from "./googleTiles.ts";
import { type ProjectStore, RevisionConflict } from "./projectStore.ts";
import { sendFile } from "./staticFiles.ts";

const MAX_BODY_BYTES = 20 * 1024 * 1024;

export interface AppOptions {
  store: ProjectStore;
  google: GoogleTiles;
  /** Folder with the built page. */
  pageDir: string;
  /** Folder with Cesium.js, Workers, Assets, Widgets and ThirdParty. */
  cesiumDir: string;
  /** Folder with a local tileset.json. It replaces the Google tiles. */
  localTilesDir?: string;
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

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw new HttpError(415, "Send application/json");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "The project is too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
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

  if (path === "/api/project" && req.method === "PUT") {
    const expected = req.headers["if-match"];
    if (!expected) throw new HttpError(428, "The If-Match header is necessary");
    const body = await readJson(req);
    let project: ReturnType<typeof parseProject>;
    try {
      project = parseProject(body);
    } catch (error) {
      throw new HttpError(422, (error as Error).message);
    }
    sendJson(res, 200, { revision: await store.write(project, expected) });
    return;
  }
  if (req.method !== "GET") throw new HttpError(405, "This method is not permitted");

  if (path === "/api/project") {
    try {
      sendJson(res, 200, await store.read());
    } catch (error) {
      throw new HttpError(422, (error as Error).message);
    }
    return;
  }
  if (path === "/api/status") {
    sendJson(res, 200, {
      tilesUrl: options.localTilesDir ? "/local-tiles/tileset.json" : `${GOOGLE_TILES_PATH}root.json`,
      rootRequests: google.rootRequests,
    });
    return;
  }
  if (path.startsWith(GOOGLE_TILES_PATH)) {
    await google.handle(url, res);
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
      if (error instanceof HttpError) sendJson(res, error.status, { error: error.message });
      else if (error instanceof RevisionConflict) sendJson(res, 409, { error: error.message });
      else {
        console.error(error);
        sendJson(res, 500, { error: "The server had an error. Look at the terminal." });
      }
    });
  });
}
