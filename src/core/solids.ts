import type { Part, Size } from "./model.ts";

/** Closed solids from cross-sections. x = right, y = front, z = up. */
export type Point = [x: number, y: number, z: number];
export type Solid = Extract<Part, { kind: "solid" }>;

export const size = (length: number, width: number, height: number): Size => ({ length, width, height });

const MM = 1000;
const rounded = (value: number): number => Math.round(value * MM) / MM;

function volume(points: readonly Point[], faces: readonly number[][]): number {
  let sum = 0;
  for (const face of faces)
    for (let i = 1; i + 1 < face.length; i++) {
      const [a, b, c] = [points[face[0] ?? 0], points[face[i] ?? 0], points[face[i + 1] ?? 0]];
      if (!a || !b || !c) continue;
      sum +=
        a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
  return sum / 6;
}

/**
 * Connects the cross-sections. All must have the same number of points, in the same order, and each must be convex.
 * With `loop`, the last section connects to the first, as in a tire.
 */
export function loft(rings: Point[][], color: string, opacity = 1, loop = false): Solid {
  const n = rings[0]?.length ?? 0;
  const points = rings.flat().map((p) => p.map(rounded) as Point);
  const faces: number[][] = [];
  const count = loop ? rings.length : rings.length - 1;
  for (let r = 0; r < count; r++)
    for (let i = 0; i < n; i++) {
      const next = ((r + 1) % rings.length) * n;
      const j = (i + 1) % n;
      faces.push([r * n + i, r * n + j, next + j, next + i]);
    }
  if (!loop) {
    const last = (rings.length - 1) * n;
    faces.push(Array.from({ length: n }, (_, i) => n - 1 - i));
    faces.push(Array.from({ length: n }, (_, i) => last + i));
  }
  // The faces must turn counterclockwise when you look at them from outside.
  if (volume(points, faces) < 0) for (const face of faces) face.reverse();
  return { kind: "solid", points, faces, color, opacity };
}

/** One cross-section of a body that goes along the y axis. */
export interface Station {
  y: number;
  width: number;
  height: number;
  /** Height of the center. */
  z: number;
  x?: number;
}

/** `corner` 1 is an ellipse. A smaller value is nearer to a rectangle. */
export function body(stations: Station[], color: string, corner = 1, opacity = 1, sides = 16): Solid {
  const curve = (v: number) => Math.sign(v) * Math.abs(v) ** corner;
  return loft(
    stations.map(({ y, width, height, z, x = 0 }) =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * 2 * Math.PI;
        return [
          x + (curve(Math.cos(angle)) * width) / 2,
          y,
          z + (curve(Math.sin(angle)) * height) / 2,
        ] as Point;
      }),
    ),
    color,
    opacity,
  );
}

/** A convex outline from above, with a constant thickness. */
export const slab = (outline: [x: number, y: number][], bottom: number, top: number, color: string): Solid =>
  loft(
    [bottom, top].map((z) => outline.map(([x, y]) => [x, y, z] as Point)),
    color,
  );

/** A convex outline from the side, with a constant width. */
export const profile = (outline: [y: number, z: number][], width: number, color: string, x = 0): Solid =>
  loft(
    [x - width / 2, x + width / 2].map((at) => outline.map(([y, z]) => [at, y, z] as Point)),
    color,
  );

/** A block with vertical sides or with sloped sides. */
export interface Level {
  z: number;
  width: number;
  rear: number;
  front: number;
  x?: number;
}
export const tower = (levels: Level[], color: string, opacity = 1): Solid =>
  loft(
    levels.map(({ z, width, rear, front, x = 0 }) => [
      [x - width / 2, rear, z],
      [x + width / 2, rear, z],
      [x + width / 2, front, z],
      [x - width / 2, front, z],
    ]),
    color,
    opacity,
  );

export const cuboid = (
  { length, width, height }: Size,
  color: string,
  { x = 0, y = 0, bottom = 0 } = {},
  opacity = 1,
): Solid =>
  tower(
    [bottom, bottom + height].map((z) => ({ z, width, x, rear: y - length / 2, front: y + length / 2 })),
    color,
    opacity,
  );

type Vector = readonly [number, number, number];
const cross = (a: Vector, b: Vector): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: Vector): Point => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** A round bar between two points. */
export function rod(
  from: Point,
  to: Point,
  radius: number,
  color: string,
  { end = radius, sides = 8, opacity = 1 } = {},
): Solid {
  const axis = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  const u = unit(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const v = cross(axis, u);
  const ring = (center: Point, r: number) =>
    Array.from({ length: sides }, (_, i) => {
      const angle = (i / sides) * 2 * Math.PI;
      const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
      return center.map((at, k) => at + c * (u[k] ?? 0) + s * (v[k] ?? 0)) as Point;
    });
  return loft([ring(from, radius), ring(to, end)], color, opacity);
}

/** A wheel on the ground, across the direction of travel. */
export const wheel = (x: number, y: number, radius: number, width: number, color = "#111827", z = radius) =>
  rod([x - width / 2, y, z], [x + width / 2, y, z], radius, color, { sides: 16 });

/** A ring that stands on the ground, as a bicycle tire. */
export function tire(y: number, radius: number, thickness: number, color = "#111827"): Solid {
  const t = thickness / 2;
  const ring = (angle: number): Point[] =>
    [
      [-t, radius - thickness],
      [t, radius - thickness],
      [t, radius],
      [-t, radius],
    ].map(([x = 0, r = 0]) => [x, y + Math.cos(angle) * r, radius + Math.sin(angle) * r]);
  return loft(
    Array.from({ length: 16 }, (_, i) => ring((i / 16) * 2 * Math.PI)),
    color,
    1,
    true,
  );
}

/** Moves a part. */
export function shift(part: Part, x: number, y: number, z = 0): Part {
  const move = ([a, b, c]: readonly number[]): Point => [(a ?? 0) + x, (b ?? 0) + y, (c ?? 0) + z];
  if (part.kind === "solid") return { ...part, points: part.points.map(move) };
  if (part.kind === "line") return { ...part, from: move(part.from), to: move(part.to) };
  return { ...part, center: move(part.center) };
}

/** The same part on the left and on the right. */
export const both = (make: (side: 1 | -1) => Part): Part[] => [make(-1), make(1)];

/** Direction of a face from outside. */
export function faceNormal(points: readonly Vector[], face: readonly number[]): Point {
  const sum: Point = [0, 0, 0];
  for (let i = 0; i < face.length; i++) {
    const a = points[face[i] ?? 0];
    const b = points[face[(i + 1) % face.length] ?? 0];
    if (!a || !b) continue;
    const c = cross(a, b);
    for (const k of [0, 1, 2] as const) sum[k] += c[k];
  }
  return unit(sum);
}

const SHARP = Math.cos((35 * Math.PI) / 180);

/** The edges where the surface turns by more than 35 degrees. The others would hide a small shape in lines. */
export function sharpEdges({ points, faces }: Pick<Solid, "points" | "faces">): [number, number][] {
  const sides = new Map<string, { edge: [number, number]; normals: Point[] }>();
  for (const face of faces) {
    const normal = faceNormal(points, face);
    if (!Math.hypot(...normal)) continue;
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] ?? a;
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      const side = sides.get(key) ?? { edge: [a, b], normals: [] };
      side.normals.push(normal);
      sides.set(key, side);
    });
  }
  return [...sides.values()]
    .filter(({ normals: [m, n] }) => !m || !n || m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < SHARP)
    .map(({ edge }) => edge);
}
