import { CELL_M, type Ground, type MeshAt } from "./ground.ts";
import type { Position } from "./mesh.ts";
import type { Line, Shape } from "./osm.ts";
import {
  distance,
  edges,
  inPolygon,
  orient,
  type Point,
  type Polygon,
  type Ring,
  triangulate,
} from "./polygon.ts";
import { type Rgb, readMeters, type Tags } from "./tags.ts";

const WIDTHS_M = new Map(
  Object.entries({ motorway: 14, trunk: 12, primary: 12, secondary: 11, tertiary: 9 }),
);
const DEFAULT_WIDTH_M = 8;
const LANE_M = 3.4;
const ROAD: Rgb = [0.36, 0.37, 0.39];
const DECK: Rgb = [0.55, 0.54, 0.52];
/** A bridge goes up by 4 m in 100 m, as the approach of the Brooklyn Bridge does. */
const SLOPE = 0.04;
/** Without a height on the map, each level of a bridge is this high above the ground. */
const LEVEL_M = 6;
const LOW_DECK_M = 1;
const DECK_THICK_M = 1.5;
const STEP_M = 20;
const ROAD_ON_DECK_M = 0.3;
/** A bridge gets no more points at this distance from the area. */
const OUTSIDE_M = 1000;

const isSet = (value: string | undefined): boolean => value !== undefined && value !== "no";
const isBridge = ({ tags }: Line): boolean => isSet(tags.bridge);
/** A bridge can go over a different bridge. */
const levelOf = (tags: Tags): number => Math.max(1, Math.min(5, Number(tags.layer) || 1));
const isOn = (road: Tags, bridge: Tags): boolean => levelOf(road) >= levelOf(bridge);
const isRamp = ({ tags }: Line): boolean => tags.highway?.endsWith("_link") ?? false;

function widthOf(tags: Tags): number {
  const lanes = readMeters(tags.lanes);
  const width = readMeters(tags.width) ?? (lanes ? lanes * LANE_M : undefined);
  return Math.min(
    40,
    Math.max(3, width ?? WIDTHS_M.get((tags.highway ?? "").replace("_link", "")) ?? DEFAULT_WIDTH_M),
  );
}

/** Draws the roads that are on the ground. */
export function drawRoads(roads: Line[], ground: Ground, aboveM: number, meshAt: MeshAt): void {
  ground.cover(roadShapes(roads), aboveM, ROAD, meshAt);
}

/** Convex pieces: one for each straight part and one for each corner. */
function roadShapes(roads: Line[]): Ring[] {
  return roads
    .filter((road) => !isBridge(road) && !isSet(road.tags.tunnel) && !(Number(road.tags.layer) < 0))
    .flatMap(({ tags, points }) => {
      const half = widthOf(tags) / 2;
      return points.flatMap((point, i) => {
        const before = points[i - 1];
        const corner = octagon(point, half);
        return before && distance(before, point) > 0.01 ? [strip(before, point, half), corner] : [corner];
      });
    });
}

const octagon = ([x, y]: Point, radius: number): Ring =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = ((i + 0.5) * Math.PI) / 4;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });

function strip(a: Point, b: Point, half: number): Ring {
  const long = distance(a, b);
  const [x, y] = [((b[1] - a[1]) / long) * half, (-(b[0] - a[0]) / long) * half];
  return [
    [a[0] + x, a[1] + y],
    [b[0] + x, b[1] + y],
    [b[0] - x, b[1] - y],
    [a[0] - x, a[1] - y],
  ];
}

export interface DeckPoint {
  at: Point;
  height: number;
}

/**
 * The height of each bridge road. The map has no height for a deck, so this is an estimate: a main road
 * leaves the ground with a constant slope, until it is at the height of the bridge or of its level. It is never
 * below the line between its two ends on the ground. A ramp then goes from the ground to the main road.
 */
export function bridgeDecks(roads: Line[], bridges: Shape[], ground: Ground): Map<Line, DeckPoint[]> {
  const streets = roads.filter((road) => !isBridge(road));
  const onGround = new Set(streets.flatMap((road) => road.nodes));
  // A short ramp to the ground does not pull the main road down.
  const mainOnGround = new Set(streets.filter((road) => !isRamp(road)).flatMap((road) => road.nodes));
  const known = bridges.flatMap(({ tags, polygons }) => {
    const height = readMeters(tags.height);
    return height && height <= 300
      ? polygons.map((polygon) => ({ tags, polygon, height, bottom: lowestBelow(polygon, ground) }))
      : [];
  });
  const limits: number[] = [];
  const high = new Set<number>();
  const places: Point[] = [];
  const mainEdges: Edges = [];
  const rampEdges: Edges = [];
  const indexOf = new Map<number, number>();
  const add = (at: Point, limit: number, node?: number): number => {
    const index = (node === undefined ? undefined : indexOf.get(node)) ?? places.length;
    if (node !== undefined) indexOf.set(node, index);
    if (index === places.length) {
      places.push(at);
      limits.push(limit);
      mainEdges.push([]);
      rampEdges.push([]);
    } else limits[index] = Math.max(limits[index] as number, limit);
    return index;
  };
  const lines = new Map<Line, number[]>();
  for (const road of roads.filter(isBridge)) {
    const level = levelOf(road.tags) * LEVEL_M;
    const addPoint = (point: Point, node?: number): number => {
      const bridge = known.find(({ tags, polygon }) => isOn(road.tags, tags) && inPolygon(point, polygon));
      const own = ground.lowestAt(...point) + level;
      // The height of a bridge is the free space above the water.
      const index = add(point, Math.max(own, bridge ? bridge.bottom + bridge.height : own), node);
      if (bridge) high.add(index);
      return index;
    };
    const indices: number[] = [];
    road.points.forEach((point, i) => {
      const before = road.points[i - 1];
      const steps = before ? Math.max(1, Math.ceil(distance(before, point) / STEP_M)) : 1;
      const [first, last] = before ? partNear(before, point, ground) : [0, 0];
      for (let k = Math.max(1, Math.ceil(first * steps)); k < steps && k <= last * steps; k++) {
        const [a, t] = [before as Point, k / steps];
        const between: Point = [a[0] + (point[0] - a[0]) * t, a[1] + (point[1] - a[1]) * t];
        indices.push(addPoint(between));
      }
      indices.push(addPoint(point, road.nodes[i]));
    });
    indices.forEach((index, i) => {
      const before = indices[i - 1];
      if (before === undefined) return;
      const long = distance(places[before] as Point, places[index] as Point);
      const graph = isRamp(road) ? rampEdges : mainEdges;
      graph[before]?.push([index, long]);
      graph[index]?.push([before, long]);
    });
    lines.set(road, indices);
  }
  const isMain = (index: number): boolean => Boolean(mainEdges[index]?.length);
  const ends: number[] = [];
  const mainEnds: number[] = [];
  for (const [node, index] of indexOf) {
    if (!(isMain(index) ? mainOnGround : onGround).has(node)) continue;
    limits[index] = ground.standAt(...(places[index] as Point));
    (isMain(index) ? mainEnds : ends).push(index);
    high.delete(index);
  }
  settle(limits, mainEnds, [...high], mainEdges);
  const toGround = nearest(ends, limits, rampEdges);
  const toMain = nearest([...places.keys()].filter(isMain), limits, rampEdges);
  for (const [index, main] of toMain) {
    const street = toGround.get(index);
    if (isMain(index)) continue;
    const part = street ? street.meters / (street.meters + main.meters || 1) : 1;
    limits[index] = (street?.height ?? 0) * (1 - part) + main.height * part;
  }
  settle(
    limits,
    ends,
    [],
    rampEdges.map((list, index) => (toMain.has(index) ? [] : list)),
  );
  return new Map(
    [...lines].map(([road, indices]) => [
      road,
      indices.map((index) => ({ at: places[index] as Point, height: limits[index] as number })),
    ]),
  );
}

const lowestBelow = ({ outer }: Polygon, ground: Ground): number =>
  Math.min(...outer.map((point) => ground.lowestAt(...point)));

/** For each point, the other points with a road to them and the length of that road. */
type Edges = [index: number, meters: number][][];

/** The nearest of some points along the roads, for each point with a road to one of them. */
function nearest(
  sources: number[],
  heights: number[],
  graph: Edges,
): Map<number, { meters: number; height: number }> {
  const found = new Map(sources.map((index) => [index, { meters: 0, height: heights[index] as number }]));
  const queue = [...sources];
  for (let i = 0; i < queue.length; i++) {
    const here = found.get(queue[i] as number) as { meters: number; height: number };
    for (const [next, long] of graph[queue[i] as number] ?? []) {
      const meters = here.meters + long;
      if ((found.get(next)?.meters ?? Infinity) <= meters + 1e-6) continue;
      found.set(next, { meters, height: here.height });
      queue.push(next);
    }
  }
  return found;
}

/** The part of a line near the area, from 0 to 1. A wrong line on the map can go around the earth. */
function partNear(a: Point, b: Point, ground: Ground): [first: number, last: number] {
  let [first, last] = [0, 1];
  for (const [from, to, size] of [
    [a[0], b[0], ground.columns * CELL_M],
    [a[1], b[1], ground.rows * CELL_M],
  ] as const) {
    const [low, high] = [-OUTSIDE_M, size + OUTSIDE_M];
    if (from === to) {
      if (from < low || from > high) return [0, 0];
      continue;
    }
    const [s, e] = [(low - from) / (to - from), (high - from) / (to - from)];
    first = Math.max(first, Math.min(s, e));
    last = Math.min(last, Math.max(s, e));
  }
  return [first, last];
}

/**
 * Gives each point of the bridges its height. The `ends` are on the ground and do not change. The other points go
 * up and down with the slope, but the deck is never below the line between two ends. Thus a valley or a river
 * below the bridge does not pull it down.
 */
function settle(heights: number[], ends: number[], high: number[], graph: Edges): void {
  raise(heights, [...high, ...ends], new Set(ends), graph);
  const line = linesBetween(ends, heights, graph);
  const keep = (): void => {
    for (const [index, height] of line) heights[index] = Math.max(heights[index] as number, height);
  };
  keep();
  lower(heights, new Set(ends), graph);
  keep();
}

/**
 * The height of the line between the ends, for each point of a bridge with two ends or more. Each point gets the
 * average height of its neighbors, and a near neighbor counts more. Thus the deck is straight between two ends, and
 * it has no step where roads come together.
 */
function linesBetween(ends: number[], heights: number[], graph: Edges): Map<number, number> {
  const isEnd = new Set(ends);
  const lines = new Map<number, number>();
  for (const start of ends.flatMap((end) => (graph[end] ?? []).map(([next]) => next))) {
    if (lines.has(start) || isEnd.has(start)) continue;
    // The points that a road connects to the start, without a way through an end.
    const points = new Set([start]);
    const near = new Set<number>();
    for (const index of points)
      for (const [next] of graph[index] ?? []) (isEnd.has(next) ? near : points).add(next);
    if (near.size < 2) continue;
    for (const index of points) lines.set(index, heights[[...near][0] as number] as number);
    // Each step goes farther than the average, so that a long bridge needs few steps.
    const farther = 2 / (1 + Math.sin(Math.PI / (points.size + 1)));
    for (let i = 0, change = 1; i < 5 * points.size + 20 && change > 1e-5; i++) {
      change = 0;
      for (const index of points) {
        let [sum, all] = [0, 0];
        for (const [next, long] of graph[index] ?? []) {
          const weight = 1 / Math.max(long, 0.1);
          sum += weight * (lines.get(next) ?? (heights[next] as number));
          all += weight;
        }
        const old = lines.get(index) as number;
        lines.set(index, old + farther * (sum / all - old));
        change = Math.max(change, Math.abs(sum / all - old));
      }
    }
  }
  return lines;
}

/** Raises the roads near a high point, so that they go down from it with the slope. */
function raise(heights: number[], high: number[], fixed: ReadonlySet<number>, graph: Edges): void {
  const queue = [...high];
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i] as number;
    for (const [next, long] of graph[index] ?? []) {
      const limit = (heights[index] as number) - long * SLOPE;
      if (fixed.has(next) || (heights[next] as number) >= limit - 1e-6) continue;
      heights[next] = limit;
      queue.push(next);
    }
  }
}

/** Lowers each point until no road is steeper than the slope. The lowest points do not change. */
function lower(heights: number[], fixed: ReadonlySet<number>, graph: Edges): void {
  const queue = [...heights.keys()].sort((a, b) => (heights[a] as number) - (heights[b] as number));
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i] as number;
    for (const [next, long] of graph[index] ?? []) {
      const limit = (heights[index] as number) + long * SLOPE;
      if (!fixed.has(next) && (heights[next] as number) > limit + 1e-6) {
        heights[next] = limit;
        queue.push(next);
      }
    }
  }
}

/** Draws the decks of the bridges and the roads on them. */
export function drawBridges(
  decks: Map<Line, DeckPoint[]>,
  bridges: Shape[],
  ground: Ground,
  meshAt: MeshAt,
): { drawn: number; failed: number } {
  const inArea = ([x, y]: Point): boolean =>
    x > 0 && y > 0 && x < ground.columns * CELL_M && y < ground.rows * CELL_M;
  for (const [{ tags }, points] of decks) {
    const half = widthOf(tags) / 2;
    points.forEach((to, i) => {
      const from = points[i - 1];
      if (!from || distance(from.at, to.at) < 0.01 || !inArea(from.at) || !inArea(to.at)) return;
      const height = (point: Point): number =>
        distance(point, from.at) < distance(point, to.at) ? from.height : to.height;
      const middle: Point = [(from.at[0] + to.at[0]) / 2, (from.at[1] + to.at[1]) / 2];
      const onDeck = bridges.some(
        (bridge) => isOn(tags, bridge.tags) && bridge.polygons.some((polygon) => inPolygon(middle, polygon)),
      );
      drawStrip(strip(from.at, to.at, half), height, onDeck, meshAt);
    });
  }
  let [drawn, failed] = [0, 0];
  for (const { tags, polygons } of bridges) {
    const same = [...decks].filter(([road]) => levelOf(road.tags) === levelOf(tags));
    for (const { outer, holes } of polygons) {
      const polygon = orient({ outer: dense(outer), holes: holes.map(dense) });
      const inside = (ramp: boolean): DeckPoint[] =>
        same
          .filter(([road]) => isRamp(road) === ramp)
          .flatMap(([, points]) => points.filter(({ at }) => inPolygon(at, polygon)));
      // A ramp can leave the bridge in its area. The main road gives the height of the deck.
      const main = inside(false);
      const roads = main.length ? main : inside(true);
      const low = tags.bridge === "boardwalk" || tags["bridge:structure"] === "floating";
      const level = low ? LOW_DECK_M : levelOf(tags) * LEVEL_M;
      const height = (point: Point): number =>
        roads.length
          ? roads.reduce((a, b) => (distance(b.at, point) < distance(a.at, point) ? b : a)).height
          : footbridge(point);
      const footbridge = footbridgeHeight(polygon.outer, level, ground);
      const triangles = triangulate(polygon);
      if (!triangles) {
        failed += 1;
        continue;
      }
      const heights = new Map(
        [polygon.outer, ...polygon.holes].flat().map((point) => [point, height(point)]),
      );
      const top = (point: Point): number => heights.get(point) ?? 0;
      const [x, y] = polygon.outer[0] as Point;
      const mesh = meshAt(x, y);
      for (const [a, b, c] of triangles) {
        mesh.face(
          [a, b, c].map((p): Position => [...p, top(p)]),
          DECK,
        );
        mesh.face(
          [a, c, b].map((p): Position => [...p, top(p) - DECK_THICK_M]),
          DECK,
        );
      }
      for (const [a, b] of [polygon.outer, ...polygon.holes].flatMap(edges))
        mesh.face(
          [
            [...a, top(a) - DECK_THICK_M],
            [...b, top(b) - DECK_THICK_M],
            [...b, top(b)],
            [...a, top(a)],
          ],
          DECK,
        );
      drawn += 1;
    }
  }
  return { drawn, failed };
}

/** A bridge without a known road goes from the ground at one end to the ground at the other end. */
function footbridgeHeight(ring: Ring, level: number, ground: Ground): (point: Point) => number {
  const farthest = (from: Point): Point =>
    ring.reduce((a, b) => (distance(from, b) > distance(from, a) ? b : a));
  const a = farthest(ring[0] as Point);
  const b = farthest(a);
  const [low, high] = [ground.standAt(...a), ground.standAt(...b)];
  const long = distance(a, b);
  return ([x, y]) => {
    const part = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / long ** 2;
    const t = Math.min(1, Math.max(0, part));
    // Stairs or a ramp take the first and the last part of the length.
    return low + (high - low) * t + level * Math.min(1, 6 * Math.min(t, 1 - t)) + ROAD_ON_DECK_M;
  };
}

/** A road on a bridge. Without the area of the bridge on the map, it also gets a deck. */
function drawStrip(ring: Ring, height: (point: Point) => number, onDeck: boolean, meshAt: MeshAt): void {
  const mesh = meshAt(...(ring[0] as Point));
  const at = (point: Point, offset: number): Position => [...point, height(point) + offset];
  const [top, bottom] = [ROAD_ON_DECK_M, ROAD_ON_DECK_M - DECK_THICK_M];
  mesh.face(
    ring.map((point) => at(point, top)),
    ROAD,
  );
  if (onDeck) return;
  mesh.face(
    ring.toReversed().map((point) => at(point, bottom)),
    DECK,
  );
  for (const [a, b] of edges(ring)) mesh.face([at(a, bottom), at(b, bottom), at(b, top), at(a, top)], DECK);
}

/** A support on the map can have the height of the deck above it. Only a pylon goes through the deck. */
export function supportLimits(supports: Shape[], decks: Map<Line, DeckPoint[]>): Map<number, number> {
  const points = [...decks.values()].flat();
  const limits = new Map<number, number>();
  for (const { id, tags, polygons } of supports) {
    if (!isSet(tags["bridge:support"]) || tags["bridge:support"] === "pylon") continue;
    const above = points.filter(({ at }) => polygons.some((polygon) => inPolygon(at, polygon)));
    if (above.length) limits.set(id, Math.min(...above.map(({ height }) => height)) - DECK_THICK_M);
  }
  return limits;
}

/** Adds points to the long sides, so that the deck can follow the height of the road. */
function dense(ring: Ring): Ring {
  return edges(ring).flatMap(([a, b]) => {
    const steps = Math.max(1, Math.ceil(distance(a, b) / STEP_M));
    return Array.from(
      { length: steps },
      (_, i): Point => [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps],
    );
  });
}
