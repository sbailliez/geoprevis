import type { Part, Size } from "./model.ts";
import { sitting } from "./shapesPeople.ts";
import {
  body,
  both,
  cuboid,
  loft,
  type Point,
  profile,
  rod,
  type Station,
  shift,
  size,
  slab,
  tower,
} from "./solids.ts";

const GLASS = "#1e293b";
const WHITE = "#f8fafc";
const DARK = "#334155";
const DECK = "#64748b";
const LINE = "#e2e8f0";
const STEEL = "#94a3b8";

export interface HullLayout {
  /** Height of the main deck above the water. */
  deck: number;
  /** Where the bow becomes the full width, as a part of the length from the front. */
  bow?: number;
  /** Width of the stern as a part of the full width. */
  stern?: number;
  /** Width at the water as a part of the width at the deck. */
  water?: number;
  /** How much higher the deck is at the bow, as a part of the deck height. */
  rise?: number;
  /** Beam of the hull, when a flight deck is wider. */
  beam?: number;
  deckColor?: string;
}

/** The origin is on the waterline. Positions are parts of the length: 0 is the bow and 1 is the stern. */
class Frame {
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly deck: number;
  constructor({ length, width, height }: Size, deck: number) {
    this.length = length;
    this.width = width;
    this.height = height;
    this.deck = deck;
  }
  y(s: number): number {
    return this.length * (0.5 - s);
  }
  /** A block with a sloped front. `slope` is a part of its height. */
  house(
    from: number,
    to: number,
    w: number,
    bottom: number,
    top: number,
    color = WHITE,
    slope = 0,
    x = 0,
  ): Part {
    const lean = (top - bottom) * slope;
    return tower(
      [
        { z: bottom, width: w * this.width, front: this.y(from), rear: this.y(to), x: x * this.width },
        {
          z: top,
          width: w * this.width * (slope ? 0.92 : 1),
          front: this.y(from) - lean,
          rear: this.y(to),
          x: x * this.width,
        },
      ],
      color,
    );
  }
  /** A band of windows around a block. For a block with a sloped front, give its lower and upper end and its slope. */
  windows(
    from: number,
    to: number,
    w: number,
    bottom: number,
    top: number,
    x = 0,
    block?: [number, number, number],
  ): Part {
    const more = Math.max(0.03, this.width * 0.004);
    const [low, high, slope] = block ?? [bottom, top, 0];
    const level = (z: number) => ({
      z,
      x: x * this.width,
      width: w * this.width * (slope ? 1 - (0.08 * (z - low)) / (high - low) : 1) + more * 2,
      front: this.y(from) - (z - low) * slope + more,
      rear: this.y(to) - more,
    });
    return tower([level(bottom), level(top)], GLASS);
  }
  mast(s: number, bottom: number, top = this.height, radius = this.width * 0.012, x = 0): Part {
    return rod([x * this.width, this.y(s), bottom], [x * this.width, this.y(s), top], radius, LINE, {
      end: radius * 0.5,
    });
  }
  /** A round or oval chimney. */
  funnel(s: number, long: number, wide: number, bottom: number, top: number, color: string, x = 0): Part {
    const ring = (z: number, back: number): Point[] =>
      Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * 2 * Math.PI;
        return [
          x * this.width + (Math.cos(angle) * wide) / 2,
          this.y(s) - back + (Math.sin(angle) * long) / 2,
          z,
        ];
      });
    return loft([ring(bottom, 0), ring(top, (top - bottom) * 0.15)], color);
  }
}

function hull(f: Frame, color: string, layout: HullLayout): Part[] {
  const {
    deck,
    bow = 0.16,
    stern = 0.85,
    water = 0.9,
    rise = 0.25,
    beam = f.width,
    deckColor = DECK,
  } = layout;
  // Bow: a narrow point that becomes wide. The stem is inclined, so the water line is shorter than the deck.
  const stations = [
    [0, 0.02, 1],
    [bow * 0.2, 0.36, 0.85],
    [bow * 0.5, 0.72, 0.55],
    [bow, 0.98, 0.2],
    [bow * 1.4, 1, 0],
    [0.85, 1, 0],
    [1, stern, 0],
  ] as const;
  const lean = Math.min(deck * 0.6, f.length * 0.05);
  const at = (z: number, w: (n: number) => number) =>
    stations.map(([s, wide, up]) => ({ s, up, half: (beam / 2) * w(wide), z }));
  const [low, high] = [at(0, (n) => n * water * (n < 0.9 ? 0.75 : 1)), at(deck, (n) => n)];
  const ring = (i: number, inset: number, from: number, to: number): Point[] => {
    const [a, b] = [low[i], high[i]];
    if (!a || !b) return [];
    const top = deck * (1 + rise * b.up);
    const point = (t: number, side: number): Point => [
      side * Math.max(0.01, (a.half + (b.half - a.half) * t) * inset),
      f.y(b.s) - lean * (1 - t) * Math.max(0, 1 - b.s / bow),
      top * t,
    ];
    return [point(from, -1), point(from, 1), point(to, 1), point(to, -1)];
  };
  const section = (inset: number, from: number, to: number, paint: string) =>
    loft(
      stations.map((_, i) => ring(i, inset, from, to)),
      paint,
    );
  return [section(1, 0, 1, color), section(0.93, 0.98, 1.004, deckColor)];
}

/** A tower for the crew at the rear of a cargo ship, with wings for the bridge. */
function bridgeTower(f: Frame, from: number, to: number, top: number, w = 0.7, funnel = "#1d4ed8"): Part[] {
  const { deck, length, width } = f;
  const floors = Math.max(2, Math.floor((top - deck) / 7));
  const step = (top - deck - 3) / floors;
  return [
    f.house(from, to, w, deck, top - 3),
    ...Array.from({ length: floors }, (_, i) =>
      f.windows(from, to, w, deck + step * (i + 0.45), deck + step * (i + 0.45) + 1.1),
    ),
    f.house(from - 4 / length, from + (to - from) * 0.45, 1, top - 3, top),
    f.windows(from - 4 / length, from + (to - from) * 0.45, 0.99, top - 2, top - 0.9),
    f.mast(from + (to - from) * 0.3, top, f.height, width * 0.01),
    f.funnel(to + 0.018, length * 0.022, width * 0.2, deck, top - 2, funnel),
  ];
}

const BOX_COLORS = ["#b91c1c", "#1d4ed8", "#15803d", "#d97706", "#94a3b8", "#0e7490", "#9a3412"];

/** Containers in bays of 40 ft. */
function containers(f: Frame, from: number, to: number, top: number): Part[] {
  const bays = Math.max(1, Math.round(((to - from) * f.length) / 14.5));
  const pitch = (to - from) / bays;
  return Array.from({ length: bays }, (_, bay) => bay).flatMap((bay) =>
    [-1, 0, 1].map((column) => {
      const paint = BOX_COLORS[(bay * 3 + column * 2 + 7) % BOX_COLORS.length] ?? "#b91c1c";
      const less = ((bay * 7 + (column + 1) * 5) % 4) * 2.6;
      const s = from + pitch * bay;
      return f.house(s, s + 12.2 / f.length, 0.315, f.deck, top - less, paint, 0, column * 0.32);
    }),
  );
}

/** A gun on a ship. */
const gun = (f: Frame, s: number, deck: number, scale: number, color: string): Part[] => [
  tower(
    [
      { z: deck, width: 3.6 * scale, front: f.y(s) + 2.4 * scale, rear: f.y(s) - 2.6 * scale },
      { z: deck + 2.8 * scale, width: 2.4 * scale, front: f.y(s) + 0.8 * scale, rear: f.y(s) - 2.2 * scale },
    ],
    color,
  ),
  rod(
    [0, f.y(s) + 1.2 * scale, deck + 1.7 * scale],
    [0, f.y(s) + 7.5 * scale, deck + 2.5 * scale],
    0.16 * scale,
    DARK,
  ),
];

/** Lines and a ring for helicopters. */
const helipad = (f: Frame, from: number, to: number, w: number, deck: number): Part[] => [
  f.house(from, to, w, deck, deck + 0.15, "#475569"),
  f.house(from + 0.005, to - 0.005, 0.02, deck + 0.15, deck + 0.22, WHITE),
  cuboid(size(0.5, w * f.width * 0.8, 0.07), WHITE, { y: f.y((from + to) / 2), bottom: deck + 0.15 }),
];

export type ShipDesign =
  | {
      type: "warship";
      hull: HullLayout;
      bridge: number;
      funnels: number;
      guns?: number;
      stealth?: boolean;
      helipad?: boolean;
    }
  | {
      type: "carrier";
      hull: HullLayout;
      islands: { at: number; long: number; high: number }[];
      angled: boolean;
      ramp?: boolean;
    }
  | { type: "stealth"; hull: HullLayout; house: number }
  | { type: "trimaran"; hull: HullLayout; house: number }
  | { type: "container"; hull: HullLayout; stack: number; tower: number; at: number; funnelAt?: number }
  | { type: "tanker" | "bulk"; hull: HullLayout; tower: number; at: number }
  | { type: "cruise" | "liner"; hull: HullLayout; top: number }
  | { type: "submarine"; bodyM: number; sailAt: number; sailLong: number }
  | {
      type:
        | "jet ski"
        | "open boat"
        | "sailboat"
        | "cabin boat"
        | "trawler"
        | "tug"
        | "fast ferry"
        | "double-ended ferry";
      hull: HullLayout;
      house: number;
    };

export function ship(sizeM: Size, color: string, design: ShipDesign): Part[] {
  if (design.type === "submarine") return submarine(sizeM, color, design);
  const { deck } = design.hull;
  const f = new Frame(sizeM, deck);
  const { length, width, height } = sizeM;
  const base = () => hull(f, color, design.hull);

  switch (design.type) {
    case "warship": {
      const { bridge, funnels, guns = 1, stealth, helipad: pad = true } = design;
      const grey = color;
      const top = deck + bridge;
      const k = width / 20;
      const hangar = deck + bridge * 0.5;
      const lean = stealth ? 0.35 : 0.18;
      return [
        ...base(),
        ...gun(f, 0.15, deck * 1.04, k, grey),
        f.house(0.2, 0.25, 0.5, deck, deck + 1.2 * k, DARK),
        f.house(0.27, 0.42, 0.88, deck, deck + bridge * 0.55, grey, lean),
        f.house(0.285, 0.39, 0.74, deck + bridge * 0.55, top, grey, lean),
        f.windows(0.285, 0.36, 0.74, top - bridge * 0.2, top - bridge * 0.1, 0, [
          deck + bridge * 0.55,
          top,
          lean,
        ]),
        f.house(0.42, 0.62, 0.62, deck, deck + bridge * 0.32, grey),
        ...Array.from({ length: funnels }, (_, i) =>
          f.house(
            0.45 + i * 0.13,
            0.5 + i * 0.13,
            0.36,
            deck + bridge * 0.3,
            deck + bridge * 0.85,
            DECK,
            0.12,
          ),
        ),
        // A mast with crossbars
        rod([0, f.y(0.385), top - 1], [0, f.y(0.4), height], width * 0.035, grey, { end: width * 0.01 }),
        ...[0.35, 0.65].map((t) => {
          const z = top + (height - top) * t;
          const half = width * (0.28 - t * 0.18);
          return rod([-half, f.y(0.392), z], [half, f.y(0.392), z], width * 0.012, grey, { sides: 6 });
        }),
        f.house(0.62, 0.78, 0.8, deck, hangar, grey),
        cuboid(size(0.2, width * 0.5, (hangar - deck) * 0.75), DARK, { y: f.y(0.78), bottom: deck }),
        rod([0, f.y(0.68), hangar], [0, f.y(0.68), hangar + 3 * k], 1.1 * k, WHITE, { end: 0.7 * k }),
        ...(guns > 1 ? gun(f, 0.95, deck, k, grey) : []),
        ...(pad ? helipad(f, 0.8, guns > 1 ? 0.92 : 0.97, 0.8, deck) : []),
      ];
    }
    case "carrier": {
      const { islands, angled, ramp } = design;
      const plate = deck * 0.88;
      const w = width / 2;
      const beam = (design.hull.beam ?? width) / 2;
      const outline = (points: [number, number][]) => points.map(([x, s]) => [x, f.y(s)] as [number, number]);
      const right = islands.length ? w : beam;
      // The deck is at its full width before the first island.
      const first = Math.min(0.38, ...islands.map(({ at }) => at - 0.03));
      const bowHalf = beam * (ramp ? 0.85 : 0.55);
      return [
        ...hull(f, color, { ...design.hull, deck: plate, rise: 0 }),
        slab(
          outline([
            [-bowHalf, 0.005],
            [bowHalf, 0.005],
            [beam * 0.95, 0.2],
            [beam * 0.95, 0.99],
            [-beam * 0.95, 0.99],
            [-beam * 0.95, 0.2],
          ]),
          plate,
          deck,
          DECK,
        ),
        slab(
          outline([
            [beam * 0.5, first - 0.12],
            [right, first],
            [right, 0.85],
            [beam * 0.5, 0.92],
          ]),
          plate,
          deck,
          DECK,
        ),
        ...(!angled && w > beam
          ? [
              slab(
                outline([
                  [-beam * 0.5, first - 0.12],
                  [-w, first],
                  [-w, 0.85],
                  [-beam * 0.5, 0.92],
                ]),
                plate,
                deck,
                DECK,
              ),
            ]
          : []),
        ...(angled
          ? [
              slab(
                outline([
                  [-beam * 0.5, 0.2],
                  [-w, 0.38],
                  [-w, 0.7],
                  [-beam * 0.5, 0.96],
                ]),
                plate,
                deck,
                DECK,
              ),
              slab(
                outline([
                  [-w * 0.96, 0.4],
                  [-w * 0.94, 0.385],
                  [beam * 0.3, 0.985],
                  [beam * 0.26, 0.99],
                ]),
                deck,
                deck + 0.12,
                WHITE,
              ),
              slab(
                outline([
                  [-w * 0.6, 0.31],
                  [-w * 0.57, 0.3],
                  [beam * 0.72, 0.93],
                  [beam * 0.69, 0.945],
                ]),
                deck,
                deck + 0.12,
                WHITE,
              ),
            ]
          : [
              slab(
                outline([
                  [-beam * 0.45, 0.03],
                  [-beam * 0.42, 0.03],
                  [-beam * 0.42, 0.97],
                  [-beam * 0.45, 0.97],
                ]),
                deck,
                deck + 0.12,
                WHITE,
              ),
            ]),
        ...(ramp
          ? [
              profile(
                [
                  [f.y(0.005), deck],
                  [f.y(0.005), deck + 6],
                  [f.y(0.17), deck],
                ],
                beam * 0.8,
                "#94a3b8",
                -beam * 0.42,
              ),
            ]
          : [
              slab(
                outline([
                  [beam * 0.3, 0.03],
                  [beam * 0.33, 0.03],
                  [beam * 0.33, 0.28],
                  [beam * 0.3, 0.28],
                ]),
                deck,
                deck + 0.12,
                WHITE,
              ),
            ]),
        ...islands.flatMap(({ at, long, high }, i) => {
          const x = right / width - 0.075;
          const top = deck + high;
          return [
            f.house(at, at + long, 0.1, deck, deck + high * 0.62, color, 0.08, x),
            f.house(at + long * 0.08, at + long * 0.75, 0.115, deck + high * 0.62, top, color, 0.05, x),
            f.windows(at + long * 0.08, at + long * 0.75, 0.115, top - high * 0.22, top - high * 0.12, x, [
              deck + high * 0.62,
              top,
              0.05,
            ]),
            f.mast(at + long * 0.5, top, i ? top + (height - top) * 0.7 : height, width * 0.012, x),
            cuboid(size(1.2, width * 0.1, 2.4), DARK, {
              x: x * width,
              y: f.y(at + long * 0.5),
              bottom: top + (height - top) * 0.35,
            }),
          ];
        }),
      ];
    }
    case "stealth": {
      const top = deck + design.house;
      const beam = width / 2;
      const narrow = (s: number, w: number, z: number): Point[] => [
        [-beam * w, f.y(s), 0],
        [beam * w, f.y(s), 0],
        [beam * w * 0.72, f.y(s) - (s < 0.1 ? length * 0.045 : 0), z],
        [-beam * w * 0.72, f.y(s) - (s < 0.1 ? length * 0.045 : 0), z],
      ];
      return [
        loft(
          [
            narrow(0, 0.02, deck),
            narrow(0.12, 0.45, deck),
            narrow(0.3, 0.88, deck),
            narrow(0.45, 1, deck),
            narrow(1, 0.9, deck),
          ],
          color,
        ),
        ...[0.24, 0.31].map((s) => f.house(s, s + 0.045, 0.22, deck, deck + 3.4, color, 0.7)),
        tower(
          [
            { z: deck, width: width * 0.68, front: f.y(0.4), rear: f.y(0.72) },
            { z: top, width: width * 0.4, front: f.y(0.46), rear: f.y(0.6) },
          ],
          color,
        ),
        tower(
          [0.42, 0.48].map((t) => ({
            z: deck + design.house * t,
            width: width * (0.68 - 0.28 * t) + 0.2,
            front: f.y(0.4 + 0.06 * t) + 0.1,
            rear: f.y(0.72 - 0.12 * t) - 0.1,
          })),
          GLASS,
        ),
        f.house(0.72, 0.78, 0.5, deck, deck + 5, color),
        ...helipad(f, 0.8, 0.98, 0.6, deck),
      ];
    }
    case "trimaran": {
      const top = deck + design.house;
      return [
        ...hull(f, color, { ...design.hull, beam: width * 0.42 }),
        ...both((side) => {
          const x = side * width * 0.44;
          return shift(
            body(
              [0.42, 0.5, 0.92, 0.97].map((s, i) => ({
                y: f.y(s),
                width: width * (i ? 0.1 : 0.02),
                height: deck * 0.98,
                z: deck * 0.49,
              })),
              color,
              0.5,
            ),
            x,
            0,
          );
        }),
        slab(
          [
            [-width * 0.2, f.y(0.32)],
            [width * 0.2, f.y(0.32)],
            [width * 0.495, f.y(0.44)],
            [width * 0.495, f.y(0.97)],
            [-width * 0.495, f.y(0.97)],
            [-width * 0.495, f.y(0.44)],
          ],
          deck * 0.6,
          deck,
          color,
        ),
        tower(
          [
            { z: deck, width: width * 0.62, front: f.y(0.27), rear: f.y(0.68) },
            { z: top, width: width * 0.42, front: f.y(0.36), rear: f.y(0.66) },
          ],
          color,
        ),
        tower(
          [0.6, 0.76].map((t) => ({
            z: deck + design.house * t,
            width: width * (0.62 - 0.2 * t) + 0.2,
            front: f.y(0.27 + 0.09 * t) + 0.1,
            rear: f.y(0.42),
          })),
          GLASS,
        ),
        ...gun(f, 0.17, deck * 1.05, 0.8, color),
        rod([0, f.y(0.48), top - 0.5], [0, f.y(0.5), height], 1.2, color, { end: 0.3 }),
        ...helipad(f, 0.7, 0.96, 0.8, deck),
      ];
    }
    case "container": {
      const { stack, tower: high, at, funnelAt } = design;
      const parts = [...base(), ...bridgeTower(f, at, at + 0.035, deck + high, 0.85, color)];
      const top = deck + stack;
      const end = funnelAt ?? 0.965;
      parts.push(...containers(f, 0.09, at - 0.012, top));
      if (funnelAt === undefined) {
        if (at < 0.8) parts.push(...containers(f, at + 0.065, end, top));
      } else {
        parts.push(
          ...containers(f, at + 0.065, funnelAt - 0.01, top),
          ...containers(f, funnelAt + 0.045, 0.97, top),
        );
        parts.push(
          f.house(funnelAt, funnelAt + 0.03, 0.5, deck, top + 4),
          f.funnel(funnelAt + 0.015, 9, 9, top + 4, top + 10, color),
        );
      }
      return parts;
    }
    case "tanker":
    case "bulk": {
      const { tower: high, at } = design;
      const parts = [...base(), ...bridgeTower(f, at, at + 0.045, deck + high, 0.72, DARK)];
      if (design.type === "tanker") {
        for (const x of [-0.06, -0.02, 0.02, 0.06])
          parts.push(
            rod([x * width, f.y(0.1), deck + 1.6], [x * width, f.y(at - 0.02), deck + 1.6], 0.45, "#cbd5e1", {
              sides: 6,
            }),
          );
        for (const s of [0.47, 0.485, 0.5])
          parts.push(
            rod([-width * 0.44, f.y(s), deck + 1.4], [width * 0.44, f.y(s), deck + 1.4], 0.45, "#cbd5e1", {
              sides: 6,
            }),
          );
        for (const part of both((side) =>
          rod([side * width * 0.2, f.y(0.52), deck], [side * width * 0.2, f.y(0.52), deck + 14], 0.8, LINE),
        ))
          parts.push(part);
        for (const part of both((side) =>
          rod(
            [side * width * 0.2, f.y(0.52), deck + 13],
            [side * width * 0.24, f.y(0.45), deck + 9],
            0.4,
            LINE,
          ),
        ))
          parts.push(part);
      } else {
        for (let i = 0; i < 7; i++) {
          const s = 0.1 + i * ((at - 0.13) / 7);
          parts.push(f.house(s, s + (at - 0.13) / 9.5, 0.55, deck, deck + 2.2, "#b45309"));
        }
      }
      parts.push(f.mast(0.05, deck, deck * 1.2 + 12, width * 0.012));
      return parts;
    }
    case "cruise":
    case "liner": {
      const top = deck + design.top;
      const liner = design.type === "liner";
      const floors = liner ? 7 : 11;
      const step = design.top / (floors + 1);
      const [from, to] = liner ? [0.2, 0.9] : [0.13, 0.965];
      const parts: Part[] = [...base()];
      // Each floor starts a little more to the rear, and each has a dark line of balconies.
      for (let i = 0; i <= floors; i++) {
        const front = from + i * (liner ? 0.009 : 0.006);
        const rear = to - i * (liner ? 0.018 : 0.006);
        const z = deck + step * i;
        parts.push(f.house(front, rear, i > floors - 2 ? 0.8 : 0.97, z, z + step, WHITE));
        if (i < floors)
          parts.push(
            f.windows(
              front + 0.004,
              rear - 0.004,
              i > floors - 2 ? 0.8 : 0.97,
              z + step * 0.35,
              z + step * 0.75,
            ),
          );
      }
      const bridge = deck + step * (liner ? 6 : 4);
      parts.push(
        f.house(from + 0.02, from + 0.045, 1, bridge, bridge + step, WHITE),
        f.windows(from + 0.0195, from + 0.045, 0.99, bridge + step * 0.35, bridge + step * 0.8),
      );
      for (let i = 0; i < 9; i++)
        for (const part of both((side) =>
          cuboid(size(length * 0.03, 1.2, step * 0.7), "#f97316", {
            x: side * width * 0.488,
            y: f.y(0.3 + i * 0.055),
            bottom: deck + step * 0.15,
          }),
        ))
          parts.push(part);
      if (liner) {
        parts.push(f.funnel(0.55, 17, 10, top, height - 1.5, "#b91c1c"), f.mast(0.29, top, height, 0.5));
        parts.push(f.funnel(0.555, 15, 9, height - 2.5, height, "#111827"));
      } else {
        parts.push(
          f.funnel(0.74, 16, 14, top, height, "#1d4ed8"),
          f.mast(0.22, top, height - 2, 0.6),
          // A glass dome in front, and pools
          body(
            [0, 0.3, 0.7, 1].map((t) => ({
              y: f.y(0.21 + t * 0.09),
              width: width * (t === 0.3 || t === 0.7 ? 0.7 : 0.3),
              height: 13,
              z: top,
            })),
            "#7dd3fc",
            1,
          ),
          ...[0.4, 0.5, 0.6].map((s) => f.house(s, s + 0.06, 0.4, top, top + 0.4, "#22d3ee")),
        );
      }
      return parts;
    }
    case "jet ski":
      return [
        ...base(),
        profile(
          [
            [length * 0.28, deck],
            [length * 0.05, height * 0.82],
            [-length * 0.02, height * 0.8],
            [-length * 0.05, deck],
          ],
          width * 0.4,
          WHITE,
        ),
        rod(
          [-width * 0.32, length * 0.03, height - 0.04],
          [width * 0.32, length * 0.03, height - 0.04],
          0.03,
          DARK,
        ),
        rod([0, length * 0.03, height * 0.7], [0, length * 0.03, height - 0.04], 0.05, DARK),
        profile(
          [
            [-length * 0.02, deck],
            [-length * 0.04, deck + 0.26],
            [-length * 0.38, deck + 0.3],
            [-length * 0.4, deck],
          ],
          width * 0.32,
          DARK,
        ),
      ];
    case "open boat": {
      return [
        ...base(),
        f.house(0.3, 0.9, 0.7, deck, deck + 0.02, "#e7e5e4"),
        f.house(0.47, 0.57, 0.36, deck, deck + 0.7, WHITE),
        profile(
          [
            [f.y(0.47), deck + 0.7],
            [f.y(0.5), height],
            [f.y(0.51), height],
            [f.y(0.49), deck + 0.7],
          ],
          width * 0.34,
          GLASS,
        ),
        f.house(0.64, 0.72, 0.4, deck, deck + 0.2, DARK),
        tower(
          [
            { z: 0.1, width: 0.2, front: f.y(0.975), rear: f.y(1) },
            { z: deck, width: 0.3, front: f.y(0.94), rear: f.y(1) },
            { z: deck + 0.45, width: 0.36, front: f.y(0.94), rear: f.y(1) },
          ],
          "#111827",
        ),
        ...sitting(size(0.3, 0.5, 1.55), "#f97316", deck + 0.2).map((part) => shift(part, 0, f.y(0.66))),
      ];
    }
    case "sailboat": {
      const [mast, boom] = [f.y(0.42), deck + 1.5];
      const sail = (points: [number, number][], paint: string) => profile(points, 0.05, paint);
      return [
        ...base(),
        f.house(0.3, 0.66, 0.5, deck, deck + design.house, WHITE, 0.8),
        f.windows(0.3, 0.64, 0.5, deck + design.house * 0.35, deck + design.house * 0.7, 0, [
          deck,
          deck + design.house,
          0.8,
        ]),
        rod([0, mast, deck], [0, mast, height], 0.1, "#94a3b8", { end: 0.06 }),
        rod([0, mast, boom], [0, f.y(0.86), boom + 0.1], 0.07, "#94a3b8"),
        sail(
          [
            [mast - 0.12, boom + 0.15],
            [mast - 0.12, height - 0.4],
            [f.y(0.62), boom + (height - boom) * 0.55],
            [f.y(0.85), boom + 0.2],
          ],
          "#ffffff",
        ),
        sail(
          [
            [f.y(0.03), deck * 1.3],
            [mast + 0.25, height * 0.88],
            [mast + 0.15, deck + 1.2],
          ],
          "#f1f5f9",
        ),
        rod([0, f.y(0.995), deck], [0, mast, height - 0.2], 0.015, DARK, { sides: 4 }),
        rod([0, f.y(0.8), deck], [0, f.y(0.8), deck + 1], 0.05, DARK),
        rod([0, f.y(0.8) - 0.03, deck + 0.95], [0, f.y(0.8) + 0.03, deck + 0.95], 0.4, STEEL, { sides: 16 }),
      ];
    }
    case "cabin boat": {
      const top = deck + design.house;
      return [
        ...base(),
        // A soft edge around the hull
        ...both((side) =>
          rod(
            [side * width * 0.46, f.y(0.2), deck],
            [side * width * 0.46, f.y(0.98), deck],
            width * 0.035,
            DARK,
          ),
        ),
        f.house(0.34, 0.7, 0.62, deck, top, "#e5e7eb", 0.3),
        f.windows(0.34, 0.66, 0.62, deck + design.house * 0.52, deck + design.house * 0.82, 0, [
          deck,
          top,
          0.3,
        ]),
        f.house(0.44, 0.62, 0.3, top, top + 0.15, DARK),
        f.mast(0.56, top, height, 0.05),
        rod(
          [-width * 0.14, f.y(0.56), top + (height - top) * 0.6],
          [width * 0.14, f.y(0.56), top + (height - top) * 0.6],
          0.06,
          WHITE,
        ),
        ...(length < 10
          ? both((side) =>
              cuboid(size(0.6, 0.4, 1.1), "#111827", { x: side * 0.4, y: f.y(1) + 0.3, bottom: deck - 0.3 }),
            )
          : [f.house(0.72, 0.95, 0.6, deck, deck + 0.3, DECK)]),
      ];
    }
    case "trawler": {
      const top = deck + design.house;
      const rear = f.y(0.93);
      return [
        ...base(),
        f.house(0.18, 0.44, 0.72, deck, deck + design.house * 0.55, WHITE, 0.1),
        f.house(0.21, 0.36, 0.6, deck + design.house * 0.55, top, WHITE, 0.12),
        f.windows(0.21, 0.35, 0.6, top - design.house * 0.27, top - design.house * 0.12, 0, [
          deck + design.house * 0.55,
          top,
          0.12,
        ]),
        f.mast(0.4, deck, height, 0.16),
        // Two long arms, a frame at the rear, and a net drum
        ...both((side) =>
          rod([0, f.y(0.4), deck + 2.5], [side * width * 0.42, f.y(0.62), height * 0.8], 0.1, "#eab308"),
        ),
        ...both((side) =>
          rod([side * width * 0.36, rear, deck], [side * width * 0.3, rear, deck + 5], 0.16, "#eab308"),
        ),
        rod([-width * 0.3, rear, deck + 5], [width * 0.3, rear, deck + 5], 0.16, "#eab308"),
        rod([-width * 0.28, f.y(0.8), deck + 1.1], [width * 0.28, f.y(0.8), deck + 1.1], 0.95, "#15803d", {
          sides: 12,
        }),
        f.house(0.5, 0.64, 0.4, deck, deck + 0.8, DARK),
      ];
    }
    case "tug": {
      const top = deck + design.house;
      return [
        ...base(),
        ...both((side) =>
          rod(
            [side * width * 0.47, f.y(0.25), deck * 0.85],
            [side * width * 0.47, f.y(0.9), deck * 0.85],
            0.35,
            "#111827",
          ),
        ),
        rod([-width * 0.16, f.y(0.035), deck * 1.1], [width * 0.16, f.y(0.035), deck * 1.1], 0.6, "#111827"),
        f.house(0.2, 0.62, 0.6, deck, deck + design.house * 0.42, WHITE, 0.1),
        f.house(0.24, 0.5, 0.48, deck + design.house * 0.42, deck + design.house * 0.66, WHITE, 0.1),
        f.house(0.27, 0.42, 0.42, deck + design.house * 0.66, top, WHITE, -0.12),
        f.windows(0.27, 0.42, 0.42, top - design.house * 0.24, top - design.house * 0.07, 0, [
          deck + design.house * 0.66,
          top,
          -0.12,
        ]),
        ...both((side) => f.funnel(0.55, 1.3, 1.1, deck + design.house * 0.4, top - 0.5, color, side * 0.2)),
        f.mast(0.38, top, height, 0.14),
        f.house(0.72, 0.8, 0.25, deck, deck + 1.3, DARK),
      ];
    }
    case "fast ferry": {
      const top = deck + design.house;
      const middle = deck + design.house * 0.5;
      return [
        ...base(),
        f.house(0.2, 0.9, 0.9, deck, middle, WHITE, 0.6),
        f.windows(0.2, 0.86, 0.9, deck + 0.8, middle - 0.45, 0, [deck, middle, 0.6]),
        f.house(0.32, 0.88, 0.84, middle, middle + 0.25, "#0ea5e9"),
        f.house(0.28, 0.44, 0.62, middle, top, WHITE, 0.45),
        f.windows(0.28, 0.43, 0.62, middle + 1, top - 0.45, 0, [middle, top, 0.45]),
        // Seats and a rail on the open upper deck
        ...[0.48, 0.55, 0.62, 0.69, 0.76].map((s) =>
          f.house(s, s + 0.02, 0.66, middle + 0.25, middle + 1.1, "#0369a1"),
        ),
        ...both((side) =>
          rod(
            [side * width * 0.41, f.y(0.43), middle + 1.25],
            [side * width * 0.41, f.y(0.87), middle + 1.25],
            0.04,
            LINE,
          ),
        ),
        f.mast(0.38, top, height, 0.09),
      ];
    }
    case "double-ended ferry": {
      const h = design.house;
      const ends: [number, number][] = [
        [-0.28, 0.5],
        [0.28, 0.5],
        [0.5, 0.36],
        [0.5, -0.36],
        [0.28, -0.5],
        [-0.28, -0.5],
        [-0.5, -0.36],
        [-0.5, 0.36],
      ];
      const plan = (w: number, l: number) =>
        ends.map(([x, y]) => [x * width * w, y * length * l] as [number, number]);
      const top = deck + h;
      return [
        slab(plan(0.92, 0.97), 0, deck * 0.7, "#1e293b"),
        slab(plan(1, 1), deck * 0.7, deck, color),
        slab(plan(0.96, 0.95), deck, deck + h * 0.42, color),
        slab(plan(0.965, 0.8), deck + h * 0.12, deck + h * 0.3, GLASS),
        slab(plan(0.96, 0.92), deck + h * 0.42, deck + h * 0.76, color),
        slab(plan(0.965, 0.84), deck + h * 0.5, deck + h * 0.66, GLASS),
        slab(plan(0.9, 0.86), deck + h * 0.76, top, color),
        slab(plan(0.905, 0.7), deck + h * 0.82, deck + h * 0.93, GLASS),
        // A control room at each end
        ...[0.13, 0.81].flatMap((s) => [
          f.house(s, s + 0.06, 0.4, top, top + 3.4, color),
          f.windows(s, s + 0.06, 0.4, top + 1.5, top + 2.7),
        ]),
        f.funnel(0.5, 7, 5, top, height - 1.5, color),
        f.funnel(0.505, 6.4, 4.5, height - 2.2, height - 1, "#111827"),
        ...[0.25, 0.75].map((s) => f.mast(s, top, height, 0.2)),
        ...[0.32, 0.42, 0.58, 0.68].flatMap((s) =>
          both((side) => cuboid(size(6, 1.6, 1.6), WHITE, { x: side * width * 0.4, y: f.y(s), bottom: top })),
        ),
      ];
    }
  }
}

/** Only the part above the water. */
function submarine(
  { length, width, height }: Size,
  color: string,
  design: { bodyM: number; sailAt: number; sailLong: number },
): Part[] {
  const { bodyM, sailAt, sailLong } = design;
  const y = (s: number) => length * (0.5 - s);
  // The hull is round, and the water hides its lower part.
  const cut = (s: number, high: number, wide: number): Point[] =>
    Array.from({ length: 11 }, (_, i) => {
      const angle = (i / 10) * Math.PI;
      return [(Math.cos(angle) * width * wide) / 2, y(s), Math.sin(angle) * bodyM * high];
    });
  const stations: Station[] = [0, 0.3, 0.7, 1].map((t, i) => ({
    y: y(sailAt + sailLong * t),
    width: width * (i % 3 ? 0.2 : 0.05),
    height: 1,
    z: 0,
  }));
  const ring = (z: number) => [
    ...stations.map((s): Point => [s.width / 2, s.y, z]),
    ...stations.toReversed().map((s): Point => [-s.width / 2, s.y, z]),
  ];
  const top = height * 0.82;
  return [
    loft(
      [
        cut(0, 0.15, 0.1),
        cut(0.015, 0.55, 0.5),
        cut(0.05, 0.88, 0.85),
        cut(0.1, 1, 1),
        cut(0.7, 1, 1),
        cut(0.85, 0.6, 0.66),
        cut(0.94, 0.12, 0.25),
      ],
      color,
    ),
    loft([ring(bodyM * 0.8), ring(top)], "#111827"),
    slab(
      [
        [-width * 0.45, y(sailAt + sailLong * 0.45)],
        [width * 0.45, y(sailAt + sailLong * 0.45)],
        [width * 0.45, y(sailAt + sailLong * 0.75)],
        [-width * 0.45, y(sailAt + sailLong * 0.75)],
      ],
      top - height * 0.2,
      top - height * 0.2 + 0.4,
      "#111827",
    ),
    rod([0, y(sailAt + sailLong * 0.35), top], [0, y(sailAt + sailLong * 0.35), height], 0.15, DECK),
    rod([0, y(sailAt + sailLong * 0.5), top], [0, y(sailAt + sailLong * 0.5), height * 0.94], 0.2, DECK),
    // The rudder comes out of the water.
    profile(
      [
        [y(0.95), 0],
        [y(0.965), height * 0.4],
        [y(0.995), height * 0.4],
        [y(1), 0],
      ],
      0.6,
      color,
    ),
  ];
}
