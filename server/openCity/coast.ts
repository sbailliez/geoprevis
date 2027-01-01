import type { Line } from "./osm.ts";
import { inRing, type Point, type Polygon, type Ring, signedArea } from "./polygon.ts";

/**
 * Makes the water from the coastline. The map has only a line, with the land on its left and the water on its right.
 * It gives undefined when the coastline has a gap in the area, because the side of the water is then not known.
 */
export function seaOf(lines: Line[], width: number, height: number): Polygon[] | undefined {
  const round = 2 * (width + height);
  const border = (point: Point): number => borderPosition(point, width, height);
  const islands: Ring[] = [];
  const lakes: Ring[] = [];
  const pieces: { points: Point[]; from: number; to: number }[] = [];
  for (const chain of joinLines(lines)) {
    const first = chain[0] as Point;
    const last = chain.at(-1) as Point;
    const closed = first[0] === last[0] && first[1] === last[1];
    const inside = cutLine(chain, width, height);
    if (closed && inside.length === 1 && inside[0]?.length === chain.length) {
      const ring = chain.slice(0, -1);
      if (ring.length >= 3) (signedArea(ring) > 0 ? islands : lakes).push(ring);
      continue;
    }
    // A closed line can start in the area. Its first and its last piece are then one piece.
    const [start, end] = [inside[0], inside.at(-1)];
    if (closed && start && end && start !== end && start[0] === first && end.at(-1) === last) {
      inside[0] = [...end, ...start.slice(1)];
      inside.pop();
    }
    for (const points of inside) {
      const from = border(points[0] as Point);
      const to = border(points.at(-1) as Point);
      if (from < 0 || to < 0) return undefined;
      pieces.push({ points, from, to });
    }
  }

  const seas: Ring[] = [];
  const open = new Set(pieces);
  for (const first of pieces) {
    if (!open.has(first)) continue;
    const ring: Ring = [];
    let piece = first;
    do {
      open.delete(piece);
      for (const point of piece.points) ring.push(point);
      // The water is on the right, so the border continues clockwise to the next piece.
      const leave = piece.to;
      const back = (position: number): number => (leave - position + round) % round;
      const next = [...open, first].reduce((a, b) => (back(b.from) < back(a.from) ? b : a));
      for (const corner of [width + height + width, width + height, width, 0].sort(
        (a, b) => back(a) - back(b),
      ))
        if (back(corner) < back(next.from)) ring.push(cornerAt(corner, width, height));
      piece = next;
    } while (piece !== first);
    seas.push(ring);
  }
  if (!pieces.length && islands.length)
    seas.push([
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ]);
  return [...seas, ...lakes].map((outer) => ({
    outer,
    holes: islands.filter((island) => inRing(island[0] as Point, outer)),
  }));
}

/** Joins each line to the line that starts at its end. The direction is important here. */
function joinLines(lines: Line[]): Point[][] {
  const open = new Map<number, Line[]>();
  const starts = (node: number | undefined): Line[] => open.get(node ?? Number.NaN) ?? [];
  for (const line of lines) open.set(line.nodes[0] as number, [...starts(line.nodes[0]), line]);
  const ends = new Set(lines.map((line) => line.nodes.at(-1)));
  const chains: Point[][] = [];
  const used = new Set<Line>();
  // A line that no other line comes to is the start of a chain. The lines that stay are closed.
  for (const first of [...lines.filter((line) => !ends.has(line.nodes[0])), ...lines]) {
    if (used.has(first)) continue;
    const points = [...first.points];
    used.add(first);
    let line = first;
    for (;;) {
      const next = starts(line.nodes.at(-1)).find((other) => !used.has(other));
      if (!next || line.nodes.at(-1) === first.nodes[0]) break;
      used.add(next);
      for (const point of next.points.slice(1)) points.push(point);
      line = next;
    }
    chains.push(points);
  }
  return chains;
}

/** The pieces of a line in the rectangle. A piece that goes out ends exactly on the border. */
function cutLine(line: Point[], width: number, height: number): Point[][] {
  const pieces: Point[][] = [];
  let piece: Point[] | undefined;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1] as Point, line[i] as Point];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    let [enter, leave] = [0, 1];
    for (const [speed, space] of [
      [-dx, a[0]],
      [dx, width - a[0]],
      [-dy, a[1]],
      [dy, height - a[1]],
    ] as const) {
      if (speed === 0 && space < 0) enter = 2;
      else if (speed < 0) enter = Math.max(enter, space / speed);
      else if (speed > 0) leave = Math.min(leave, space / speed);
    }
    if (enter >= leave) {
      piece = undefined;
      continue;
    }
    const at = (t: number): Point => [
      Math.min(width, Math.max(0, a[0] + dx * t)),
      Math.min(height, Math.max(0, a[1] + dy * t)),
    ];
    if (!piece || enter > 0) {
      piece = [enter > 0 ? at(enter) : a];
      pieces.push(piece);
    }
    piece.push(leave < 1 ? at(leave) : b);
    if (leave < 1) piece = undefined;
  }
  return pieces;
}

const ON_BORDER_M = 1e-6;

/** The distance along the border, counterclockwise from the south-west corner. It is -1 for a point in the area. */
function borderPosition([x, y]: Point, width: number, height: number): number {
  if (y < ON_BORDER_M) return x;
  if (width - x < ON_BORDER_M) return width + y;
  if (height - y < ON_BORDER_M) return width + height + (width - x);
  if (x < ON_BORDER_M) return (2 * width + height + (height - y)) % (2 * (width + height));
  return -1;
}

const cornerAt = (position: number, width: number, height: number): Point => {
  if (position === 0) return [0, 0];
  if (position === width) return [width, 0];
  return position === width + height ? [width, height] : [0, height];
};
