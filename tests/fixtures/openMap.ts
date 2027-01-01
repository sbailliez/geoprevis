import { deflateSync } from "node:zlib";
import type { Net } from "../../server/openCity/download.ts";
import { moveBy } from "../../src/core/geo.ts";

/** The center of the small map. All positions below are meters to the east and to the north of it. */
export const CENTER = { lat: 40.7, lon: -74, heightM: 0 };
/** The ground of the small map, in meters above sea level. */
export const GROUND_M = 12;

type Meters = [east: number, north: number];
type Tags = Record<string, string>;

export const place = ([east, north]: Meters) => {
  const { lat, lon } = moveBy(CENTER, north, east);
  return { lat, lon };
};

/** A line on the map, as Overpass gives it with `out body geom`. */
export const line = (id: number, tags: Tags, points: Meters[], nodes?: number[]) => ({
  type: "way",
  id,
  tags,
  nodes: nodes ?? points.map((_, i) => id * 100 + i),
  geometry: points.map(place),
});

export const square = ([east, north]: Meters, size: number): Meters[] => {
  const half = size / 2;
  return [
    [east - half, north - half],
    [east + half, north - half],
    [east + half, north + half],
    [east - half, north + half],
    [east - half, north - half],
  ];
};

export const building = (id: number, center: Meters, size: number, tags: Tags) =>
  line(id, { building: "yes", ...tags }, square(center, size));

const word = (value: number): Buffer => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};
const chunk = (name: string, data: Buffer): Buffer =>
  Buffer.concat([word(data.length), Buffer.from(name, "latin1"), data, Buffer.alloc(4)]);

/** A PNG picture. Each row starts with the number of its filter. The reader does not use the checksums. */
export function png(size: number, rows: number[][], color = 2): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", Buffer.concat([word(size), word(size), Buffer.from([8, color, 0, 0, 0])])),
    chunk("IDAT", deflateSync(Buffer.from(rows.flat()))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A terrain tile with one height. */
export function terrainTile(heightM: number): Buffer {
  const value = heightM + 32768;
  const pixel = [Math.floor(value / 256), Math.floor(value) % 256, 0];
  const row = [0, ...Array.from({ length: 256 }, () => pixel).flat()];
  return png(
    256,
    Array.from({ length: 256 }, () => row),
  );
}

/** Connections that never go to the network. `requests` and `waits` contain what the code asked for. */
export function fakeNet(elements: unknown[], answers: Response[] = []) {
  const requests: { url: string; init: RequestInit }[] = [];
  const waits: number[] = [];
  const net: Net = {
    fetch: async (url, init) => {
      requests.push({ url, init });
      const next = answers.shift();
      if (next) return next;
      if (url.endsWith(".png")) return new Response(new Uint8Array(terrainTile(GROUND_M)));
      return Response.json({ elements });
    },
    wait: async (ms) => {
      waits.push(ms);
    },
    log: () => undefined,
  };
  return { net, requests, waits };
}
