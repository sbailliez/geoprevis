import type { Part, Size } from "./model.ts";
import { ABOVE_SEAT, figure, sitting } from "./shapesPeople.ts";
import { body, both, cuboid, type Level, profile, rod, shift, size, tire, tower, wheel } from "./solids.ts";

const GLASS = "#1e293b";
const DARK = "#1f2937";
const LAMP = "#fef9c3";
const REAR_LAMP = "#ef4444";
const STEEL = "#94a3b8";

/** Positions along a vehicle are parts of its length: 0 is the front and 1 is the rear. */
export interface CarLayout {
  /** Height of the lower edge of the side windows, as a part of the height. */
  belt: number;
  /** Height of the front of the hood, as a part of the height. */
  nose: number;
  /** Front of the windshield at the bottom and at the top, then the rear window at the top and at the bottom. */
  cabin: [number, number, number, number];
  wheels: [front: number, rear: number];
  wheelM?: number;
  /** An open bed behind the cabin. */
  bed?: boolean;
  /** Color of the rear side of a van, which has no windows. */
  panel?: boolean;
}

export const SEDAN: CarLayout = {
  belt: 0.62,
  nose: 0.5,
  cabin: [0.27, 0.43, 0.7, 0.87],
  wheels: [0.19, 0.78],
};
export const SMALL_VAN: CarLayout = {
  belt: 0.55,
  nose: 0.46,
  cabin: [0.16, 0.33, 0.95, 0.985],
  wheels: [0.18, 0.8],
};
export const LARGE_VAN: CarLayout = {
  belt: 0.5,
  nose: 0.36,
  cabin: [0.12, 0.24, 0.98, 0.99],
  wheels: [0.15, 0.77],
  panel: true,
};
export const PICKUP: CarLayout = {
  belt: 0.62,
  nose: 0.55,
  cabin: [0.25, 0.35, 0.58, 0.61],
  wheels: [0.17, 0.79],
  bed: true,
};
export const HUMVEE: CarLayout = {
  belt: 0.62,
  nose: 0.55,
  cabin: [0.31, 0.38, 0.72, 0.74],
  wheels: [0.17, 0.86],
  wheelM: 0.47,
};

export function car({ length, width, height }: Size, color: string, layout: CarLayout): Part[] {
  const { belt, nose, cabin, wheels, wheelM = Math.min(0.24 * height, 0.38), bed, panel } = layout;
  const y = (s: number) => length * (0.5 - s);
  const low = wheelM * 0.55;
  const beltZ = belt * height;
  const [a, b, c, d] = cabin;
  const level = (z: number, w: number, front: number, rear: number): Level => ({
    z,
    width: width * w,
    front: y(front),
    rear: y(rear),
  });
  const deckZ = bed ? beltZ * 0.72 : beltZ;
  const roof = height - 0.05;
  const mid = beltZ + (roof - beltZ) * 0.98;
  return [
    // The hood, the doors and the trunk.
    profile(
      [
        [y(0.005), low],
        [y(0), nose * height * 0.75],
        [y(0.02), nose * height],
        [y(a), beltZ],
        [y(bed ? d : 0.97), beltZ],
        [y(bed ? d : 1), bed ? beltZ : beltZ * 0.9],
        [y(bed ? d : 0.99), low],
      ],
      width * 0.98,
      color,
    ),
    ...(bed
      ? [
          profile(
            [
              [y(d), low],
              [y(d), deckZ],
              [y(1), deckZ],
              [y(1), low],
            ],
            width * 0.98,
            color,
          ),
          ...both((side) =>
            cuboid(size(length * (1 - d), 0.09, beltZ - deckZ), color, {
              x: side * (width * 0.49 - 0.045),
              y: y((1 + d) / 2),
              bottom: deckZ,
            }),
          ),
          cuboid(size(0.08, width * 0.96, beltZ - deckZ), color, { y: y(1) + 0.04, bottom: deckZ }),
        ]
      : []),
    tower([level(beltZ, 0.94, a, d), level(mid, 0.8, b, c)], GLASS),
    tower([level(mid, 0.8, b, c), level(height, 0.76, b + 0.015, c - 0.01)], color),
    ...(panel ? [tower([level(beltZ, 0.97, b + 0.08, d), level(mid, 0.84, b + 0.08, c)], color)] : []),
    ...both((side) =>
      cuboid(size(0.08, width * 0.2, height * 0.08), LAMP, {
        x: side * width * 0.36,
        y: y(0) - 0.03,
        bottom: nose * height * 0.72,
      }),
    ),
    ...both((side) =>
      cuboid(size(0.06, width * 0.18, height * 0.08), REAR_LAMP, {
        x: side * width * 0.38,
        y: y(1) + 0.03,
        bottom: beltZ * 0.72,
      }),
    ),
    ...wheels.flatMap((s) => both((side) => wheel(side * (width / 2 - 0.11), y(s), wheelM, 0.22))),
  ];
}

export interface BusLayout {
  wheels: number[];
  wheelM?: number;
  /** Lower and upper edge of each row of windows, as parts of the height. */
  windows: [bottom: number, top: number][];
  /** Length of a hood in front, as a part of the length. */
  hood?: number;
  /** Position of the joint of a long bus. */
  joint?: number;
  roof?: string;
}

export const CITY_BUS: BusLayout = { wheels: [0.2, 0.73], windows: [[0.42, 0.78]], roof: "#e2e8f0" };

export function bus({ length, width, height }: Size, color: string, layout: BusLayout): Part[] {
  const { wheels, wheelM = 0.48, windows, hood = 0, joint, roof } = layout;
  const y = (s: number) => length * (0.5 - s);
  const low = wheelM * 0.7;
  const top = height * (roof ? 0.93 : 1);
  const sections = joint ? [[0, joint - 0.03] as const, [joint + 0.03, 1] as const] : [[hood, 1] as const];
  const shell = (from: number, to: number, w: number, bottom: number, upper: number, paint: string): Part =>
    cuboid(size(length * (to - from), w, upper - bottom), paint, { y: y((from + to) / 2), bottom });
  return [
    ...sections.flatMap(([from, to]) => [
      shell(from, to, width * 0.97, low, top, color),
      ...(roof ? [shell(from + 0.01, to - 0.01, width * 0.9, top, height, roof)] : []),
      ...windows.map(([bottom, upper]) =>
        shell(from + 0.025, to - 0.025, width, bottom * height, upper * height, GLASS),
      ),
    ]),
    ...(joint ? [shell(joint - 0.03, joint + 0.03, width * 0.88, low, top * 0.96, DARK)] : []),
    // The windshield is higher and wider than a side window.
    ...windows.map(([bottom, upper], i) =>
      cuboid(size(0.08, width * 0.9, (upper - bottom + (i || hood ? 0 : 0.12)) * height), GLASS, {
        y: y(hood) - 0.02,
        bottom: (bottom - (i || hood ? 0 : 0.12)) * height,
      }),
    ),
    ...(hood
      ? [
          profile(
            [
              [y(0), low],
              [y(0), height * 0.42],
              [y(hood), height * 0.5],
              [y(hood), low],
            ],
            width * 0.8,
            color,
          ),
        ]
      : []),
    ...both((side) =>
      cuboid(size(0.08, 0.3, 0.18), LAMP, { x: side * width * 0.33, y: y(0) - 0.02, bottom: low + 0.25 }),
    ),
    ...both((side) =>
      cuboid(size(0.06, 0.2, 0.35), REAR_LAMP, { x: side * width * 0.38, y: y(1) + 0.02, bottom: low + 0.5 }),
    ),
    ...wheels.flatMap((s) => both((side) => wheel(side * (width / 2 - 0.15), y(s), wheelM, 0.3))),
  ];
}

/** A cab with its engine below the seats. `from` is the y of its front. */
function flatCab(from: number, length: number, width: number, height: number, color: string): Part[] {
  const rear = from - length;
  const low = 0.45;
  return [
    tower(
      [
        { z: low, width: width * 0.96, front: from, rear },
        { z: height * 0.55, width: width * 0.96, front: from, rear },
        { z: height, width: width * 0.88, front: from - length * 0.12, rear },
      ],
      color,
    ),
    tower(
      [
        { z: height * 0.56, width: width * 0.86, front: from + 0.03, rear: from - 0.3 },
        { z: height * 0.9, width: width * 0.8, front: from - length * 0.09 + 0.03, rear: from - 0.5 },
      ],
      GLASS,
    ),
    ...both((side) =>
      cuboid(size(length * 0.5, 0.04, height * 0.26), GLASS, {
        x: side * width * 0.475,
        y: from - length * 0.45,
        bottom: height * 0.58,
      }),
    ),
    ...both((side) =>
      cuboid(size(0.08, 0.35, 0.2), LAMP, { x: side * width * 0.34, y: from, bottom: low + 0.25 }),
    ),
  ];
}

export type TruckKind = "box" | "semi" | "garbage" | "fire" | "ladder" | "mixer" | "dump";

export function truck({ length, width, height }: Size, color: string, kind: TruckKind, cab: number): Part[] {
  const front = length / 2;
  const rear = -front;
  const back = front - cab;
  const wheelM = 0.5;
  const wheels = (...at: number[]) =>
    at.flatMap((y) => both((side) => wheel(side * (width / 2 - 0.18), y, wheelM, 0.35)));
  const frame = (from: number, to: number) =>
    cuboid(size(from - to, width * 0.5, 0.3), DARK, { y: (from + to) / 2, bottom: 0.6 });
  const crate = (from: number, to: number, bottom: number, top: number, paint: string, w = 1): Part =>
    cuboid(size(from - to, width * w, top - bottom), paint, { y: (from + to) / 2, bottom });
  const lampsRear = both((side) =>
    cuboid(size(0.06, 0.25, 0.15), REAR_LAMP, { x: side * width * 0.38, y: rear + 0.03, bottom: 0.75 }),
  );

  if (kind === "semi") {
    const trailer = 16.15;
    const hood = cab * 0.36;
    return [
      profile(
        [
          [front, 0.45],
          [front, 1.5],
          [front - hood, 1.9],
          [front - hood, 0.45],
        ],
        width * 0.78,
        "#b91c1c",
      ),
      ...shiftAll(flatCab(0, cab - hood, width, height * 0.8, "#b91c1c"), front - hood),
      profile(
        [
          [front - hood - 0.6, height * 0.8],
          [back, height * 0.97],
          [back, height * 0.8],
        ],
        width * 0.85,
        "#b91c1c",
      ),
      ...both((side) =>
        rod(
          [side * width * 0.42, back - 0.15, 0.9],
          [side * width * 0.42, back - 0.15, height * 0.93],
          0.09,
          STEEL,
        ),
      ),
      ...both((side) =>
        cuboid(size(0.08, 0.35, 0.22), LAMP, { x: side * width * 0.28, y: front, bottom: 0.85 }),
      ),
      frame(front - 0.3, front - cab - 2.6),
      crate(rear + trailer, rear, 1.15, height, color),
      crate(rear + trailer * 0.98, rear + 0.2, 0.95, 1.15, DARK, 0.6),
      ...lampsRear,
      ...wheels(front - 1, back - 0.9, back - 2.2, rear + 2.6, rear + 1.3),
    ];
  }

  const parts: Part[] = [
    ...flatCab(
      front,
      cab,
      width,
      kind === "box" ? height * 0.72 : Math.min(height * 0.9, 3),
      kind === "fire" || kind === "ladder" ? color : "#f8fafc",
    ),
    frame(front - 0.3, rear + 0.1),
    ...lampsRear,
    ...(length > 9.5 || kind === "mixer" || kind === "dump"
      ? wheels(front - cab * 0.55, rear + 2.9, rear + 1.55)
      : wheels(front - cab * 0.55, rear + length * 0.24)),
  ];
  const body0 = back - 0.15;
  if (kind === "box") {
    parts.push(crate(body0, rear, 1.05, height, color));
    parts.push(
      profile(
        [
          [body0 + 1.2, height * 0.76],
          [body0 + 1.2, height],
          [body0, height],
          [body0, height * 0.76],
        ],
        width,
        color,
      ),
    );
  } else if (kind === "garbage") {
    parts.push(crate(body0, rear + 1.7, 0.95, height, color));
    parts.push(
      profile(
        [
          [rear + 1.7, 0.8],
          [rear + 1.7, height],
          [rear + 0.9, height * 0.97],
          [rear, height * 0.55],
          [rear + 0.2, 0.7],
        ],
        width * 0.94,
        "#4d7c0f",
      ),
    );
    parts.push(cuboid(size(0.1, width * 0.7, height * 0.2), DARK, { y: rear + 0.06, bottom: height * 0.32 }));
  } else if (kind === "fire" || kind === "ladder") {
    const top = kind === "fire" ? height * 0.92 : height * 0.74;
    parts.push(crate(body0 + 0.15, rear, 0.55, top, color, 0.98));
    parts.push(crate(body0 - 0.2, rear + 0.3, 0.95, top * 0.8, STEEL, 1));
    parts.push(cuboid(size(0.35, width * 0.7, 0.2), "#60a5fa", { y: front - cab * 0.4, bottom: 3 * 0.98 }));
    if (kind === "ladder") {
      const deck = height - 0.42;
      for (const part of both((side) =>
        rod([side * 0.45, front - 0.2, deck + 0.3], [side * 0.45, rear + 0.6, deck + 0.3], 0.1, "#e2e8f0"),
      ))
        parts.push(part);
      for (let y = front - 0.6; y > rear + 1; y -= 0.9)
        parts.push(rod([-0.45, y, deck + 0.3], [0.45, y, deck + 0.3], 0.05, "#e2e8f0", { sides: 6 }));
      parts.push(cuboid(size(1.6, 1.6, deck + 0.2 - top), DARK, { y: rear + 2, bottom: top }));
    } else {
      parts.push(crate(body0 - 0.4, rear + 0.5, top, height, "#f8fafc", 0.5));
    }
  } else if (kind === "mixer") {
    const span = body0 - rear;
    const at = (t: number, d: number, z: number) => ({
      y: body0 - 0.3 - t * (span - 0.7),
      width: d,
      height: d,
      z,
    });
    parts.push(
      body(
        [
          at(0, 0.9, 1.9),
          at(0.2, 1.9, 2.1),
          at(0.5, 2.3, 2.45),
          at(0.75, 1.8, 2.8),
          at(1, 0.8, height - 0.55),
        ],
        color,
      ),
    );
    parts.push(rod([0, rear + 0.6, height - 0.55], [0, rear + 0.32, 1.5], 0.3, STEEL));
    parts.push(cuboid(size(0.5, 0.9, 0.35), STEEL, { y: rear + 0.6, bottom: height - 0.35 }));
    parts.push(crate(rear + 1.3, rear + 0.9, 0.9, height - 0.9, DARK, 0.5));
  } else {
    parts.push(
      profile(
        [
          [body0, 1.2],
          [body0, height * 0.93],
          [rear, height * 0.86],
          [rear, 1.35],
          [rear + 0.5, 1.05],
        ],
        width,
        color,
      ),
    );
    parts.push(crate(front - 0.4, body0, height * 0.93, height, color, 0.95));
    parts.push(crate(body0 - 0.15, rear + 0.15, height * 0.86, height * 0.93 - 0.06, "#78350f", 0.85));
  }
  return parts;
}

const shiftAll = (parts: Part[], y: number, z = 0): Part[] => parts.map((part) => shift(part, 0, y, z));

/** The gun is in front. The length is with the gun. */
export function tank({ length, width, height }: Size, color: string): Part[] {
  const hull = length * 0.81;
  const rear = -length / 2;
  const front = rear + hull;
  const mid = (front + rear) / 2;
  return [
    profile(
      [
        [front - 0.9, 0.5],
        [front, 0.95],
        [front - 1.8, height * 0.56],
        [rear, height * 0.6],
        [rear, 0.8],
        [rear + 0.5, 0.5],
      ],
      width * 0.66,
      color,
    ),
    ...both((side) =>
      profile(
        [
          [front - 0.7, 0],
          [front - 0.1, 0.5],
          [front - 0.3, 1.05],
          [rear + 0.2, 1.05],
          [rear, 0.6],
          [rear + 0.6, 0],
        ],
        width * 0.17,
        DARK,
        side * width * 0.4,
      ),
    ),
    ...both((side) =>
      cuboid(size(hull * 0.94, width * 0.19, height * 0.2), color, {
        x: side * width * 0.405,
        y: mid,
        bottom: height * 0.38,
      }),
    ),
    tower(
      [
        { z: height * 0.58, width: width * 0.86, front: mid + 1.7, rear: mid - 2.7 },
        { z: height * 0.93, width: width * 0.7, front: mid + 1, rear: mid - 2.6 },
      ],
      color,
    ),
    rod([0, mid + 1, height * 0.74], [0, length / 2, height * 0.76], 0.12, color, { end: 0.09 }),
    ...both((side) =>
      rod([side * 0.7, mid - 0.4, height * 0.92], [side * 0.7, mid - 0.4, height], 0.35, DARK),
    ),
  ];
}

export function bicycle({ length, width, height }: Size, color: string): Part[] {
  const r = 0.34;
  const [front, rear] = [length / 2 - r, -length / 2 + r];
  const pedal = 0.08;
  const tube = (a: [number, number], b: [number, number]) =>
    rod([0, ...a], [0, ...b], 0.022, color, { sides: 6 });
  const human = size(0.3, Math.min(width, 0.5), 1.75);
  return [
    tire(front, r, 0.045),
    tire(rear, r, 0.045),
    tube([rear, r], [pedal - 0.1, 0.3]),
    tube([pedal - 0.1, 0.3], [-0.22, 0.88]),
    tube([-0.18, 0.75], [front - 0.14, 0.82]),
    tube([pedal - 0.1, 0.3], [front - 0.14, 0.72]),
    tube([front, r], [front - 0.17, 0.98]),
    rod([-width / 2, front - 0.15, 0.98], [width / 2, front - 0.15, 0.98], 0.02, DARK, { sides: 6 }),
    rod([0, -0.36, 0.9], [0, -0.1, 0.9], 0.06, DARK),
    ...figure(human, "#f97316", {
      hip: [-0.22, 0.95],
      shoulder: [0.1, height - 0.37],
      knee: [0.18, 0.72],
      ankle: [0.02, 0.3],
      elbow: [0.24, 1.15],
      hand: [front - 0.17, 1.02],
    }),
  ];
}

export function motorcycle({ length, width, height }: Size, color: string): Part[] {
  const r = 0.32;
  const [front, rear] = [length / 2 - r, -length / 2 + r];
  const wheelAt = (y: number) => wheel(0, y, r, 0.15);
  const human = size(0.32, 0.55, 1.75);
  return [
    wheelAt(front),
    wheelAt(rear),
    body(
      [
        { y: rear - 0.15, width: 0.12, height: 0.1, z: 0.82 },
        { y: -0.15, width: 0.3, height: 0.22, z: 0.74 },
        { y: 0.1, width: 0.38, height: 0.34, z: 0.8 },
        { y: 0.45, width: 0.3, height: 0.3, z: 0.84 },
        { y: 0.62, width: 0.2, height: 0.2, z: 0.9 },
      ],
      color,
    ),
    cuboid(size(0.6, 0.36, 0.4), STEEL, { y: 0.05, bottom: 0.22 }),
    ...both((side) =>
      rod([side * 0.1, front, r], [side * 0.1, front - 0.28, 0.95], 0.03, STEEL, { sides: 6 }),
    ),
    rod([-width / 2, front - 0.36, 1.02], [width / 2, front - 0.36, 1.02], 0.025, DARK, { sides: 6 }),
    rod([0, front - 0.2, 0.86], [0, front - 0.12, 0.86], 0.1, LAMP),
    ...both((side) => rod([side * 0.2, 0, 0.3], [side * 0.22, rear - 0.2, 0.4], 0.05, STEEL)),
    ...figure(human, "#334155", {
      hip: [-0.3, 0.9],
      shoulder: [-0.08, height - 0.37],
      knee: [0.14, 0.75],
      ankle: [-0.08, 0.3],
      elbow: [0.12, 1.05],
      hand: [front - 0.4, 1.05],
      spread: 0.8,
    }),
  ];
}

export function wheelchair({ length, width, height }: Size, seat: number): Part[] {
  const person = size(0.3, width * 0.72, 1.7);
  const y = -length * 0.18;
  return [
    ...both((side) => wheel(side * (width / 2 - 0.03), y, 0.31, 0.05)),
    ...both((side) => wheel(side * width * 0.36, length * 0.2, 0.1, 0.05)),
    cuboid(size(0.45, width * 0.7, 0.07), DARK, { y: y + 0.08, bottom: seat - 0.07 }),
    cuboid(size(0.06, width * 0.7, 0.5), DARK, { y: y - 0.18, bottom: seat }),
    ...both((side) =>
      rod(
        [side * width * 0.3, y - 0.2, seat + 0.45],
        [side * width * 0.3, -length / 2, seat + 0.48],
        0.02,
        STEEL,
      ),
    ),
    ...both((side) =>
      rod([side * width * 0.3, y + 0.3, seat], [side * width * 0.3, length / 2 - 0.12, 0.12], 0.02, STEEL),
    ),
    cuboid(size(0.22, width * 0.7, 0.03), STEEL, { y: length / 2 - 0.11, bottom: 0.09 }),
    ...shiftAll(sitting(size(person.length, person.width, (height - seat) / ABOVE_SEAT), "#38bdf8", seat), y),
  ];
}

/** A stroller with a seat for a baby. The person holds the handle behind it. */
export function stroller({ length, width, height }: Size, color: string): Part[] {
  const r = 0.12;
  return [
    ...[length / 2 - r, -length / 2 + 0.2].flatMap((y) =>
      both((side) => wheel(side * (width / 2 - 0.03), y, r, 0.05)),
    ),
    ...both((side) =>
      rod(
        [side * width * 0.42, length / 2 - r, r],
        [side * width * 0.42, -length / 2, height - 0.02],
        0.018,
        STEEL,
      ),
    ),
    ...both((side) =>
      rod(
        [side * width * 0.42, -length / 2 + 0.2, r],
        [side * width * 0.42, length * 0.1, height * 0.55],
        0.018,
        STEEL,
      ),
    ),
    rod(
      [-width * 0.42, -length / 2 + 0.02, height - 0.02],
      [width * 0.42, -length / 2 + 0.02, height - 0.02],
      0.02,
      DARK,
    ),
    profile(
      [
        [length * 0.38, 0.42],
        [length * 0.38, 0.62],
        [-length * 0.2, 0.7],
        [-length * 0.2, 0.42],
      ],
      width * 0.75,
      color,
    ),
    profile(
      [
        [length * 0.12, 0.7],
        [length * 0.08, 0.92],
        [-length * 0.12, 0.98],
        [-length * 0.26, 0.86],
        [-length * 0.2, 0.7],
      ],
      width * 0.75,
      DARK,
    ),
  ];
}
