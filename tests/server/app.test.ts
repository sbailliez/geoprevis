import { mkdir, mkdtemp, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { type IncomingHttpHeaders, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { emptyProject } from "../../src/core/model.ts";

let app: Server;
let port: number;
const upstream = vi.fn<typeof fetch>();
const token = vi.fn<() => Promise<string>>();

/** Sends the path as it is. fetch() would remove the ".." parts. */
function send(
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{ status: number; body: string; headers: IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: options.method, headers: options.headers },
      (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
      },
    );
    req.on("error", reject);
    req.end(options.body);
  });
}

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), "geoprevis-app-"));
  for (const name of ["project", "page", "cesium"]) await mkdir(join(dir, name));
  await writeFile(join(dir, "page", "index.html"), "<h1>page</h1>");
  await writeFile(join(dir, "page", ".env"), "SECRET");
  await writeFile(join(dir, "secret.txt"), "SECRET");
  await symlink(join(dir, "secret.txt"), join(dir, "page", "link.txt"));
  const store = new ProjectStore(join(dir, "project"));
  await store.create(emptyProject("Demo"));
  upstream
    .mockReset()
    .mockImplementation(async () => new Response("tile", { headers: { "content-type": "x/y" } }));
  token.mockReset().mockResolvedValue("t1");
  app = createApp({
    store,
    google: new GoogleTiles({ googleCloudProject: "p" }, token, upstream),
    pageDir: join(dir, "page"),
    cesiumDir: join(dir, "cesium"),
    exportDir: join(dir, "exports"),
  });
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  port = (app.address() as AddressInfo).port;
});
afterEach(() => new Promise((resolve) => app.close(resolve)));

describe("access", () => {
  it("serves the page and nothing outside its folder", async () => {
    expect((await send("/")).body).toBe("<h1>page</h1>");
    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/link.txt",
      "/.env",
      "/project.json",
      "/%00",
      "/x",
    ]) {
      const { status, body } = await send(path);
      expect([path, status]).toEqual([path, 404]);
      expect(body).not.toContain("SECRET");
    }
  });
  it("refuses a foreign host, origin and site", async () => {
    expect((await send("/api/project", { headers: { host: "evil.example" } })).status).toBe(403);
    expect((await send("/api/project", { headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await send("/", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await send("/api/project", { headers: { origin: `http://127.0.0.1:${port}` } })).status).toBe(
      200,
    );
  });
});

describe("project", () => {
  const json = { "content-type": "application/json" };
  it("saves with a revision and refuses an old revision", async () => {
    const { revision } = JSON.parse((await send("/api/project")).body);
    const put = (name: string) =>
      send("/api/project", {
        method: "PUT",
        headers: { ...json, "if-match": revision },
        body: JSON.stringify(emptyProject(name)),
      });
    expect((await put("Two")).status).toBe(200);
    expect((await put("Three")).status).toBe(409);
    expect(JSON.parse((await send("/api/project")).body).project.name).toBe("Two");
  });
  it("gives a short answer when the page has the last revision", async () => {
    const { revision } = JSON.parse((await send("/api/project")).body);
    const same = await send("/api/project", { headers: { "if-none-match": revision } });
    expect([same.status, same.body]).toEqual([304, ""]);
    expect((await send("/api/project", { headers: { "if-none-match": "old" } })).status).toBe(200);
  });
  it("refuses text, damaged JSON, a wrong project and a missing revision", async () => {
    const put = (headers: Record<string, string>, body: string) =>
      send("/api/project", { method: "PUT", headers, body });
    expect((await put({ "content-type": "text/plain", "if-match": "a" }, "{}")).status).toBe(415);
    expect((await put({ ...json, "if-match": "a" }, "{")).status).toBe(400);
    expect((await put({ ...json, "if-match": "a" }, "{}")).status).toBe(422);
    expect((await put(json, "{}")).status).toBe(428);
  });
});

describe("Google tiles", () => {
  it("adds the credential on the server and counts the root requests", async () => {
    const { status, body } = await send("/v1/3dtiles/root.json?session=s");
    expect([status, body]).toEqual([200, "tile"]);
    const [target, init] = upstream.mock.calls[0] ?? [];
    expect(String(target)).toBe("https://tile.googleapis.com/v1/3dtiles/root.json?session=s");
    expect(init?.headers).toMatchObject({ authorization: "Bearer t1", "x-goog-user-project": "p" });
    expect(JSON.parse((await send("/api/status")).body).rootRequests).toBe(1);
  });
  it("sends no other Google path", async () => {
    expect((await send("/v1/createSession")).status).toBe(404);
    expect((await send("/v1/3dtiles/../createSession")).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });
  it("gets one new token after a 401 and tries again after a 500", async () => {
    token.mockResolvedValueOnce("old").mockResolvedValueOnce("new");
    upstream.mockResolvedValueOnce(new Response("", { status: 401 }));
    upstream.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect((await send("/v1/3dtiles/a.glb")).status).toBe(200);
    expect(token).toHaveBeenCalledTimes(2);
  });
  it("gives a clear message when the login is not valid", async () => {
    token.mockRejectedValue(new Error("no login"));
    const { status, body } = await send("/v1/3dtiles/a.glb");
    expect(status).toBe(401);
    expect(body).toContain("gcloud auth login");
  });
});

describe("export", () => {
  const jpeg = "\u007f";
  const put = (name: string, type = "application/json", body = "{}") =>
    send(`/api/export/${name}`, { method: "PUT", headers: { "content-type": type }, body });

  it("saves a data file and replaces it", async () => {
    expect((await put("1A_shot.json")).status).toBe(200);
    expect((await put("1A_shot.json", "application/json", '{"a":1}')).status).toBe(200);
    const { exportDir } = JSON.parse((await send("/api/status")).body);
    expect(await readdir(exportDir)).toEqual(["1A_shot.json"]);
    expect(await readFile(join(exportDir, "1A_shot.json"), "utf8")).toBe('{"a":1}');
  });

  it("refuses the city image when the configuration does not permit it", async () => {
    expect(JSON.parse((await send("/api/status")).body).exportCityImage).toBe(false);
    for (const name of ["1A_pov.jpg", "1A_end_pov.jpg"]) {
      expect((await put(name, "image/jpeg", jpeg)).status).toBe(403);
    }
  });

  it("refuses other names, other types and a foreign website", async () => {
    for (const name of [
      "..%2fproject.json",
      "%2e%2e%2f1A_shot.json",
      "cameras.json",
      "1A.jpg",
      ".x_shot.json",
    ]) {
      expect((await put(name)).status, name).toBe(400);
    }
    expect((await put("1A_start_guide.jpg")).status).toBe(415);
    expect((await put("1A_start_guide.jpg", "image/jpeg", jpeg)).status).toBe(422);
    expect((await put("1A_shot.json", "application/json", "{")).status).toBe(400);
    const headers = { "content-type": "application/json", origin: "https://example.com" };
    expect((await send("/api/export/1A_shot.json", { method: "PUT", headers, body: "{}" })).status).toBe(403);
  });
});

describe("root file cache", () => {
  const root = (tag?: string) =>
    send("/v1/3dtiles/root.json", { headers: tag ? { "if-none-match": tag } : {} });
  const sentTag = () => new Headers(upstream.mock.lastCall?.[1]?.headers).get("if-none-match");
  afterEach(() => vi.useRealTimers());

  it("asks Google if the session is still correct, then lets the browser use its copy", async () => {
    upstream.mockImplementation(async (_url, init) =>
      new Headers(init?.headers).get("if-none-match") === '"g1"'
        ? new Response(null, { status: 304, headers: { etag: '"g1"' } })
        : new Response("root", { headers: { etag: '"g1"' } }),
    );
    const first = await root();
    const again = await root(first.headers.etag);
    expect([first.status, first.body, again.status, again.body]).toEqual([200, "root", 304, ""]);
    // The time of the first answer stays in the tag. Thus the session does not get older than the limit.
    expect(again.headers.etag).toBe(first.headers.etag);
  });

  it("gets a new session after 2 hours", async () => {
    upstream.mockImplementation(async () => new Response("root", { headers: { etag: '"g1"' } }));
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000_000_000 });
    const { etag } = (await root()).headers;
    vi.setSystemTime(1_000_000_000_000 + 119 * 60_000);
    await root(etag);
    expect(sentTag()).toBe('"g1"');
    vi.setSystemTime(1_000_000_000_000 + 121 * 60_000);
    await root(etag);
    expect(sentTag()).toBeNull();
    await root('"g1"');
    expect(sentTag()).toBeNull();
  });
});

describe("the place search", () => {
  const body = JSON.stringify({ text: "Brooklyn Bridge", lat: 40.7, lon: -74 });
  const json = { "content-type": "application/json" };
  it("is off without a search service, and refuses a foreign website", async () => {
    expect(JSON.parse((await send("/api/status")).body).searchHost).toBeNull();
    expect((await send("/api/places", { method: "POST", headers: json, body })).status).toBe(403);
    for (const [name, value] of [
      ["origin", "https://example.com"],
      ["sec-fetch-site", "cross-site"],
    ] as const) {
      const headers = { ...json, [name]: value };
      const answer = await send("/api/places", { method: "POST", headers, body });
      expect(answer.body).toContain("not permitted");
    }
    const plain = { "content-type": "text/plain" };
    expect((await send("/api/places", { method: "POST", headers: plain, body })).status).toBe(415);
    expect((await send("/api/places?text=x")).status).toBe(404);
    const empty = JSON.stringify({ text: " ", lat: 40.7, lon: -74 });
    expect((await send("/api/places", { method: "POST", headers: json, body: empty })).status).toBe(422);
  });
});
