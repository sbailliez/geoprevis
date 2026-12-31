import type { Part, Size } from "./model.ts";
import { body, both, cuboid, profile, rod, size, tower } from "./solids.ts";

const GLASS = "#1e293b";
const DARK = "#1f2937";
const STEEL = "#cbd5e1";
const LAMP = "#fef9c3";

/** Two sets of wheels below a car. */
const bogies = (y: number, length: number, width: number): Part[] =>
  [-0.35, 0.35].map((s) => cuboid(size(2.6, width * 0.75, 0.85), DARK, { y: y + s * length }));

export interface TrainLayout {
  cars: number;
  color?: string;
  stripe: string;
  doors: number;
  /** Length of a long nose at the two ends. */
  noseM?: number;
}

/** Cars of equal length with a small space between them. The two ends have a windshield. */
export function train({ length, width, height }: Size, layout: TrainLayout): Part[] {
  const { cars, color = STEEL, stripe, doors, noseM = 0 } = layout;
  const pitch = length / cars;
  const floor = 1;
  const parts: Part[] = [];
  for (let i = 0; i < cars; i++) {
    const [first, last] = [i === 0, i === cars - 1];
    const y = length / 2 - pitch * (i + 0.5);
    const front = y + pitch / 2 - (first ? noseM : 0.25);
    const rear = y - pitch / 2 + (last ? noseM : 0.25);
    const [middle, long] = [(front + rear) / 2, front - rear];
    const strip = (bottom: number, top: number, w: number, paint: string, inset = 0.6) =>
      cuboid(size(long - inset * 2, width * w, (top - bottom) * height), paint, {
        y: middle,
        bottom: bottom * height,
      });
    parts.push(
      tower(
        [
          { z: floor * 0.85, width: width * 0.97, front, rear },
          { z: height * 0.86, width: width * 0.97, front, rear },
          { z: height, width: width * 0.62, front, rear },
        ],
        color,
      ),
      strip(0.54, 0.74, 0.985, GLASS),
      strip(0.36, 0.41, 0.985, stripe, 0.1),
      ...bogies(middle, long, width),
    );
    // One bar for a door on the left and on the right.
    for (let d = 0; d < doors; d++)
      parts.push(
        cuboid(size(1.3, width, height * 0.52), "#94a3b8", {
          y: front - (long * (d + 0.5)) / doors,
          bottom: height * 0.29,
        }),
      );
    for (const [end, at, sign] of [
      [first, front, 1],
      [last, rear, -1],
    ] as const) {
      if (!end) continue;
      if (noseM) {
        const s = (t: number, w: number, h: number) => ({
          y: at + sign * noseM * t,
          width: width * w,
          height: h,
          z: 0.5 + h / 2,
        });
        parts.push(
          body(
            [
              s(0, 0.97, height - 0.5),
              s(0.35, 0.93, height * 0.78),
              s(0.75, 0.75, height * 0.5),
              s(1, 0.4, height * 0.24),
            ],
            color,
            0.6,
          ),
          tower(
            [
              { z: height * 0.72, width: width * 0.7, ...span(at + sign * noseM * 0.42, at) },
              { z: height * 0.95, width: width * 0.55, ...span(at + sign * noseM * 0.1, at) },
            ],
            GLASS,
          ),
        );
      } else {
        parts.push(
          cuboid(size(0.1, width * 0.82, height * 0.27), GLASS, { y: at, bottom: height * 0.52 }),
          ...both((side) =>
            cuboid(size(0.12, 0.3, 0.2), sign > 0 ? LAMP : "#ef4444", {
              x: side * width * 0.32,
              y: at,
              bottom: height * 0.34,
            }),
          ),
        );
      }
    }
  }
  return parts;
}
const span = (a: number, b: number) => ({ front: Math.max(a, b), rear: Math.min(a, b) });

/** A diesel locomotive: a short nose, a cab, and a long narrow hood with a walkway on each side. */
export function locomotive({ length, width, height }: Size, color: string): Part[] {
  const front = length / 2;
  const deck = 1.75;
  const hood = width * 0.62;
  return [
    cuboid(size(length, width, 0.3), DARK, { bottom: deck - 0.3 }),
    ...[-0.33, 0.33].map((s) => cuboid(size(5, width * 0.8, 1.15), DARK, { y: s * length })),
    ...[-0.33, 0.33].flatMap((s) =>
      [-1.8, 0, 1.8].map((d) =>
        rod([-width * 0.42, s * length + d, 0.53], [width * 0.42, s * length + d, 0.53], 0.53, "#111827", {
          sides: 12,
        }),
      ),
    ),
    cuboid(size(6, width * 0.85, 1), "#334155", { bottom: 0.45 }),
    profile(
      [
        [front - 1, deck],
        [front - 1.2, deck + 1.25],
        [front - 2.6, deck + 1.5],
        [front - 2.6, deck],
      ],
      width * 0.6,
      color,
    ),
    tower(
      [
        { z: deck, width: width * 0.98, front: front - 2.6, rear: front - 5 },
        { z: height - 0.45, width: width * 0.98, front: front - 2.7, rear: front - 5 },
        { z: height, width: width * 0.6, front: front - 2.9, rear: front - 5 },
      ],
      color,
    ),
    cuboid(size(0.12, width * 0.8, 0.6), GLASS, { y: front - 2.64, bottom: height - 1.2 }),
    ...both((side) =>
      cuboid(size(1.3, 0.06, 0.6), GLASS, { x: side * width * 0.485, y: front - 3.8, bottom: height - 1.2 }),
    ),
    cuboid(size(length * 0.6, hood, height - deck - 0.25), color, {
      y: front - 5 - length * 0.3,
      bottom: deck,
    }),
    // The radiator at the rear is wider than the hood.
    tower(
      [
        { z: deck, width: hood, front: -front + 4, rear: -front + 1 },
        { z: height - 0.9, width: hood, front: -front + 4, rear: -front + 1 },
        { z: height - 0.6, width: width * 0.95, front: -front + 4, rear: -front + 1 },
        { z: height, width: width * 0.95, front: -front + 4, rear: -front + 1 },
      ],
      color,
    ),
    ...both((side) =>
      rod(
        [side * width * 0.47, front - 5, deck + 1],
        [side * width * 0.47, -front + 0.3, deck + 1],
        0.03,
        "#f8fafc",
        { sides: 6 },
      ),
    ),
    cuboid(size(0.15, width * 0.7, 0.8), "#f97316", { y: front - 0.08, bottom: 0.4 }),
    ...both((side) =>
      cuboid(size(0.1, 0.3, 0.2), LAMP, { x: side * 0.35, y: front - 1.05, bottom: deck + 0.9 }),
    ),
  ];
}
