import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { extname, join, sep } from "node:path";
import { pipeline } from "node:stream/promises";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

/** Sends one file of a folder. It refuses a path or a link that goes out of the folder. */
export async function sendFile(root: string, path: string, res: ServerResponse): Promise<boolean> {
  if (path.includes("\0") || path.split("/").some((part) => part.startsWith("."))) return false;
  let file: string;
  let size: number;
  try {
    const base = await realpath(root);
    file = await realpath(join(base, path));
    if (!file.startsWith(base + sep)) return false;
    const info = await stat(file);
    if (!info.isFile()) return false;
    size = info.size;
  } catch {
    return false;
  }
  res.writeHead(200, {
    "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "content-length": size,
    "cache-control": "no-cache",
  });
  await pipeline(createReadStream(file), res).catch(() => res.destroy());
  return true;
}
