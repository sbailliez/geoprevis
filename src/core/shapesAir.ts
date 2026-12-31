import type { Part, Size } from "./model.ts";
import { body, both, cuboid, loft, type Point, profile, rod, type Station, wheel } from "./solids.ts";

const GLASS = "#1e293b";
const DARK = "#334155";
const METAL = "#64748b";

/** Positions along the body are parts of the length: 0 is the nose and 1 is the rear end. */
export interface PlaneLayout {
  bodyM: number;
  /** Height of the body, when it is not round. */
  bodyHeightM?: number;
  /** Height of the lower side of the body above the ground, when the usual value is not correct. */
  lowM?: number;
  /** A line of windows along the cabin. */
  windows?: boolean;
  nose?: "airliner" | "fighter" | "propeller";
  /** Front edge of the wing at the body. */
  wingAt: number;
  /** Angle of the front edge of the wing. */
  sweep: number;
  /** Length of the wing at the body and at the tip, as parts of the length of the aircraft. */
  chord: [root: number, tip: number];
  wing?: "low" | "middle" | "high";
  tail?: "low" | "T" | "twin" | "V" | "fin only";
  /** Span of the horizontal tail as a part of the wingspan. */
  tailSpan?: number;
  /** Small wings in front, at this position. */
  canard?: number;
  engines?: {
    kind: "jet" | "propeller";
    /** Distance from the center as parts of the half span. */
    at: number[];
    lengthM: number;
    radiusM: number;
    /** Radius of the propeller. */
    propM?: number;
  };
  /** Engines on the two sides of the rear body. */
  rearEngines?: { at: number; lengthM: number; radiusM: number };
  /** Number of nozzles at the rear of a fighter. */
  nozzles?: 1 | 2;
  /** A fixed landing gear: position of the nose wheel and of the main wheels. */
  gear?: [nose: number, main: number];
  /** A propeller on the nose or on the rear end. */
  propeller?: { radiusM: number; at: "nose" | "rear" };
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** A disc that shows a turning propeller or rotor, across the y axis. */
const propeller = (x: number, y: number, z: number, radius: number): Part[] => [
  rod([x, y - 0.02, z], [x, y + 0.02, z], radius, "#facc15", { sides: 24, opacity: 0.18 }),
  rod([x, y - 0.15, z], [x, y + 0.2, z], radius * 0.12, DARK, { end: radius * 0.03 }),
];

/** A wing or a tail between a root and a tip. `y` is its front edge. */
interface Section {
  x: number;
  y: number;
  z: number;
  chord: number;
  thick: number;
}
const foil = ({ x, y, z, chord, thick }: Section): Point[] => [
  [x, y, z],
  [x, y - chord * 0.3, z + thick / 2],
  [x, y - chord, z],
  [x, y - chord * 0.3, z - thick / 2],
];
const wingPart = (sections: Section[], color: string): Part => loft(sections.map(foil), color);

/** A fin. Its thickness is on the x axis. */
const fin = (root: Section, tip: Section, color: string): Part =>
  loft(
    [root, tip].map(({ x, y, z, chord, thick }): Point[] => [
      [x, y, z],
      [x + thick / 2, y - chord * 0.35, z],
      [x, y - chord, z],
      [x - thick / 2, y - chord * 0.35, z],
    ]),
    color,
  );

export function airplane({ length, width, height }: Size, color: string, layout: PlaneLayout): Part[] {
  const {
    bodyM,
    bodyHeightM = bodyM,
    nose = "airliner",
    wing = "low",
    tail = "low",
    tailSpan = 0.36,
  } = layout;
  const { wingAt, sweep, chord, canard, engines, rearEngines, nozzles, gear, propeller: prop } = layout;
  const y = (s: number) => length * (0.5 - s);
  const half = width / 2;
  const fighter = nose === "fighter";
  const low =
    layout.lowM ??
    (gear
      ? Math.max(height * 0.2, 0.5)
      : Math.min(height * 0.2, bodyM * (engines && wing === "low" ? 0.42 : 0.3)));
  const center = low + bodyHeightM / 2;
  const top = low + bodyHeightM;
  const at = (s: number, w: number, h: number, up = 0): Station => ({
    y: y(s),
    width: bodyM * w,
    height: bodyHeightM * h,
    z: center + bodyHeightM * up,
  });
  const stations = {
    airliner: [
      at(0, 0.08, 0.08, -0.14),
      at(0.012, 0.42, 0.42, -0.1),
      at(0.04, 0.76, 0.76, -0.05),
      at(0.09, 0.97, 0.97),
      at(0.12, 1, 1),
      at(0.68, 1, 1),
      at(0.82, 0.76, 0.76, 0.1),
      at(0.94, 0.38, 0.4, 0.26),
      at(1, 0.1, 0.14, 0.33),
    ],
    fighter: [
      at(0, 0.03, 0.03, -0.05),
      at(0.06, 0.2, 0.3, -0.04),
      at(0.16, 0.42, 0.58),
      at(0.3, 0.6, 0.78),
      at(0.42, 0.95, 0.86),
      at(0.8, 1, 0.8),
      at(0.95, nozzles === 2 ? 0.9 : 0.6, 0.58),
    ],
    propeller: [
      prop?.at === "nose" ? at(0.03, 0.3, 0.3, -0.05) : at(0, 0.08, 0.08, -0.08),
      at(0.06, 0.62, 0.55, -0.08),
      at(0.2, 0.9, 0.68, -0.12),
      at(0.32, 1, 0.98),
      at(0.5, 1, 0.95),
      at(0.7, 0.55, 0.55, 0.06),
      at(prop?.at === "rear" ? 0.97 : 0.99, 0.12, 0.18, 0.12),
    ],
  }[nose];
  const parts: Part[] = [body(stations, color, fighter ? 0.8 : 1)];

  // Windows
  if (nose === "airliner") {
    parts.push(
      body(
        [
          at(0.034, 0.5, 0.2, 0.17),
          at(0.05, 0.72, 0.24, 0.19),
          at(0.075, 0.8, 0.2, 0.25),
          at(0.09, 0.5, 0.12, 0.34),
        ],
        GLASS,
        0.7,
      ),
    );
    if (layout.windows)
      parts.push(
        cuboid({ length: length * 0.56, width: bodyM * 1.004, height: bodyM * 0.07 }, GLASS, {
          y: y(0.41),
          bottom: center + bodyM * 0.08,
        }),
      );
  } else if (fighter) {
    parts.push(
      body(
        [
          at(0.13, 0.1, 0.1, 0.24),
          at(0.18, 0.32, 0.36, 0.32),
          at(0.25, 0.36, 0.42, 0.36),
          at(0.36, 0.14, 0.12, 0.38),
        ],
        GLASS,
      ),
    );
    for (const part of both((side) =>
      cuboid({ length: length * 0.3, width: bodyM * 0.26, height: bodyHeightM * 0.5 }, METAL, {
        x: side * bodyM * 0.4,
        y: y(0.45),
        bottom: low + bodyHeightM * 0.12,
      }),
    ))
      parts.push(part);
  } else if (prop?.at !== "rear") {
    parts.push(
      body(
        [
          at(0.21, 0.7, 0.1, 0.2),
          at(0.29, 1.01, 0.4, 0.24),
          at(0.46, 1.01, 0.4, 0.24),
          at(0.56, 0.6, 0.12, 0.3),
        ],
        GLASS,
        0.7,
      ),
    );
  }

  // Wing
  const wingZ = { low: low + bodyHeightM * 0.2, middle: center, high: top - bodyHeightM * 0.06 }[wing];
  const tipZ = wingZ + half * (wing === "high" ? (sweep > 10 ? -0.04 : 0.01) : fighter ? 0 : 0.09);
  const rootY = y(wingAt);
  const rootX = bodyM * 0.3;
  const tipY = rootY - Math.tan(radians(sweep)) * (half - rootX);
  const wingAtX = (x: number) => {
    const t = (x - rootX) / (half - rootX);
    return {
      y: rootY + (tipY - rootY) * t,
      z: wingZ + (tipZ - wingZ) * t,
      chord: length * (chord[0] + (chord[1] - chord[0]) * t),
    };
  };
  const thick = length * chord[0] * (fighter ? 0.05 : 0.12);
  parts.push(
    ...both((side) =>
      wingPart(
        [
          { x: side * rootX, ...wingAtX(rootX), thick },
          { x: side * half, ...wingAtX(half), thick: thick * 0.3 },
        ],
        METAL,
      ),
    ),
  );
  for (const share of engines?.at ?? []) {
    if (!engines) break;
    const { lengthM, radiusM, kind, propM = 0 } = engines;
    const place = wingAtX(share * half);
    const z = kind === "propeller" ? place.z : Math.max(place.z - radiusM * 1.25, radiusM + 0.15);
    const front = place.y + lengthM * (kind === "jet" ? 0.55 : 0.5);
    parts.push(
      ...both((side) =>
        body(
          (kind === "jet"
            ? [
                [0, 0.92],
                [0.12, 1],
                [0.6, 0.92],
                [1, 0.5],
              ]
            : [
                [0, 0.5],
                [0.15, 0.9],
                [0.6, 1],
                [1, 0.3],
              ]
          ).map(([t = 0, r = 1]) => ({
            x: side * share * half,
            y: front - lengthM * t,
            width: radiusM * 2 * r,
            height: radiusM * 2 * r,
            z,
          })),
          color,
        ),
      ),
    );
    if (kind === "jet") {
      parts.push(
        ...both((side) =>
          rod([side * share * half, front, z], [side * share * half, front + 0.03, z], radiusM * 0.8, GLASS, {
            sides: 16,
          }),
        ),
        ...both((side) =>
          profile(
            [
              [front - lengthM * 0.25, z + radiusM * 0.8],
              [place.y - lengthM * 0.1, place.z],
              [place.y - lengthM * 0.6, place.z],
              [front - lengthM * 0.8, z + radiusM * 0.5],
            ],
            radiusM * 0.25,
            METAL,
            side * share * half,
          ),
        ),
      );
    } else for (const side of [-1, 1]) parts.push(...propeller(side * share * half, front + 0.1, z, propM));
  }
  if (rearEngines) {
    const { at: s, lengthM, radiusM } = rearEngines;
    for (const side of [-1, 1]) {
      const x = side * (bodyM * 0.5 + radiusM * 1.05);
      const z = center + bodyHeightM * 0.28;
      const station = (t: number, r: number): Station => ({
        x,
        y: y(s) - lengthM * t,
        width: radiusM * 2 * r,
        height: radiusM * 2 * r,
        z,
      });
      parts.push(
        body([station(0, 0.9), station(0.15, 1), station(0.7, 0.92), station(1, 0.55)], color),
        rod([x, y(s), z], [x, y(s) + 0.03, z], radiusM * 0.78, GLASS, { sides: 16 }),
        cuboid({ length: lengthM * 0.5, width: radiusM * 1.6, height: radiusM * 0.25 }, METAL, {
          x: side * bodyM * 0.48,
          y: y(s) - lengthM * 0.45,
          bottom: z,
        }),
      );
    }
  }
  if (nozzles) {
    const xs = nozzles === 2 ? [-bodyM * 0.24, bodyM * 0.24] : [0];
    const radius = bodyHeightM * (nozzles === 2 ? 0.23 : 0.3);
    for (const x of xs)
      parts.push(
        rod([x, y(0.93), center], [x, y(0.985), center], radius, DARK, { end: radius * 0.75, sides: 12 }),
      );
  }

  // Tail
  const tailHalf = half * tailSpan;
  const tailChord = Math.max(chord[1] * 1.3, fighter ? 0.14 : 0.09);
  const tailRoot = 0.985 - tailChord - (sweep > 10 ? 0.05 : 0.01);
  const tailTip = 0.995 - tailChord * 0.45;
  const tailZ = tail === "T" ? height - 0.12 : center + bodyHeightM * (fighter ? 0 : 0.2);
  const tailAtBody = tail === "T" ? 0.02 : bodyM * (fighter ? 0.35 : 0.1);
  if (tail !== "fin only" && tail !== "V")
    parts.push(
      ...both((side) =>
        wingPart(
          [
            {
              x: side * tailAtBody,
              y: y(tailRoot),
              z: tailZ,
              chord: length * tailChord,
              thick: length * tailChord * 0.1,
            },
            {
              x: side * tailHalf,
              y: y(tailTip),
              z: tailZ,
              chord: length * tailChord * 0.45,
              thick: length * tailChord * 0.04,
            },
          ],
          METAL,
        ),
      ),
    );
  const finRoot = Math.min(0.8, tailRoot - 0.03);
  const finBase = center + bodyHeightM * (fighter ? 0.3 : 0.25);
  const finChord = 0.96 - finRoot;
  if (tail === "twin" || tail === "V") {
    const v = tail === "V";
    parts.push(
      ...both((side) =>
        fin(
          {
            x: side * bodyM * (v ? 0.1 : 0.42),
            y: y(v ? 0.84 : 0.74),
            z: finBase,
            chord: length * (v ? 0.1 : 0.2),
            thick: 0.12,
          },
          {
            x: side * (v ? tailHalf : bodyM * 0.62),
            y: y(v ? 0.88 : 0.86),
            z: height,
            chord: length * (v ? 0.06 : 0.09),
            thick: 0.06,
          },
          color,
        ),
      ),
    );
  } else {
    const straight = sweep < 10;
    parts.push(
      fin(
        { x: 0, y: y(finRoot), z: finBase, chord: length * finChord, thick: bodyM * 0.12 },
        {
          x: 0,
          y: y(tail === "T" ? 0.87 : straight ? 0.9 : 0.915),
          z: height,
          chord: length * (tail === "T" ? 0.11 : 0.08),
          thick: bodyM * 0.06,
        },
        color,
      ),
    );
  }
  if (canard)
    parts.push(
      ...both((side) =>
        wingPart(
          [
            {
              x: side * bodyM * 0.25,
              y: y(canard),
              z: center + bodyHeightM * 0.15,
              chord: length * 0.09,
              thick: 0.08,
            },
            {
              x: side * half * 0.38,
              y: y(canard + 0.08),
              z: center + bodyHeightM * 0.15,
              chord: length * 0.03,
              thick: 0.04,
            },
          ],
          METAL,
        ),
      ),
    );
  if (gear) {
    const [front, main] = gear;
    const track = Math.max(bodyM, width * 0.11);
    parts.push(
      wheel(0, y(front), 0.2, 0.14),
      rod([0, y(front), 0.2], [0, y(front), low + bodyHeightM * 0.25], 0.05, METAL),
      ...both((side) => wheel(side * track, y(main), 0.22, 0.16)),
      ...both((side) =>
        rod(
          [side * track, y(main), 0.22],
          [side * bodyM * 0.25, y(main), low + bodyHeightM * 0.2],
          0.05,
          METAL,
        ),
      ),
    );
    if (wing === "high")
      parts.push(
        ...both((side) =>
          rod(
            [side * bodyM * 0.4, rootY - 0.5, low + bodyHeightM * 0.2],
            [side * half * 0.45, rootY - 0.5, wingZ],
            0.04,
            METAL,
          ),
        ),
      );
  }
  if (prop)
    parts.push(
      ...propeller(
        0,
        prop.at === "nose" ? y(0.02) : y(0.985),
        center - bodyHeightM * (prop.at === "nose" ? 0.05 : -0.12),
        prop.radiusM,
      ),
    );
  return parts;
}

/** A wing with no tail. Its rear edge is a zigzag. */
export function flyingWing({ length, width, height }: Size, color: string): Part[] {
  const [half, front] = [width / 2, length / 2];
  const low = height * 0.35;
  const sections = [
    [0, 0, 0.98, 0.5],
    [0.12, 0.09, 0.78, 0.42],
    [0.28, 0.21, 0.96, 0.24],
    [0.62, 0.47, 0.72, 0.1],
    [0.97, 0.76, 1, 0.05],
    [1, 0.82, 0.9, 0.02],
  ].map(([x = 0, start = 0, end = 1, thick = 0.1]) => ({
    x: x * half,
    y: front - start * length,
    z: low + height * 0.3,
    chord: (end - start) * length,
    thick: thick * height * 1.3,
  }));
  const s = (t: number, w: number, h: number, z: number): Station => ({
    y: front - t * length,
    width: w,
    height: h,
    z,
  });
  return [
    wingPart(
      [
        ...sections
          .slice(1)
          .reverse()
          .map((v) => ({ ...v, x: -v.x })),
        ...sections,
      ],
      color,
    ),
    body(
      [
        s(0.05, 0.5, 0.3, low + height * 0.32),
        s(0.16, 3.4, height * 0.5, low + height * 0.38),
        s(0.3, 3.6, height * 0.54, low + height * 0.38),
        s(0.7, 1.5, 0.5, low + height * 0.38),
      ],
      color,
    ),
    body(
      [s(0.13, 1.6, 0.2, height * 0.8), s(0.18, 2.4, 0.5, height * 0.85), s(0.24, 2.2, 0.3, height * 0.91)],
      GLASS,
      0.7,
    ),
    ...both((side) =>
      body(
        [
          s(0.24, 2.4, 0.4, low + height * 0.48),
          s(0.34, 2.8, height * 0.32, low + height * 0.46),
          s(0.62, 2, 0.4, low + height * 0.4),
        ].map((v) => ({ ...v, x: side * 4.2 })),
        color,
        0.8,
      ),
    ),
  ];
}

export interface HelicopterLayout {
  rotorM: number;
  bodyM: number;
  gear: "skids" | "wheels";
  blades?: number;
  /** Distance from the mast to the nose, as a part of the rotor radius. */
  nose?: number;
  tailRotor?: "open" | "in a ring";
  /** Radius of the tail rotor as a part of the height. */
  tailRotorSize?: number;
  /** Two seats, one behind the other, and small wings with weapons. */
  attack?: boolean;
}

const rotor = (x: number, y: number, z: number, radius: number, blades: number): Part[] => [
  { kind: "cylinder", radius, height: 0.04, center: [x, y, z], color: "#facc15", opacity: 0.12 },
  rod([x, y, z - 0.2], [x, y, z + 0.08], 0.28, DARK),
  ...Array.from({ length: blades }, (_, i) => {
    const angle = ((i + 0.35) / blades) * 2 * Math.PI;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const w = Math.max(0.1, radius * 0.028);
    const point = (r: number, side: number, up: number): Point => [
      x + c * r - s * side * w,
      y + s * r + c * side * w,
      z + up,
    ];
    return loft(
      [0.25, radius].map((r) => [
        point(r, -1, -0.03),
        point(r, 1, -0.03),
        point(r, 1, 0.03),
        point(r, -1, 0.03),
      ]),
      DARK,
    );
  }),
];

/** The length is with turning rotors: from the front of the main rotor to the rear of the tail rotor. */
export function helicopter({ length, height }: Size, color: string, layout: HelicopterLayout): Part[] {
  const {
    rotorM,
    bodyM,
    gear,
    blades = 4,
    nose = 0.68,
    tailRotor = "open",
    tailRotorSize = 0.25,
    attack,
  } = layout;
  const radius = rotorM / 2;
  const mast = length / 2 - radius;
  const tailR = height * tailRotorSize;
  const hubY = -length / 2 + tailR;
  const hubZ = height * 0.98 - tailR;
  const low = height * (gear === "skids" ? 0.17 : 0.12);
  const roof = height * 0.7;
  const tall = roof - low;
  const front = mast + radius * nose;
  const back = mast - radius * 0.42;
  const cabin = front - back;
  const at = (t: number, w: number, bottom: number, top: number): Station => ({
    y: front - t * cabin,
    width: bodyM * w,
    height: (top - bottom) * tall,
    z: low + ((top + bottom) / 2) * tall,
  });
  const boomZ = low + tall * 0.72;
  const boom = Math.max(0.3, tall * 0.26);
  const parts: Part[] = [
    body(
      [
        at(0, 0.12, 0.2, 0.32),
        at(0.05, 0.45, 0.06, 0.48),
        at(0.16, 0.8, 0, 0.72),
        at(0.3, 1, 0, 0.98),
        at(0.75, 1, 0, 1),
        at(0.9, 0.8, 0.22, 0.98),
        { y: back - 0.05 * cabin, width: boom * 1.4, height: boom * 1.7, z: boomZ },
        { y: hubY + tailR * 0.3, width: boom * 0.6, height: boom * 0.7, z: boomZ + tall * 0.05 },
      ],
      color,
      0.75,
    ),
    // Engines below the rotor
    body(
      [
        { y: mast + radius * 0.24, width: bodyM * 0.4, height: height * 0.08, z: roof },
        { y: mast + radius * 0.12, width: bodyM * 0.66, height: height * 0.2, z: roof },
        { y: mast - radius * 0.25, width: bodyM * 0.62, height: height * 0.2, z: roof },
        { y: mast - radius * 0.42, width: bodyM * 0.3, height: height * 0.08, z: roof },
      ],
      METAL,
      0.7,
    ),
    rod([0, mast, roof], [0, mast, height * 0.95], 0.13, DARK),
    ...rotor(0, mast, height - 0.09, radius, blades),
  ];
  // Windshield, and a window in each side
  if (attack) {
    parts.push(
      body(
        [
          at(0.12, 0.4, 0.5, 0.7),
          at(0.24, 0.72, 0.6, 1.02),
          at(0.36, 0.72, 0.66, 1.14),
          at(0.52, 0.76, 0.7, 1.32),
          at(0.62, 0.5, 0.9, 1.2),
        ],
        GLASS,
        0.6,
      ),
      wingPart(
        [-1, 0, 1].map((side) => ({
          x: side * bodyM * 1.6,
          y: mast - 0.2,
          z: low + tall * 0.45,
          chord: 1.1,
          thick: 0.18,
        })),
        color,
      ),
      ...both((side) =>
        rod(
          [side * bodyM * 1.3, mast + 0.5, low + tall * 0.3],
          [side * bodyM * 1.3, mast - 1.4, low + tall * 0.3],
          0.26,
          DARK,
        ),
      ),
      rod([0, front - cabin * 0.2, low], [0, front - cabin * 0.02, low - 0.12], 0.06, DARK),
    );
  } else {
    parts.push(
      body(
        [
          at(0.07, 0.4, 0.36, 0.52),
          at(0.16, 0.76, 0.4, 0.75),
          at(0.29, 0.94, 0.5, 0.985),
          at(0.33, 0.9, 0.66, 0.96),
        ],
        GLASS,
        0.7,
      ),
      cuboid({ length: cabin * 0.13, width: bodyM * 1.02, height: tall * 0.4 }, GLASS, {
        y: front - cabin * 0.39,
        bottom: low + tall * 0.48,
      }),
      cuboid({ length: cabin * 0.2, width: bodyM * 1.02, height: tall * 0.36 }, GLASS, {
        y: front - cabin * 0.6,
        bottom: low + tall * 0.5,
      }),
    );
  }
  // Tail
  parts.push(
    fin(
      { x: 0, y: hubY + tailR * 1.5, z: boomZ, chord: tailR * 1.7, thick: boom * 0.35 },
      { x: 0, y: hubY + tailR * 0.5, z: hubZ + tailR * 0.35, chord: tailR * 0.9, thick: boom * 0.2 },
      color,
    ),
    wingPart(
      [-1, 0, 1].map((side) => ({
        x: side * radius * 0.22,
        y: hubY + tailR * 2.6,
        z: boomZ,
        chord: radius * 0.13,
        thick: 0.08,
      })),
      METAL,
    ),
  );
  const side = boom * 0.4 + 0.12;
  if (tailRotor === "open") {
    parts.push(
      rod([side - 0.02, hubY, hubZ], [side + 0.02, hubY, hubZ], tailR, "#facc15", {
        sides: 20,
        opacity: 0.25,
      }),
      rod([0, hubY, hubZ], [side + 0.05, hubY, hubZ], 0.08, DARK),
      ...[0.4, 1.97].map((angle) => {
        const [c, s] = [Math.cos(angle) * tailR, Math.sin(angle) * tailR];
        return rod([side, hubY - c, hubZ - s], [side, hubY + c, hubZ + s], 0.05, DARK, { sides: 6 });
      }),
    );
  } else {
    const z = boomZ + tall * 0.08;
    parts.push(
      rod([-0.16, hubY, z], [0.16, hubY, z], tailR, color, { sides: 20 }),
      rod([-0.18, hubY, z], [0.18, hubY, z], tailR * 0.72, DARK, { sides: 20 }),
    );
  }
  // Landing gear
  if (gear === "skids") {
    const track = bodyM * 0.62;
    const [a, b] = [front - cabin * 0.12, back + cabin * 0.12];
    parts.push(
      ...both((s) => rod([s * track, a, 0.06], [s * track, b, 0.06], 0.05, DARK)),
      ...both((s) => rod([s * track, a, 0.06], [s * track, a + 0.3, 0.2], 0.05, DARK)),
      ...[a - cabin * 0.16, b + cabin * 0.12].flatMap((y) =>
        both((s) => rod([s * track, y, 0.06], [s * bodyM * 0.3, y, low + tall * 0.1], 0.045, DARK)),
      ),
    );
  } else {
    const r = Math.min(0.34, height * 0.075);
    const [single, pair] = attack
      ? [hubY + length * 0.14, front - cabin * 0.4]
      : [front - cabin * 0.2, back + cabin * 0.22];
    const track = bodyM * (attack ? 0.65 : 0.5);
    parts.push(
      wheel(0, single, r * 0.8, 0.3),
      rod([0, single, r], [0, single, attack ? boomZ : low + tall * 0.15], 0.07, METAL),
      ...both((s) => wheel(s * track, pair, r, 0.25)),
      ...both((s) => rod([s * track, pair, r], [s * bodyM * 0.4, pair, low + tall * 0.2], 0.08, METAL)),
    );
  }
  return parts;
}

/** Two large rotors, in front and behind, as on a Chinook. */
export function tandem({ length, height }: Size, color: string, rotorM: number, bodyM: number): Part[] {
  const radius = rotorM / 2;
  const hub = length / 2 - radius;
  const low = height * 0.12;
  const roof = height * 0.6;
  const tall = roof - low;
  const at = (y: number, w: number, bottom: number, top: number): Station => ({
    y,
    width: bodyM * w,
    height: (top - bottom) * tall,
    z: low + ((top + bottom) / 2) * tall,
  });
  const nose = hub + 1.9;
  const rear = -hub - 1.9;
  const pylon = (y: number, long: number, top: number) =>
    body(
      [0, 0.15, 0.6, 1].map((t) => ({
        y: y + long * (0.4 - t),
        width: bodyM * 0.42 * (t === 0.15 || t === 0.6 ? 1 : 0.4),
        height: top - roof + 0.8,
        z: (top + roof - 0.8) / 2,
      })),
      color,
      0.6,
    );
  return [
    body(
      [
        at(nose, 0.3, 0.2, 0.5),
        at(nose - 0.5, 0.65, 0.05, 0.8),
        at(nose - 1.5, 0.78, 0, 1),
        at(rear + 3, 0.78, 0, 1),
        at(rear, 0.7, 0.45, 1),
      ],
      color,
      0.5,
    ),
    body(
      [at(nose - 0.15, 0.4, 0.42, 0.66), at(nose - 0.55, 0.68, 0.44, 0.84), at(nose - 1.3, 0.76, 0.5, 1)],
      GLASS,
      0.6,
    ),
    // Fuel tanks on the two sides
    ...both((side) =>
      body(
        [5, 4.4, -4.4, -5].map((y, i) => ({
          x: side * bodyM * 0.4,
          y,
          width: bodyM * (i % 3 ? 0.2 : 0.1),
          height: tall * (i % 3 ? 0.4 : 0.2),
          z: low + tall * 0.22,
        })),
        color,
        0.7,
      ),
    ),
    ...Array.from({ length: 5 }, (_, i) =>
      cuboid({ length: 0.5, width: bodyM * 0.785, height: 0.5 }, GLASS, {
        y: 3.4 - i * 1.7,
        bottom: low + tall * 0.58,
      }),
    ),
    pylon(hub, 3, height * 0.8),
    pylon(-hub, 4.2, height * 0.94),
    ...both((side) =>
      rod(
        [side * bodyM * 0.24, -hub + 0.8, roof + 0.5],
        [side * bodyM * 0.24, -hub - 1.5, roof + 0.5],
        0.42,
        METAL,
      ),
    ),
    rod([0, hub, height * 0.7], [0, hub, height * 0.84], 0.2, DARK),
    ...rotor(0, hub, height * 0.85, radius, 3),
    ...rotor(0, -hub, height - 0.09, radius, 3),
    ...[4, -4.6].flatMap((y) => both((side) => wheel(side * bodyM * 0.4, y, 0.36, 0.35))),
  ];
}

/** The rotors point up, as for a landing. The width is with the rotors. */
export function tiltrotor(
  { length, width, height }: Size,
  color: string,
  rotorM: number,
  bodyM: number,
): Part[] {
  const radius = rotorM / 2;
  const x = width / 2 - radius;
  const wingZ = height * 0.58;
  const y = (s: number) => length * (0.5 - s);
  const low = height * 0.1;
  const top = height * 0.52;
  const at = (s: number, w: number, bottom: number, upper: number): Station => ({
    y: y(s),
    width: bodyM * w,
    height: (upper - bottom) * (top - low),
    z: low + ((upper + bottom) / 2) * (top - low),
  });
  const wingY = y(0.4);
  return [
    body(
      [
        at(0, 0.15, 0.2, 0.4),
        at(0.05, 0.6, 0.06, 0.62),
        at(0.14, 0.92, 0, 0.92),
        at(0.25, 1, 0, 1),
        at(0.68, 1, 0, 1),
        at(0.96, 0.6, 0.6, 1),
      ],
      color,
      0.65,
    ),
    body([at(0.045, 0.4, 0.45, 0.62), at(0.1, 0.84, 0.46, 0.86), at(0.17, 0.9, 0.55, 1)], GLASS, 0.7),
    cuboid({ length: 3.4, width: bodyM * 0.7, height: wingZ - top + 0.4 }, color, {
      y: wingY - 1.4,
      bottom: top - 0.2,
    }),
    wingPart(
      [-1, 0, 1].map((side) => ({
        x: side * x,
        y: wingY - Math.abs(side) * -0.4,
        z: wingZ,
        chord: 2.5,
        thick: 0.55,
      })),
      METAL,
    ),
    ...both((side) =>
      loft(
        [
          [wingZ - 1.4, 0.5],
          [wingZ - 0.6, 0.85],
          [wingZ + 1, 0.85],
          [height - 0.35, 0.4],
        ].map(([z = 0, r = 1]) =>
          Array.from({ length: 12 }, (_, i): Point => {
            const angle = (i / 12) * 2 * Math.PI;
            return [side * x + Math.cos(angle) * r * 0.75, wingY - 0.6 + Math.sin(angle) * r, z];
          }),
        ),
        color,
      ),
    ),
    ...[-1, 1].flatMap((side) => rotor(side * x, wingY - 0.6, height - 0.09, radius, 3)),
    wingPart(
      [-1, 0, 1].map((side) => ({
        x: side * 2.8,
        y: y(0.88),
        z: top - 0.1,
        chord: length * 0.11,
        thick: 0.25,
      })),
      METAL,
    ),
    ...both((side) =>
      fin(
        { x: side * 2.8, y: y(0.85), z: top - 0.9, chord: length * 0.14, thick: 0.25 },
        { x: side * 2.8, y: y(0.9), z: height * 0.8, chord: length * 0.095, thick: 0.15 },
        color,
      ),
    ),
    wheel(0, y(0.12), 0.3, 0.3),
    rod([0, y(0.12), 0.3], [0, y(0.12), low + 0.3], 0.08, METAL),
    ...both((side) => wheel(side * bodyM * 0.55, y(0.58), 0.38, 0.35)),
    ...both((side) =>
      body(
        [1.6, 1, -1.6, -2.4].map((d, i) => ({
          x: side * bodyM * 0.52,
          y: y(0.55) + d,
          width: i % 3 ? 0.7 : 0.3,
          height: i % 3 ? 1 : 0.4,
          z: low + 0.6,
        })),
        color,
        0.7,
      ),
    ),
  ];
}
