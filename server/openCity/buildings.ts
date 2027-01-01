import { CELL_M, type Ground, type MeshAt } from "./ground.ts";
import type { Mesh, Position } from "./mesh.ts";
import type { Shape } from "./osm.ts";
import {
  centerOf,
  edges,
  innerPoint,
  inPolygon,
  inset,
  orient,
  type Point,
  type Polygon,
  polygonArea,
  type Triangle,
  triangulate,
} from "./polygon.ts";
import {
  type Heights,
  type Rgb,
  readDirection,
  readHeights,
  readMeters,
  type Tags,
  wallColor,
} from "./tags.ts";

/** The walls go below the ground, so that a slope shows no gap. */
const BELOW_M = 1;
/** With a smaller part of the outline below the building parts, the outline is also necessary. */
const COVERED = 0.85;
const INDEX_M = 100;
/** Parts of one building often have a common wall. This distance between them stops a flicker of their colors. */
const LAYER_M = 0.012;
const LAYERS = 16;

interface Building {
  id: number;
  tags: Tags;
  polygon: Polygon;
  triangles: Triangle[];
  inside: Point;
  heights: Heights;
  /** The ground below the complete building. All its parts start from the same height. */
  base: number;
  lowest: number;
  layer: number;
  /** The parts of one building have almost the same color. */
  colorId: number;
}

export interface BuildingCount {
  drawn: number;
  parts: number;
  estimated: number;
  skipped: number;
}

export function drawBuildings(
  outlines: Shape[],
  parts: Shape[],
  ground: Ground,
  meshAt: MeshAt,
  /** The highest permitted top above sea level, for the supports of a bridge. */
  limits: ReadonlyMap<number, number> = new Map(),
): BuildingCount {
  const count: BuildingCount = { drawn: 0, parts: 0, estimated: 0, skipped: 0 };
  const read = (shapes: Shape[]): Building[] =>
    shapes.flatMap(({ id, tags, polygons }) => {
      const heights = readHeights(tags);
      const found = polygons.flatMap((polygon) => {
        const triangles = heights && triangulate(polygon);
        if (!triangles) return [];
        const inside = innerPoint(triangles);
        return [
          {
            id,
            tags,
            polygon,
            triangles,
            inside,
            heights,
            layer: 0,
            colorId: id,
            ...standing(polygon, triangles, ground),
          },
        ];
      });
      if (!found.length) count.skipped += 1;
      const { columns, rows } = ground;
      return found.filter(
        ({ inside: [x, y] }) => x >= 0 && y >= 0 && x < columns * CELL_M && y < rows * CELL_M,
      );
    });
  const buildings = read(outlines);
  const pieces = read(parts);

  const index = new Map<string, Building[]>();
  for (const building of buildings) {
    const xs = building.polygon.outer.map(([x]) => Math.floor(x / INDEX_M));
    const ys = building.polygon.outer.map(([, y]) => Math.floor(y / INDEX_M));
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++)
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++)
        index.set(`${x},${y}`, [...(index.get(`${x},${y}`) ?? []), building]);
  }
  const partsOf = new Map<Building, Building[]>();
  for (const part of pieces) {
    const [x, y] = part.inside;
    const near = index.get(`${Math.floor(x / INDEX_M)},${Math.floor(y / INDEX_M)}`) ?? [];
    const owner = near.find((building) => inPolygon(part.inside, building.polygon));
    if (owner) {
      const others = partsOf.get(owner) ?? [];
      part.layer = 1 + (others.length % LAYERS);
      partsOf.set(owner, [...others, part]);
      [part.base, part.lowest, part.colorId] = [owner.base, owner.lowest, owner.id];
    }
    drawBlock(part, meshAt);
    count.parts += 1;
  }
  for (const building of buildings) {
    count.drawn += 1;
    const highest = limits.get(building.id);
    if (highest !== undefined) building.heights.top = Math.min(building.heights.top, highest - building.base);
    if (building.heights.top <= building.heights.min) continue;
    const own = partsOf.get(building);
    if (own) {
      const covered = coveredPart(building, own);
      if (covered >= COVERED) continue;
      // The parts show only the top or one side. The outline then shows the lower part of the building.
      const limit = Math.min(...own.map(({ heights: { min, top } }) => (min > 0 ? min : top)));
      building.heights.top = Math.min(building.heights.top, limit);
      if (building.heights.top - building.heights.min < 0.1) continue;
    }
    if (building.heights.estimated) count.estimated += 1;
    drawBlock(building, meshAt);
  }
  return count;
}

function standing(polygon: Polygon, triangles: Triangle[], ground: Ground): { base: number; lowest: number } {
  const points = [...polygon.outer, ...triangles.map(centerOf)];
  return {
    base: Math.min(...points.map(([x, y]) => ground.standAt(x, y))),
    lowest: Math.min(...points.map(([x, y]) => ground.lowestAt(x, y))),
  };
}

/** The part of the outline with a building part above or below it, from a sample of points. */
function coveredPart(building: Building, parts: Building[]): number {
  const xs = building.polygon.outer.map(([x]) => x);
  const ys = building.polygon.outer.map(([, y]) => y);
  const [left, low] = [Math.min(...xs), Math.min(...ys)];
  const step = Math.max(1, Math.sqrt(polygonArea(building.polygon)) / 12);
  let [all, covered] = [0, 0];
  for (let x = left + step / 2; x < Math.max(...xs); x += step)
    for (let y = low + step / 2; y < Math.max(...ys); y += step) {
      if (!inPolygon([x, y], building.polygon)) continue;
      all += 1;
      if (parts.some((part) => part.heights.min === 0 && inPolygon([x, y], part.polygon))) covered += 1;
    }
  return all ? covered / all : 1;
}

/** The size and the height of a roof at some steps, from the top of the walls to the highest point. */
const ROOFS: Record<string, [size: number, height: number][]> = {
  pyramidal: [
    [1, 0],
    [0, 1],
  ],
  cone: [
    [1, 0],
    [0, 1],
  ],
  dome: [
    [1, 0],
    [0.92, 0.38],
    [0.71, 0.71],
    [0.38, 0.92],
    [0, 1],
  ],
};
const DEFAULT_ROOF_M = 3;

function drawBlock(
  { colorId, tags, polygon, inside, heights, base, lowest, layer, ...building }: Building,
  meshAt: MeshAt,
): void {
  const mesh = meshAt(...inside);
  const color = wallColor(colorId, tags);
  const smaller = inset(orient(polygon), layer * LAYER_M);
  const { outer, holes } = smaller;
  const triangles = (layer && triangulate(smaller)) || building.triangles;
  const top = base + heights.top - layer * LAYER_M;
  const bottom = heights.min > 0 ? base + heights.min : lowest - BELOW_M;
  const space = heights.top - heights.min;
  const shape = tags["roof:shape"] ?? "flat";
  const roofM = Math.min(space, readMeters(tags["roof:height"]) ?? DEFAULT_ROOF_M);
  const steps = holes.length ? undefined : ROOFS[shape];
  const slope = shape === "skillion" && tags["roof:height"] ? slopeOf(outer, tags, roofM) : undefined;
  const wallTop = (point: Point): number => top - (steps ? roofM : (slope?.(point) ?? 0));

  for (const [a, b] of [outer, ...holes].flatMap(edges))
    mesh.face(
      [
        [...a, bottom],
        [...b, bottom],
        [...b, wallTop(b)],
        [...a, wallTop(a)],
      ],
      color,
      wallLight(a, b),
    );
  if (heights.min > 0)
    for (const [a, b, c] of triangles)
      mesh.face(
        [
          [...a, bottom],
          [...c, bottom],
          [...b, bottom],
        ],
        color,
      );
  if (steps) {
    const center = average(outer);
    steps.slice(1).forEach(([size, height], i) => {
      const [sizeBefore, heightBefore] = steps[i] as [number, number];
      const at = ([x, y]: Point, part: number, h: number): Position => [
        center[0] + (x - center[0]) * part,
        center[1] + (y - center[1]) * part,
        top - roofM * (1 - h),
      ];
      for (const [a, b] of edges(outer)) {
        const lower: Position[] = [at(a, sizeBefore, heightBefore), at(b, sizeBefore, heightBefore)];
        mesh.face(
          size ? [...lower, at(b, size, height), at(a, size, height)] : [...lower, at(a, 0, height)],
          color,
        );
      }
    });
  } else drawFlatRoof(mesh, triangles, wallTop, roofColor(color));
}

function drawFlatRoof(mesh: Mesh, triangles: Triangle[], height: (point: Point) => number, color: Rgb): void {
  for (const triangle of triangles)
    mesh.face(
      triangle.map((p): Position => [...p, height(p)]),
      color,
    );
}

const wallLight = (a: Point, b: Point): number => {
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // The solid is on the left of each edge, so the front of the wall looks to the right.
  return 0.7375 - (0.08 * (b[1] - a[1])) / size + (0.185 * (b[0] - a[0])) / size;
};

const roofColor = ([r, g, b]: Rgb): Rgb => [r * 0.9 + 0.06, g * 0.9 + 0.06, b * 0.9 + 0.06];

const average = (ring: Point[]): Point => [
  ring.reduce((sum, [x]) => sum + x, 0) / ring.length,
  ring.reduce((sum, [, y]) => sum + y, 0) / ring.length,
];

/** How far a roof with one slope is below its highest edge. `roof:direction` is the direction that goes down. */
function slopeOf(outer: Point[], tags: Tags, roofM: number): ((point: Point) => number) | undefined {
  const degrees = readDirection(tags["roof:direction"]);
  if (degrees === undefined) return undefined;
  const angle = (degrees * Math.PI) / 180;
  const along = ([x, y]: Point): number => x * Math.sin(angle) + y * Math.cos(angle);
  const positions = outer.map(along);
  const first = Math.min(...positions);
  const long = Math.max(...positions) - first;
  return long > 0.01 ? (point) => (roofM * (along(point) - first)) / long : undefined;
}
