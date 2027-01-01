import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { localFrame, toEarthCentered } from "../src/core/geo.ts";

/** A fictional city for the sample project and the pictures of the documentation. It contains no Google data. */
export const DEMO_CITY = { lat: 40.7, lon: -74, heightM: -29 };
/** The water is 3 m below the streets. */
export const WATER_M = -3;

type Vec = [number, number, number];
type Rgb = readonly [number, number, number];
type Quad = [Vec, Vec, Vec, Vec];

const AVENUE = { pitch: 110, road: 26 };
const STREET = { pitch: 80, road: 16 };
const SHORE_EAST = 5 * AVENUE.pitch + 15;
const HALF_M = 2500;
const WALLS: Rgb[] = [
  [0.72, 0.66, 0.58],
  [0.62, 0.38, 0.3],
  [0.55, 0.6, 0.66],
  [0.78, 0.76, 0.72],
  [0.42, 0.5, 0.58],
  [0.68, 0.52, 0.42],
];
/** Light from the south-west: top, south, north, east, west. */
const LIGHT = { top: 1, south: 0.92, north: 0.55, east: 0.66, west: 0.82 };

class Mesh {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  quad(points: Quad, color: Rgb, light = 1): void {
    const base = this.positions.length / 3;
    for (const [east, north, up] of points) {
      // In a GLB file, y is up and -z is north.
      this.positions.push(east, up, -north);
      // The colors of this file are for a screen. A GLB file has linear colors.
      this.colors.push(...color.map((c) => (c * light) ** 2.2), 1);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** A horizontal plate from west, south to east, north. */
  plate(w: number, s: number, e: number, n: number, up: number, color: Rgb): void {
    this.quad(
      [
        [w, s, up],
        [e, s, up],
        [e, n, up],
        [w, n, up],
      ],
      color,
      LIGHT.top,
    );
  }

  box(w: number, s: number, e: number, n: number, low: number, high: number, color: Rgb): void {
    const wall = (a: [number, number], b: [number, number], light: number): void =>
      this.quad(
        [
          [...a, low],
          [...b, low],
          [...b, high],
          [...a, high],
        ],
        color,
        light,
      );
    this.plate(w, s, e, n, high, color);
    wall([w, s], [e, s], LIGHT.south);
    wall([e, n], [w, n], LIGHT.north);
    wall([e, s], [e, n], LIGHT.east);
    wall([w, n], [w, s], LIGHT.west);
  }
}

/** Gives the same numbers each time, so the city and the pictures do not change. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function tower(mesh: Mesh, w: number, s: number, e: number, n: number, height: number, color: Rgb): void {
  mesh.box(w, s, e, n, 0, height, color);
  const glass: Rgb = [color[0] * 0.42, color[1] * 0.46, color[2] * 0.55];
  const out = 0.15;
  for (let up = 4.5; up < height - 3; up += 3.8)
    mesh.box(w - out, s - out, e + out, n + out, up, up + 1.9, glass);
  // Piers divide the glass into windows.
  const pier = 0.3;
  for (let x = w; x <= e + 0.01; x += (e - w) / Math.max(2, Math.round((e - w) / 5)))
    for (const y of [s, n]) mesh.box(x - 0.6, y - pier, x + 0.6, y + pier, 0, height, color);
  for (let y = s; y <= n + 0.01; y += (n - s) / Math.max(2, Math.round((n - s) / 5)))
    for (const x of [w, e]) mesh.box(x - pier, y - 0.6, x + pier, y + 0.6, 0, height, color);
  const [cx, cy] = [(w + e) / 2, (s + n) / 2];
  mesh.box(cx - 4, cy - 3, cx + 4, cy + 3, height, height + 4, [0.5, 0.5, 0.5]);
}

function tree(mesh: Mesh, x: number, y: number, size: number): void {
  mesh.box(x - 0.2, y - 0.2, x + 0.2, y + 0.2, 0, size * 0.4, [0.35, 0.25, 0.18]);
  for (const [r, low, high] of [
    [0.3, 0.3, 0.55],
    [0.38, 0.5, 0.8],
    [0.22, 0.8, 1],
  ] as const)
    mesh.box(
      x - r * size,
      y - r * size,
      x + r * size,
      y + r * size,
      low * size,
      high * size,
      [0.25, 0.42, 0.2],
    );
}

function build(): Mesh {
  const mesh = new Mesh();
  const next = random(7);
  mesh.plate(SHORE_EAST, -HALF_M, HALF_M, HALF_M, WATER_M, [0.17, 0.3, 0.38]);
  mesh.box(-HALF_M, -HALF_M, SHORE_EAST, HALF_M, WATER_M - 2, 0, [0.24, 0.25, 0.27]);
  for (let column = -6; column < 5; column++) {
    const w = column * AVENUE.pitch + AVENUE.road / 2;
    const e = (column + 1) * AVENUE.pitch - AVENUE.road / 2;
    for (const lane of [-6.5, 0, 6.5])
      for (let y = -700; y < 1100; y += 12)
        mesh.plate(
          w - AVENUE.road / 2 + lane - 0.1,
          y,
          w - AVENUE.road / 2 + lane + 0.1,
          y + 5,
          0.03,
          [0.8, 0.8, 0.75],
        );
    for (let row = -9; row < 14; row++) {
      const s = row * STREET.pitch + STREET.road / 2;
      const n = (row + 1) * STREET.pitch - STREET.road / 2;
      mesh.box(w, s, e, n, 0, 0.15, [0.56, 0.55, 0.53]);
      for (let x = w - AVENUE.road + 2; x < w - 1; x += 1.6)
        mesh.plate(x, s - 4.5, x + 0.7, s - 1.5, 0.03, [0.85, 0.85, 0.82]);
      if (column >= 0 && column < 2 && row >= -3 && row < 0) {
        mesh.plate(w + 3, s + 3, e - 3, n - 3, 0.2, [0.36, 0.5, 0.25]);
        for (let i = 0; i < 16; i++)
          tree(mesh, w + 6 + next() * (e - w - 12), s + 6 + next() * (n - s - 12), 7 + next() * 6);
        continue;
      }
      for (let x = w + 4; x < e; x += 11) tree(mesh, x, s + 1.6, 5 + next() * 2);
      const center = Math.exp(-(((column + 0.5) / 3) ** 2) - ((row - 2) / 5) ** 2);
      const parts = next() < 0.45 ? 1 : 2;
      const width = (e - w - 8) / parts;
      for (let part = 0; part < parts; part++) {
        const left = w + 4 + part * width;
        const color = WALLS[Math.floor(next() * WALLS.length)] ?? [0.7, 0.7, 0.7];
        const height = 16 + next() * 34 + center * (40 + next() * 190);
        const back = parts === 1 && height > 90 ? 9 : 0;
        if (back) tower(mesh, left, s + 4, left + width - 1, n - 4, height * 0.45, color);
        tower(mesh, left + back, s + 4 + back, left + width - 1 - back, n - 4 - back, height, color);
      }
    }
  }
  // Piers
  for (const y of [-420, -250, 60])
    mesh.box(SHORE_EAST - 5, y - 14, SHORE_EAST + 150, y + 14, WATER_M - 1, 0.3, [0.5, 0.48, 0.45]);
  // The opposite shore
  mesh.box(1750, -HALF_M, HALF_M, HALF_M, WATER_M - 1, 0, [0.35, 0.4, 0.3]);
  for (let i = 0; i < 150; i++) {
    const [x, y] = [1780 + next() * 600, -1900 + next() * 3800];
    mesh.box(
      x,
      y,
      x + 25 + next() * 30,
      y + 25 + next() * 30,
      0,
      12 + next() * 50,
      WALLS[i % WALLS.length] ?? [0.7, 0.7, 0.7],
    );
  }
  return mesh;
}

export async function writeDemoCity(dir: string): Promise<void> {
  const mesh = build();
  const { east, north, up } = localFrame(DEMO_CITY);
  const boundingVolume = { box: [0, 0, 150, HALF_M, 0, 0, 0, HALF_M, 0, 0, 0, 160] };
  const tileset = {
    asset: { version: "1.1" },
    geometricError: 500,
    root: {
      transform: [...east, 0, ...north, 0, ...up, 0, ...toEarthCentered(DEMO_CITY), 1],
      boundingVolume,
      geometricError: 0,
      refine: "REPLACE",
      content: { uri: "city.glb" },
    },
  };
  await writeFile(join(dir, "city.glb"), toGlb(mesh));
  await writeFile(join(dir, "tileset.json"), JSON.stringify(tileset));
}

function toGlb({ positions, colors, indices }: Mesh): Buffer {
  const parts = [new Float32Array(positions), new Float32Array(colors), new Uint32Array(indices)].map((a) =>
    Buffer.from(a.buffer),
  );
  let offset = 0;
  const bufferViews = parts.map((part, i) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: part.length, target: i === 2 ? 34963 : 34962 };
    offset += part.length;
    return view;
  });
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3] ?? value, value);
    max[i % 3] = Math.max(max[i % 3] ?? value, value);
  });
  const count = positions.length / 3;
  const json = {
    asset: { version: "2.0" },
    extensionsUsed: ["KHR_materials_unlit"],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    materials: [{ doubleSided: true, extensions: { KHR_materials_unlit: {} } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
    buffers: [{ byteLength: offset }],
    bufferViews,
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count, type: "VEC4" },
      { bufferView: 2, componentType: 5125, count: indices.length, type: "SCALAR" },
    ],
  };
  const text = JSON.stringify(json);
  const head = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const binary = Buffer.concat(parts);
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer);
  return Buffer.concat([
    words(0x46546c67, 2, 28 + head.length + binary.length),
    words(head.length, 0x4e4f534a),
    head,
    words(binary.length, 0x004e4942),
    binary,
  ]);
}
