import earcut, { deviation } from "earcut";

export type Point = readonly [x: number, y: number];
/** A closed line. The last point is not a copy of the first point. */
export type Ring = Point[];
export type Triangle = readonly [Point, Point, Point];

export interface Polygon {
  outer: Ring;
  holes: Ring[];
}

const SAME_POINT_M = 0.01;
const SMALLEST_M2 = 0.01;
/** The triangles of a polygon that crosses itself do not have the area of the polygon. */
const MAX_DEVIATION = 0.02;

/** Positive when the points go counterclockwise. */
export function signedArea(ring: readonly Point[]): number {
  let sum = 0;
  let [x, y] = ring.at(-1) ?? [0, 0];
  const [x0, y0] = [x, y];
  for (const [nextX, nextY] of ring) {
    sum += (x - x0) * (nextY - y0) - (nextX - x0) * (y - y0);
    [x, y] = [nextX, nextY];
  }
  return sum / 2;
}

/** Removes the points that are at the same position as the point before. It gives nothing for a line or a point. */
export function cleanRing(points: readonly Point[]): Ring | undefined {
  const ring: Ring = [];
  for (const point of points) {
    const before = ring.at(-1);
    if (!before || distance(before, point) > SAME_POINT_M) ring.push(point);
  }
  while (ring.length > 1 && distance(ring[0] as Point, ring.at(-1) as Point) <= SAME_POINT_M) ring.pop();
  return ring.length >= 3 && Math.abs(signedArea(ring)) > SMALLEST_M2 ? ring : undefined;
}

export const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

const turned = (ring: Ring, counterclockwise: boolean): Ring =>
  signedArea(ring) > 0 === counterclockwise ? ring : ring.toReversed();

/** Gives the outer ring counterclockwise and the holes clockwise. Thus the solid is always on the left. */
export const orient = ({ outer, holes }: Polygon): Polygon => ({
  outer: turned(outer, true),
  holes: holes.map((hole) => turned(hole, false)),
});

/** Moves each side of an oriented polygon to the inside. A small move does not change the number of points. */
export function inset({ outer, holes }: Polygon, meters: number): Polygon {
  const move = (ring: Ring): Ring =>
    ring.map((point, i) => {
      const before = ring.at(i - 1) as Point;
      const after = ring[(i + 1) % ring.length] as Point;
      const [a, b] = [distance(before, point), distance(point, after)];
      // The inside is on the left of each side.
      const first: Point = [(before[1] - point[1]) / a, (point[0] - before[0]) / a];
      const second: Point = [(point[1] - after[1]) / b, (after[0] - point[0]) / b];
      const part = meters / Math.max(0.3, 1 + first[0] * second[0] + first[1] * second[1]);
      return [point[0] + (first[0] + second[0]) * part, point[1] + (first[1] + second[1]) * part];
    });
  return { outer: move(outer), holes: holes.map(move) };
}

/** The edges of a ring, from each point to the next point. */
export const edges = (ring: Ring): [Point, Point][] =>
  ring.map((point, i) => [point, ring[(i + 1) % ring.length] as Point]);

export function inRing([x, y]: Point, ring: Ring): boolean {
  let inside = false;
  for (const [[ax, ay], [bx, by]] of edges(ring))
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  return inside;
}

export const inPolygon = (point: Point, { outer, holes }: Polygon): boolean =>
  inRing(point, outer) && !holes.some((hole) => inRing(point, hole));

export const polygonArea = ({ outer, holes }: Polygon): number =>
  Math.abs(signedArea(outer)) - holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0);

/** Counterclockwise triangles. It gives nothing when the polygon crosses itself. */
export function triangulate({ outer, holes }: Polygon): Triangle[] | undefined {
  const points = [outer, ...holes].flat();
  const flat = points.flat();
  const starts: number[] = [];
  let start = outer.length;
  for (const hole of holes) {
    starts.push(start);
    start += hole.length;
  }
  const found = earcut(flat, starts);
  if (!found.length || deviation(flat, starts, 2, found) > MAX_DEVIATION) return undefined;
  const triangles: Triangle[] = [];
  for (let i = 0; i < found.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points[found[i + k] as number]) as [Point, Point, Point];
    const area = signedArea([a, b, c]);
    if (Math.abs(area) > 1e-9) triangles.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  return triangles.length ? triangles : undefined;
}

export const centerOf = ([a, b, c]: Triangle): Point => [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];

/** A point that is always in the polygon. The center of an L shape is not in it. */
export function innerPoint(triangles: readonly Triangle[]): Point {
  let best = triangles[0] as Triangle;
  for (const triangle of triangles) if (signedArea(triangle) > signedArea(best)) best = triangle;
  return centerOf(best);
}

/** The part of a convex polygon to the left of the line from a to b. */
export function leftOf(shape: readonly Point[], a: Point, b: Point): Ring {
  const side = ([x, y]: Point): number => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const kept: Ring = [];
  for (const [from, to] of edges(shape as Ring)) {
    const [s, e] = [side(from), side(to)];
    if (s >= 0) kept.push(from);
    if (s > 0 !== e > 0 && s !== 0 && e !== 0) {
      const t = s / (s - e);
      kept.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
    }
  }
  return kept;
}

const isShape = (shape: Ring): boolean => shape.length >= 3 && Math.abs(signedArea(shape)) > SMALLEST_M2;

/** The common part of two convex polygons. Both go counterclockwise. */
export function intersect(shape: Ring, cutter: readonly Point[]): Ring | undefined {
  let rest = shape;
  for (const [a, b] of edges(cutter as Ring)) {
    rest = leftOf(rest, a, b);
    if (rest.length < 3) return undefined;
  }
  return isShape(rest) ? rest : undefined;
}

/** The parts of a convex polygon that are outside a triangle. Each part is convex. */
export function subtract(shape: Ring, triangle: Triangle): Ring[] {
  if (!intersect(shape, triangle)) return [shape];
  const parts: Ring[] = [];
  let rest = shape;
  for (const [a, b] of edges(triangle as unknown as Ring)) {
    const outside = leftOf(rest, b, a);
    if (isShape(outside)) parts.push(outside);
    rest = leftOf(rest, a, b);
  }
  return parts;
}

/** Cuts a ring at the edges of a rectangle from 0, 0 to width, height. */
export function cutRing(ring: Ring, width: number, height: number): Ring | undefined {
  const corners: Ring = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  let rest = ring;
  for (const [a, b] of edges(corners)) rest = leftOf(rest, a, b);
  return cleanRing(rest);
}

export function cutPolygon({ outer, holes }: Polygon, width: number, height: number): Polygon | undefined {
  const cut = cutRing(outer, width, height);
  const rest = holes.map((hole) => cutRing(hole, width, height)).filter((hole) => hole !== undefined);
  return cut && { outer: cut, holes: rest };
}
