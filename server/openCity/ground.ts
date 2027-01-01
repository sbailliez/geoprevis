import { lightOf, type Mesh, normalOf, type Position } from "./mesh.ts";
import {
  distance,
  edges,
  intersect,
  type Point,
  type Polygon,
  type Ring,
  subtract,
  type Triangle,
  triangulate,
} from "./polygon.ts";
import type { Rgb } from "./tags.ts";

/** The ground has a height at each corner of these squares. */
export const CELL_M = 10;
/** One file contains a square of 30 cells. */
export const CELLS_PER_TILE = 30;
export const TILE_M = CELL_M * CELLS_PER_TILE;
/** The shore and a pier stay above the water by these heights. */
const SHORE_M = 0.8;
export const PIER_M = 2;
/** The colored areas are above the ground, so that two surfaces never have the same height. */
export const PARK_ABOVE_M = 0.06;
export const ROAD_ABOVE_M = 0.14;

const GROUND: Rgb = [0.6, 0.59, 0.57];
const WATER: Rgb = [0.3, 0.45, 0.55];
const QUAY: Rgb = [0.5, 0.49, 0.47];
/** Outside the area, the map is not known. This color looks like haze above land and above water. */
const AROUND: Rgb = [0.6, 0.66, 0.7];
/** The distance to the horizon from a height of 160 m is 45 km. */
const AROUND_M = [0, 1000, 3000, 7000, 15_000, 27_000, 42_000];

export interface WaterBody {
  /** The shore. */
  polygons: Polygon[];
  /** The surface. Without it, the polygons give the surface. */
  triangles?: Triangle[];
  /** Meters above sea level. */
  levelM: number;
}

interface Wet {
  levelM: number;
  triangles: Triangle[];
}

export type MeshAt = (x: number, y: number) => Mesh;

/** The land and the water. All heights are above sea level. */
export class Ground {
  readonly columns: number;
  readonly rows: number;
  private readonly heights: Float64Array;
  private readonly wet = new Map<number, Wet>();
  /** The land of a cell with water, for the two halves of the cell. Other cells are complete. */
  private readonly land = new Map<number, [lower: Ring[], upper: Ring[]]>();
  private readonly water: WaterBody[];

  constructor(
    width: number,
    height: number,
    water: WaterBody[],
    elevation: (x: number, y: number) => number,
  ) {
    this.columns = Math.max(1, Math.ceil(width / CELL_M));
    this.rows = Math.max(1, Math.ceil(height / CELL_M));
    this.water = water;
    for (const { polygons, triangles, levelM } of water)
      for (const triangle of triangles ?? polygons.flatMap((polygon) => triangulate(polygon) ?? []))
        this.addWater(triangle, levelM);
    for (const [cell, { triangles }] of this.wet) {
      const halves = this.halves(cell).map((half) =>
        triangles.reduce<Ring[]>((parts, t) => parts.flatMap((part) => subtract(part, t)), [half]),
      );
      this.land.set(cell, halves as [Ring[], Ring[]]);
    }
    this.heights = this.makeHeights(elevation);
  }

  private addWater(triangle: Triangle, levelM: number): void {
    this.cellsOf(triangle, (cell, square) => {
      if (!intersect(square, triangle)) return;
      const wet = this.wet.get(cell) ?? { levelM, triangles: [] };
      wet.levelM = Math.min(wet.levelM, levelM);
      wet.triangles.push(triangle);
      this.wet.set(cell, wet);
    });
  }

  private cellsOf(shape: readonly Point[], use: (cell: number, square: Ring) => void): void {
    const range = (axis: 0 | 1, count: number): [number, number] => {
      const values = shape.map((point) => point[axis] / CELL_M);
      return [
        Math.max(0, Math.floor(Math.min(...values))),
        Math.min(count - 1, Math.floor(Math.max(...values))),
      ];
    };
    const [left, right] = range(0, this.columns);
    const [low, high] = range(1, this.rows);
    for (let row = low; row <= high; row++)
      for (let column = left; column <= right; column++) {
        const [x, y] = [column * CELL_M, row * CELL_M];
        const square: Ring = [
          [x, y],
          [x + CELL_M, y],
          [x + CELL_M, y + CELL_M],
          [x, y + CELL_M],
        ];
        use(row * this.columns + column, square);
      }
  }

  /** A cell has two triangles. Their common side goes from the south-west to the north-east. */
  private halves(cell: number): [Ring, Ring] {
    const x = (cell % this.columns) * CELL_M;
    const y = Math.floor(cell / this.columns) * CELL_M;
    const far: Point = [x + CELL_M, y + CELL_M];
    return [
      [[x, y], [x + CELL_M, y], far],
      [[x, y], far, [x, y + CELL_M]],
    ];
  }

  /**
   * The terrain data near a shore is a mix of the land and of the bottom of the water. So the land at the shore is
   * above the water, and a corner in the water has the height of the land near it.
   */
  private makeHeights(elevation: (x: number, y: number) => number): Float64Array {
    const across = this.columns + 1;
    const count = across * (this.rows + 1);
    const heights = new Float64Array(count);
    const unknown = new Set<number>();
    for (let i = 0; i < count; i++) {
      const [column, row] = [i % across, Math.floor(i / across)];
      const near = [
        [column - 1, row - 1],
        [column, row - 1],
        [column - 1, row],
        [column, row],
      ].flatMap(([c = 0, r = 0]) =>
        c < 0 || r < 0 || c >= this.columns || r >= this.rows
          ? []
          : [this.wet.get(r * this.columns + c)?.levelM],
      );
      const levels = near.filter((level) => level !== undefined);
      const [x, y] = [column * CELL_M, row * CELL_M];
      const measured = elevation(x, y);
      if (!levels.length) heights[i] = measured;
      else if (this.isWet(x, y)) unknown.add(i);
      else heights[i] = Math.max(measured, Math.max(...levels) + SHORE_M);
    }
    for (let step = 0; step < 3; step++) {
      const found = [...unknown].flatMap((i) => {
        const column = i % across;
        const near = [
          column > 0 ? i - 1 : i,
          column < across - 1 ? i + 1 : i,
          i >= across ? i - across : i,
          i + across < count ? i + across : i,
        ].filter((k) => !unknown.has(k));
        return near.length
          ? [[i, near.reduce((sum, k) => sum + (heights[k] as number), 0) / near.length] as const]
          : [];
      });
      for (const [i, height] of found) {
        heights[i] = height;
        unknown.delete(i);
      }
    }
    for (const i of unknown)
      heights[i] = (this.levelAt((i % across) * CELL_M, Math.floor(i / across) * CELL_M) ?? 0) + SHORE_M;
    return heights;
  }

  private cellAt(x: number, y: number): number {
    const column = Math.min(this.columns - 1, Math.max(0, Math.floor(x / CELL_M)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL_M)));
    return row * this.columns + column;
  }

  private levelAt(x: number, y: number): number | undefined {
    return this.wet.get(this.cellAt(x, y))?.levelM;
  }

  isWet(x: number, y: number): boolean {
    const wet = this.wet.get(this.cellAt(x, y));
    return Boolean(
      wet?.triangles.some(([a, b, c]) =>
        [
          [a, b],
          [b, c],
          [c, a],
        ].every(([p, q]) => {
          const [from, to] = [p as Point, q as Point];
          return (to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]) >= 0;
        }),
      ),
    );
  }

  /** The height of the land on the exact triangles of the mesh. In the water, it is the land near it. */
  landAt(x: number, y: number): number {
    const cell = this.cellAt(x, y);
    const [column, row] = [cell % this.columns, Math.floor(cell / this.columns)];
    const u = Math.min(1, Math.max(0, x / CELL_M - column));
    const v = Math.min(1, Math.max(0, y / CELL_M - row));
    return this.planeAt(column, row, u, v, u >= v);
  }

  private planeAt(column: number, row: number, u: number, v: number, lower: boolean): number {
    const corner = (c: number, r: number): number =>
      this.heights[(row + r) * (this.columns + 1) + column + c] as number;
    const [start, end] = [corner(0, 0), corner(1, 1)];
    const side = lower ? corner(1, 0) : corner(0, 1);
    return lower
      ? start + (side - start) * u + (end - side) * v
      : start + (end - side) * u + (side - start) * v;
  }

  /** What a building or a person stands on: the land, or a pier in the water. */
  standAt(x: number, y: number): number {
    return this.isWet(x, y) ? (this.levelAt(x, y) ?? 0) + PIER_M : this.landAt(x, y);
  }

  /** The height of the land or of the water. */
  lowestAt(x: number, y: number): number {
    return this.isWet(x, y) ? (this.levelAt(x, y) ?? 0) : this.landAt(x, y);
  }

  draw(meshAt: MeshAt): void {
    const shared = new WeakMap<Mesh, Map<number, number>>();
    for (let cell = 0; cell < this.columns * this.rows; cell++) {
      const [column, row] = [cell % this.columns, Math.floor(cell / this.columns)];
      const mesh = meshAt((column + 0.5) * CELL_M, (row + 0.5) * CELL_M);
      const wet = this.wet.get(cell);
      if (wet) {
        const [x, y, h] = [column * CELL_M, row * CELL_M, wet.levelM];
        // The water fills the complete cell. The land is above it, so there is no gap at the shore.
        mesh.face(
          [
            [x, y, h],
            [x + CELL_M, y, h],
            [x + CELL_M, y + CELL_M, h],
            [x, y + CELL_M, h],
          ],
          WATER,
        );
        this.landOf(cell, (part, lift) => mesh.face(part.map(lift(0)), GROUND));
        continue;
      }
      const known = shared.get(mesh) ?? new Map<number, number>();
      shared.set(mesh, known);
      const corner = (c: number, r: number): number => {
        const key = (row + r) * (this.columns + 1) + column + c;
        const index = known.get(key) ?? this.addCorner(mesh, column + c, row + r);
        known.set(key, index);
        return index;
      };
      const [a, b, c, d] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      mesh.indices.push(a, b, c, a, c, d);
    }
    this.drawQuays(meshAt);
  }

  /** A flat plate from the edge of the city to the horizon, so that the picture has no black hole. */
  drawSurroundings(mesh: Mesh): void {
    const [width, height] = [this.columns * CELL_M, this.rows * CELL_M];
    const border: Point[] = [
      ...Array.from({ length: this.columns }, (_, i): Point => [i * CELL_M, 0]),
      ...Array.from({ length: this.rows }, (_, i): Point => [width, i * CELL_M]),
      ...Array.from({ length: this.columns }, (_, i): Point => [width - i * CELL_M, height]),
      ...Array.from({ length: this.rows }, (_, i): Point => [0, height - i * CELL_M]),
    ];
    const low = Math.min(...border.map((point) => this.lowestAt(...point))) - 0.5;
    for (const [a, b] of edges(border))
      mesh.face(
        [
          [...a, low],
          [...b, low],
          [...b, this.landAt(...b)],
          [...a, this.landAt(...a)],
        ].map(([x = 0, y = 0, h = 0]) => [x, y, this.isWet(x, y) ? Math.min(h, low + 0.5) : h] as const),
        GROUND,
        0.8,
      );
    const lines = (size: number): number[] => [
      ...AROUND_M.map((meters) => -meters).reverse(),
      ...AROUND_M.map((meters) => size + meters),
    ];
    const [xs, ys] = [lines(width), lines(height)];
    for (let i = 1; i < xs.length; i++)
      for (let k = 1; k < ys.length; k++) {
        const [west, east, south, north] = [xs[i - 1], xs[i], ys[k - 1], ys[k]] as [
          number,
          number,
          number,
          number,
        ];
        if (west === 0 && south === 0) continue;
        mesh.face(
          [
            [west, south, low],
            [east, south, low],
            [east, north, low],
            [west, north, low],
          ],
          AROUND,
        );
      }
  }

  private addCorner(mesh: Mesh, column: number, row: number): number {
    const [x, y] = [column * CELL_M, row * CELL_M];
    const at = (dx: number, dy: number): Position => [x + dx, y + dy, this.landAt(x + dx, y + dy)];
    return mesh.vertex(at(0, 0), GROUND, lightOf(normalOf(at(0, 0), at(CELL_M, 0), at(0, CELL_M))));
  }

  /** Gives each part of the land of a cell, and a function that puts its points on the ground. */
  private landOf(
    cell: number,
    use: (part: Ring, lift: (above: number) => (p: Point) => Position) => void,
  ): void {
    const [column, row] = [cell % this.columns, Math.floor(cell / this.columns)];
    const halves = this.land.get(cell) ?? this.halves(cell).map((half) => [half]);
    halves.forEach((parts, half) => {
      for (const part of parts)
        use(part, (above) => ([x, y]) => [
          x,
          y,
          this.planeAt(column, row, x / CELL_M - column, y / CELL_M - row, half === 0) + above,
        ]);
    });
  }

  /** Draws a colored area that follows the ground. It stops at the water. */
  cover(shapes: readonly (readonly Point[])[], above: number, color: Rgb, meshAt: MeshAt): void {
    for (const shape of shapes)
      this.cellsOf(shape, (cell, square) => {
        if (!intersect(square, shape)) return;
        const [x, y] = square[0] as Point;
        const mesh = meshAt(x + CELL_M / 2, y + CELL_M / 2);
        this.landOf(cell, (part, lift) => {
          const common = intersect(part, shape);
          if (common) mesh.face(common.map(lift(above)), color);
        });
      });
  }

  /** A wall at the edge of the land, from the water to the ground. */
  private drawQuays(meshAt: MeshAt): void {
    const [width, height] = [this.columns * CELL_M, this.rows * CELL_M];
    for (const { polygons, levelM } of this.water)
      for (const { outer, holes } of polygons)
        for (const [a, b] of [outer, ...holes].flatMap(edges)) {
          const long = distance(a, b);
          const steps = Math.ceil(long / (CELL_M / 2));
          const at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const side = 0.3 / (long || 1);
          const [sx, sy] = [(b[1] - a[1]) * side, -(b[0] - a[0]) * side];
          for (let i = 0; i < steps; i++) {
            const [from, to, [x, y]] = [at(i / steps), at((i + 1) / steps), at((i + 0.5) / steps)];
            const isLand = (px: number, py: number): boolean =>
              px > 0 && py > 0 && px < width && py < height && !this.isWet(px, py);
            // A line in the middle of a river divides two parts of the water. It has no wall.
            if (!isLand(x + sx, y + sy) && !isLand(x - sx, y - sy)) continue;
            meshAt(x, y).face(
              [
                [...from, levelM - 0.5],
                [...to, levelM - 0.5],
                [...to, this.landAt(...to)],
                [...from, this.landAt(...from)],
              ],
              QUAY,
              0.72,
            );
          }
        }
  }
}
