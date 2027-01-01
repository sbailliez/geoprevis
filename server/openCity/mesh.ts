import { localFrame, seaLevelM, subtract, toEarthCentered, type Vec3 } from "../../src/core/geo.ts";
import type { Plane } from "./area.ts";
import type { Rgb } from "./tags.ts";

/** Meters from the south-west corner of the area, and meters above sea level. */
export type Position = readonly [x: number, y: number, h: number];

/**
 * The light of a face, as in the fictional city: it comes from the south-west. The colors contain it, because the
 * scene has no sun.
 */
export function lightOf([x, y, z]: readonly [number, number, number]): number {
  const side = Math.hypot(x, y);
  return (z > 0 ? z * z : 0) + 0.7375 * side * side - 0.08 * x - 0.185 * y + (z < -0.5 ? 0.45 : 0);
}

export function normalOf(a: Position, b: Position, c: Position): [number, number, number] {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const size = Math.hypot(x, y, z) || 1;
  return [x / size, y / size, z / size];
}

export class Mesh {
  readonly positions: number[] = [];
  /** Linear colors from 0 to 1, as a GLB file has them. */
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  vertex([x, y, h]: Position, color: Rgb, light: number): number {
    this.positions.push(x, y, h);
    for (const part of color) this.colors.push(Math.min(1, part * light) ** 2.2);
    return this.positions.length / 3 - 1;
  }

  /** A flat convex face. The points go counterclockwise when you look at the front. */
  face(points: readonly Position[], color: Rgb, light?: number): void {
    const [a, b, c] = points;
    if (!a || !b || !c) return;
    const shade = light ?? lightOf(normalOf(a, b, c));
    const first = this.positions.length / 3;
    for (const point of points) this.vertex(point, color, shade);
    for (let i = 2; i < points.length; i++) this.indices.push(first, first + i - 1, first + i);
  }
}

export interface Glb {
  bytes: Buffer;
  /** From the east, north and up axes of the tile to the center of the earth. */
  transform: number[];
  /** Center and half sizes on the axes of the tile. */
  box: number[];
}

/** Writes a mesh with coordinates from its own center, so that the small numbers of a GLB file are exact. */
export function toGlb({ positions, colors, indices }: Mesh, plane: Plane, copyright: string): Glb {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  const extend = (value: number, axis: number): void => {
    low[axis] = Math.min(low[axis] as number, value);
    high[axis] = Math.max(high[axis] as number, value);
  };
  positions.forEach((value, i) => {
    extend(value, i % 3);
  });
  const middle = (axis: number): number => ((low[axis] as number) + (high[axis] as number)) / 2;
  const onEarth = (x: number, y: number, h: number): Vec3 => {
    const place = plane.toMap(x, y);
    return toEarthCentered({ ...place, heightM: h + seaLevelM(place) });
  };
  const origin = onEarth(middle(0), middle(1), middle(2));
  const axes = localFrame(plane.toMap(middle(0), middle(1)));

  const points = new Float32Array(positions.length);
  low.fill(Infinity);
  high.fill(-Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, h] = positions.slice(i, i + 3) as [number, number, number];
    const offset = subtract(onEarth(x, y, h), origin);
    const along = (axis: Vec3): number => offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2];
    // In a GLB file, y is up and -z is north.
    points.set([along(axes.east), along(axes.up), -along(axes.north)], i);
    for (let k = 0; k < 3; k++) extend(points[i + k] as number, k);
  }
  const shades = new Uint16Array((colors.length / 3) * 4).fill(65535);
  for (let i = 0; i < colors.length; i++)
    shades[Math.floor(i / 3) * 4 + (i % 3)] = Math.round((colors[i] as number) * 65535);

  const parts = [points, shades, new Uint32Array(indices)].map((a) =>
    Buffer.from(a.buffer, a.byteOffset, a.byteLength),
  );
  let offset = 0;
  const bufferViews = parts.map((part, i) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: part.length, target: i === 2 ? 34963 : 34962 };
    offset += part.length;
    return view;
  });
  const count = points.length / 3;
  const json = {
    asset: { version: "2.0", generator: "geoprevis", copyright },
    extensionsUsed: ["KHR_materials_unlit"],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    materials: [{ extensions: { KHR_materials_unlit: {} } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
    buffers: [{ byteLength: offset }],
    bufferViews,
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: "VEC3", min: [...low], max: [...high] },
      { bufferView: 1, componentType: 5123, normalized: true, count, type: "VEC4" },
      { bufferView: 2, componentType: 5125, count: indices.length, type: "SCALAR" },
    ],
  };
  const text = Buffer.from(JSON.stringify(json));
  const head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, " ")]);
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer);
  const bytes = Buffer.concat([
    words(0x46546c67, 2, 28 + head.length + offset),
    words(head.length, 0x4e4f534a),
    head,
    words(offset, 0x004e4942),
    ...parts,
  ]);
  const half = (axis: number): number => Math.max(0.5, ((high[axis] as number) - (low[axis] as number)) / 2);
  const box = [middle(0), -middle(2), middle(1), half(0), 0, 0, 0, half(2), 0, 0, 0, half(1)];
  const transform = [...axes.east, 0, ...axes.north, 0, ...axes.up, 0, ...origin, 1];
  return { bytes, transform, box };
}
