import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../../server/config.ts";
import { PlaceSearch } from "../../server/placeSearch.ts";

const bridge = {
  type: "Feature",
  properties: { name: "Brooklyn Bridge", type: "street", city: "New York", country: "United States" },
  geometry: { type: "Point", coordinates: [-73.9914643, 40.7016914] },
};
const collection = (...features: unknown[]) => JSON.stringify({ type: "FeatureCollection", features });

let service: Server;
let url: string;
let requests: IncomingMessage[];
let answer: (res: ServerResponse) => void;

beforeEach(async () => {
  requests = [];
  answer = (res) => res.end(collection(bridge));
  service = createServer((req, res) => {
    requests.push(req);
    answer(res);
  });
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(service.address() as AddressInfo).port}/api`;
});
afterEach(() => {
  service.closeAllConnections();
  return new Promise((resolve) => service.close(resolve));
});

describe("the place search", () => {
  it("sends only the text and a rounded position, one time", async () => {
    const search = new PlaceSearch(url);
    const places = await search.search(" Brooklyn Bridge ", { lat: 40.70612, lon: -73.99691 });
    expect(places).toEqual([
      { name: "Brooklyn Bridge, New York, United States", kind: "street", lat: 40.7016914, lon: -73.9914643 },
    ]);
    expect(await search.search("Brooklyn Bridge", { lat: 40.71, lon: -74.01 })).toEqual(places);
    expect(requests.map((req) => req.url)).toEqual(["/api?q=Brooklyn+Bridge&limit=5&lat=40.7&lon=-74.0"]);
    expect(requests[0]?.headers["user-agent"]).toBe("geoprevis");
  });

  it("makes an address without a name, and removes control characters", async () => {
    const properties = { housenumber: "5", street: "Main\u001b[31m St\u202e", city: 7, type: "house" };
    answer = (res) => res.end(collection({ ...bridge, properties }));
    expect((await new PlaceSearch(url).search("5 Main St"))[0]?.name).toBe("5 Main [31m St");
  });

  it("gives an empty list for no result", async () => {
    answer = (res) => res.end(collection());
    expect(await new PlaceSearch(url).search("qqqq")).toEqual([]);
  });

  it("gives a true message for each error, and then works again", async () => {
    const search = new PlaceSearch(url);
    const status = (code: number) => (res: ServerResponse) => res.writeHead(code).end("<b>error</b>");
    const text = (body: string) => (res: ServerResponse) => res.end(body);
    const cases: [typeof answer, string][] = [
      [status(429), "refuses more searches"],
      [status(503), "the error 503"],
      [status(301), "the error 301"],
      [text("<html>"), "not correct"],
      [text('{"features":3}'), "not correct"],
      [text(collection({ ...bridge, geometry: { type: "Point", coordinates: [0, 200] } })), "not correct"],
      [text(`{"features":[],"more":"${"x".repeat(1024 * 1024)}"}`), "not correct"],
      [(res) => res.destroy(), "does not answer"],
    ];
    for (const [give, message] of cases) {
      answer = give;
      await expect(search.search("Brooklyn Bridge")).rejects.toThrow(message);
    }
    answer = text(collection(bridge));
    expect(await search.search("Brooklyn Bridge")).toHaveLength(1);
  });

  it("tells when there is no answer in time", async () => {
    const late: typeof fetch = () => Promise.reject(new DOMException("late", "TimeoutError"));
    await expect(new PlaceSearch(url, late).search("x")).rejects.toThrow("in 10 seconds");
  });

  it("sends one request at a time", async () => {
    let finish = (): void => undefined;
    const open = new Promise<void>((resolve) => {
      answer = (res) => {
        finish = () => res.end(collection(bridge));
        resolve();
      };
    });
    const search = new PlaceSearch(url);
    const first = search.search("Brooklyn Bridge");
    await open;
    await expect(search.search("Manhattan Bridge")).rejects.toThrow("active now");
    finish();
    expect(await first).toHaveLength(1);
    expect(requests).toHaveLength(1);
  });

  it("is off when the configuration says it", async () => {
    const search = new PlaceSearch(false);
    expect(search.host).toBeNull();
    await expect(search.search("Brooklyn Bridge")).rejects.toThrow("searchUrl");
  });
});

describe("the command and the configuration", () => {
  const cli = join(import.meta.dirname, "..", "..", "server", "cli.ts");
  const withConfig = async (config: unknown): Promise<{ home: string; file: string }> => {
    const home = await mkdtemp(join(tmpdir(), "geoprevis-home-"));
    await mkdir(join(home, ".config", "geoprevis"), { recursive: true });
    const file = join(home, ".config", "geoprevis", "config.json");
    await writeFile(file, JSON.stringify(config));
    return { home, file };
  };
  const place = async (config: unknown, ...args: string[]) => {
    const env = { ...process.env, HOME: (await withConfig(config)).home };
    return promisify(execFile)(process.execPath, [cli, "place", ...args], { env });
  };

  it("gives the coordinates as text and as JSON", async () => {
    const { stdout } = await place({ searchUrl: url }, "Brooklyn", "Bridge");
    expect(stdout).toContain("40.7016914,-73.9914643  Brooklyn Bridge, New York, United States (street)");
    expect(stdout).toContain("© OpenStreetMap contributors");
    const json = JSON.parse((await place({ searchUrl: url }, "Brooklyn Bridge", "--json")).stdout);
    expect(json.credit).toBe("© OpenStreetMap contributors");
    expect(json.places[0]).toMatchObject({ lat: 40.7016914, lon: -73.9914643 });
    expect(requests.map((req) => req.url)).toEqual(Array(2).fill("/api?q=Brooklyn+Bridge&limit=5"));
  });

  it("answers coordinates without a request, also when the first one is negative", async () => {
    for (const args of [["40.7061, -73.9969"], ["40.7061", "-73.9969"], ["40.7061° N, 73.9969° W"]])
      expect((await place({ searchUrl: url }, ...args)).stdout, args.join(" ")).toBe("40.7061,-73.9969\n");
    for (const args of [["-33.86,151.21"], ["-33.86", "151.21"], ["--json", "-33.86, 151.21"]])
      expect((await place({ searchUrl: false }, ...args)).stdout, args.join(" ")).toContain("-33.86");
    await expect(place({ searchUrl: url }, "95, 10")).rejects.toThrow("latitude");
    expect(requests).toEqual([]);
  });

  it("gives an error when the search is off or has no text", async () => {
    await expect(place({ searchUrl: false }, "Brooklyn Bridge")).rejects.toThrow("searchUrl");
    await expect(place({ searchUrl: url })).rejects.toThrow("place <text>");
    expect(requests).toEqual([]);
  });

  it("accepts a web address or false", async () => {
    expect((await loadConfig((await withConfig({ searchUrl: url })).file, {})).searchUrl).toBe(url);
    expect((await loadConfig((await withConfig({ searchUrl: false })).file, {})).searchUrl).toBe(false);
    for (const searchUrl of ["file:///etc/passwd", "photon", true])
      await expect(loadConfig((await withConfig({ searchUrl })).file, {})).rejects.toThrow("searchUrl");
  });
});
