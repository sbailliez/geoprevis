import type { Part, Size } from "./model.ts";
import { body, loft, type Point, rod, shift } from "./solids.ts";

type Joint = [y: number, z: number];

/** Joints from the side, in meters. The front is a positive y. */
export interface Pose {
  hip: Joint;
  shoulder: Joint;
  knee: Joint;
  ankle: Joint;
  elbow: Joint;
  hand: Joint;
  /** Distance between the feet as a part of the width. */
  spread?: number;
}

const SKIN = "#f1d3b8";
const HAIR = "#3f2a1d";
const SHOES = "#111827";
export const TROUSERS = "#334155";

export const standing = ({ length, height }: Size): Pose => ({
  hip: [0, height * 0.5],
  shoulder: [0, height * 0.815],
  knee: [length * 0.06, height * 0.28],
  ankle: [-length * 0.16, height * 0.05],
  elbow: [-length * 0.06, height * 0.62],
  hand: [length * 0.12, height * 0.46],
});

/** A person with a head, a body, arms and legs. The face and the shoes show the front. */
export function figure(sizeM: Size, color: string, pose = standing(sizeM), legs = TROUSERS): Part[] {
  const { width, height } = sizeM;
  const { hip, shoulder, knee, ankle, elbow, hand, spread = 0.3 } = pose;
  const arm = Math.min(width * 0.1, height * 0.032);
  const leg = height * 0.045;
  const headHeight = height * 0.135;
  const headWidth = headHeight * 0.72;
  const up: Joint = [shoulder[0] - hip[0], shoulder[1] - hip[1]];
  const along = (t: number): Joint => [hip[0] + up[0] * t, hip[1] + up[1] * t];
  const station = (t: number, w: number, d: number): Point[] => {
    const [y, z] = along(t);
    return Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * 2 * Math.PI;
      return [(Math.cos(angle) * w) / 2, y + (Math.sin(angle) * d) / 2, z];
    });
  };
  const chest = width - arm * 2.6;
  const depth = height * 0.115;
  const [headY, headBase] = [shoulder[0] + up[0] * 0.18, shoulder[1] + height * 0.05];
  const head = (scale: number, from: number, back: number, paint: string): Part =>
    shift(
      loftUp(
        [0, 0.12, 0.35, 0.65, 0.88, 1]
          .filter((t) => t >= from)
          .map((t) => ({
            z: headBase + headHeight * t,
            width: headWidth * scale * Math.sqrt(Math.max(0.06, 1 - (2 * t - 1) ** 2 * 0.94)),
            depth: headHeight * 0.85 * scale * Math.sqrt(Math.max(0.06, 1 - (2 * t - 1) ** 2 * 0.94)),
          })),
        paint,
      ),
      0,
      headY + back,
    );
  return [
    loft(
      [
        station(0.02, chest * 0.9, depth * 1.08),
        station(0.14, chest * 0.88, depth),
        station(0.4, chest * 0.8, depth * 0.9),
        station(0.8, chest, depth * 1.05),
        station(1, chest * 0.94, depth * 0.85),
        station(1.08, chest * 0.4, depth * 0.6),
      ],
      color,
    ),
    loft(
      [
        station(-0.2, chest * 0.7, depth * 0.95),
        station(-0.08, chest * 0.88, depth * 1.06),
        station(0.04, chest * 0.86, depth * 1.02),
      ],
      legs,
    ),
    rod([0, shoulder[0], shoulder[1]], [0, headY, headBase + headHeight * 0.2], height * 0.03, SKIN),
    head(1, 0, 0, SKIN),
    head(1.06, 0.35, -headHeight * 0.1, HAIR),
    ...[-1, 1].flatMap((side) => {
      const [hipX, footX, armX] = [
        side * chest * 0.22,
        (side * spread * width) / 2,
        side * (width / 2 - arm),
      ];
      const kneeX = (hipX + footX) / 2;
      return [
        rod([hipX, ...hip], [kneeX, ...knee], leg * 1.05, legs, { end: leg * 0.8 }),
        rod([kneeX, ...knee], [footX, ...ankle], leg * 0.8, legs, { end: leg * 0.55 }),
        body(
          [
            { y: ankle[0] - sizeM.length * 0.26, width: height * 0.045, height: height * 0.05, z: 0 },
            { y: ankle[0] + sizeM.length * 0.12, width: height * 0.05, height: height * 0.05, z: 0 },
            {
              y: ankle[0] + sizeM.length * 0.64,
              width: height * 0.04,
              height: height * 0.028,
              z: -height * 0.011,
            },
          ].map((s) => ({ ...s, x: footX, z: ankle[1] - height * 0.025 + s.z })),
          SHOES,
          0.6,
          1,
          8,
        ),
        rod([side * chest * 0.44, ...shoulder], [armX, ...elbow], arm, color, { end: arm * 0.85 }),
        rod([armX, ...elbow], [armX * 0.98, ...hand], arm * 0.8, SKIN, { end: arm * 0.7 }),
      ];
    }),
  ];
}

/** Height of a person above the seat, as a part of the standing height. */
export const ABOVE_SEAT = 0.55;

/** A person on a seat. The knees and the feet are in front. `seat` is the height of the seat. */
export function sitting(sizeM: Size, color: string, seat: number): Part[] {
  const h = sizeM.height;
  return figure(sizeM, color, {
    hip: [0, seat + h * 0.05],
    shoulder: [-h * 0.02, seat + h * 0.35],
    knee: [h * 0.24, seat + h * 0.05],
    ankle: [h * 0.16, Math.max(h * 0.05, seat - h * 0.2)],
    elbow: [h * 0.04, seat + h * 0.17],
    hand: [h * 0.18, seat + h * 0.12],
  });
}

function loftUp(levels: { z: number; width: number; depth: number }[], color: string): Part {
  return loft(
    levels.map(({ z, width, depth }) =>
      Array.from({ length: 12 }, (_, i): Point => {
        const angle = (i / 12) * 2 * Math.PI;
        return [(Math.cos(angle) * width) / 2, (Math.sin(angle) * depth) / 2, z];
      }),
    ),
    color,
  );
}

/** A canopy with a curve, its lines, and a person below it with the hands up. */
export function canopy({ length, width, height }: Size, person: Size): Part[] {
  const h = person.height;
  const arch = 0.75;
  const thick = 0.32;
  const ribs = Array.from({ length: 10 }, (_, i) => i / 4.5 - 1);
  const top = (t: number) => height - arch * t * t;
  const cells = ribs.slice(1).map((t, i): Part => {
    const ring = (at: number): Point[] => {
      const [x, z] = [(at * width) / 2, top(at)];
      return [
        [x, length / 2, z - thick * 0.8],
        [x, length * 0.22, z],
        [x, -length / 2, z - thick * 0.9],
        [x, length * 0.22, z - thick],
      ];
    };
    return loft([ring(ribs[i] ?? -1), ring(t)], i % 2 ? "#00ff00" : "#16a34a", 0.9);
  });
  const lines = [-1, -0.55, 0.55, 1].flatMap((t) =>
    [length * 0.35, -length * 0.35].map(
      (y): Part => ({
        kind: "line",
        from: [Math.sign(t) * 0.22, 0, h * 1.02],
        to: [(t * width) / 2, y, top(t) - thick * 0.8],
        color: "#ffffff",
      }),
    ),
  );
  return [
    ...figure(person, "#00ffff", {
      ...standing(person),
      knee: [h * 0.07, h * 0.28],
      ankle: [-h * 0.05, h * 0.05],
      elbow: [h * 0.09, h * 0.88],
      hand: [h * 0.03, h * 1.02],
    }),
    body(
      [
        { y: -0.12, width: 0.3, height: h * 0.26, z: h * 0.68 },
        { y: -0.28, width: 0.26, height: h * 0.22, z: h * 0.68 },
      ],
      "#1f2937",
      0.5,
    ),
    ...cells,
    ...lines,
  ];
}
