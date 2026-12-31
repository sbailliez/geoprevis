import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { localFrame, toEarthCentered } from "../../src/core/geo.ts";

/** The ground of the small city is at this height. A tower of 100 m is 200 m north of the center. */
export const CITY = { lat: 40.7, lon: -74, heightM: 10 };
const HALF_GROUND_M = 500;

type Box = [east: number, north: number, up: number, width: number, depth: number, height: number];

/**
 * Writes a tileset with a ground plate and a tower. Its coarse tile is a plate that is 30 m too high. The empty
 * tiles in a linked tileset stop Cesium at the coarse tile when the build does not repair it.
 */
export async function writeCity(dir: string): Promise<void> {
  const boxes: Box[] = [
    [0, 0, -5, HALF_GROUND_M * 2, HALF_GROUND_M * 2, 5],
    [0, 200, 0, 40, 40, 100],
  ];
  const { east, north, up } = localFrame(CITY);
  const origin = toEarthCentered(CITY);
  const boundingVolume = { box: [0, 0, 50, HALF_GROUND_M, 0, 0, 0, HALF_GROUND_M, 0, 0, 0, 60] };
  const fine = { boundingVolume, geometricError: 0, content: { uri: "city.glb" } };
  const tileset = {
    asset: { version: "1.1" },
    geometricError: 500,
    root: {
      transform: [...east, 0, ...north, 0, ...up, 0, ...origin, 1],
      boundingVolume,
      geometricError: 500,
      refine: "REPLACE",
      content: { uri: "coarse.glb" },
      children: [fine, { boundingVolume, geometricError: 500, content: { uri: "empty.json" } }],
    },
  };
  await writeFile(join(dir, "city.glb"), makeGlb(boxes));
  const plate = HALF_GROUND_M * 2;
  await writeFile(join(dir, "coarse.glb"), makeGlb([[0, 0, 25, plate, plate, 5]]));
  await writeFile(join(dir, "tileset.json"), JSON.stringify(tileset));
  const empty = {
    asset: { version: "1.1" },
    geometricError: 500,
    root: {
      boundingVolume,
      geometricError: 500,
      refine: "REPLACE",
      children: [
        { boundingVolume, geometricError: 0 },
        { boundingVolume, geometricError: 0.001, children: [fine] },
      ],
    },
  };
  await writeFile(join(dir, "empty.json"), JSON.stringify(empty));
}

function makeGlb(boxes: Box[]): Buffer {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [e, n, u, width, depth, height] of boxes) {
    const base = positions.length / 3;
    // In a GLB file, y is up and -z is north.
    for (const x of [e - width / 2, e + width / 2])
      for (const y of [n - depth / 2, n + depth / 2])
        for (const z of [u, u + height]) positions.push(x, z, -y);
    const faces = [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 5, 7, 3],
    ] as const;
    for (const [a, b, c, d] of faces) indices.push(...[a, b, c, a, c, d].map((i) => base + i));
  }
  const vertexBytes = Buffer.from(new Float32Array(positions).buffer);
  const indexBytes = Buffer.from(new Uint32Array(indices).buffer);
  const axis = (i: number) => positions.filter((_, at) => at % 3 === i);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    materials: [
      { doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.6, 0.6, 0.6, 1], metallicFactor: 0 } },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    buffers: [{ byteLength: vertexBytes.length + indexBytes.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: vertexBytes.length, target: 34962 },
      { buffer: 0, byteOffset: vertexBytes.length, byteLength: indexBytes.length, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: positions.length / 3,
        type: "VEC3",
        min: [0, 1, 2].map((i) => Math.min(...axis(i))),
        max: [0, 1, 2].map((i) => Math.max(...axis(i))),
      },
      { bufferView: 1, componentType: 5125, count: indices.length, type: "SCALAR" },
    ],
  };
  const text = JSON.stringify(json);
  const jsonBytes = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const binary = Buffer.concat([vertexBytes, indexBytes]);
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer);
  const total = 12 + 8 + jsonBytes.length + 8 + binary.length;
  return Buffer.concat([
    words(0x46546c67, 2, total),
    words(jsonBytes.length, 0x4e4f534a),
    jsonBytes,
    words(binary.length, 0x004e4942),
    binary,
  ]);
}
