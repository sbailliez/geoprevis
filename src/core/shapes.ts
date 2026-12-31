import type { Part, Size } from "./model.ts";

/** Simple shapes from the size of an object. x = right, y = front, z = up. */
export const size = (length: number, width: number, height: number): Size => ({ length, width, height });

export function box(
  sizeM: Size,
  color: string,
  at: { x?: number; y?: number; bottom?: number } = {},
  opacity = 0.75,
): Part {
  const { x = 0, y = 0, bottom = 0 } = at;
  return { kind: "box", size: sizeM, center: [x, y, bottom + sizeM.height / 2], color, opacity };
}

const GLASS = "#e2e8f0";
const DARK = "#475569";

/** One box with a light front, so that you can see its direction. */
export function block({ length, width, height }: Size, color: string): Part[] {
  const nose = size(length * 0.12, width * 0.9, height * 0.4);
  return [
    box(size(length * 0.99, width, height), color, { y: -length * 0.005 }),
    box(nose, "#ffffff", { y: length / 2 - nose.length / 2, bottom: height * 0.1 }),
  ];
}

export function truck({ length, width, height }: Size, color: string, cabLength: number): Part[] {
  const body = length - cabLength - 0.6;
  return [
    box(size(cabLength, width * 0.96, height * 0.75), GLASS, { y: (length - cabLength) / 2 }),
    box(size(body, width, height * 0.75), color, { y: (body - length) / 2, bottom: height * 0.25 }),
  ];
}

export function airplane(
  { length, width, height }: Size,
  color: string,
  bodyWidth: number,
  wingAt = 0,
): Part[] {
  const bottom = Math.min(height * 0.2, bodyWidth * 0.5);
  const chord = Math.min(length * 0.16, width * 0.2);
  const fin = height - bottom - bodyWidth * 0.8;
  return [
    box(size(length, bodyWidth, bodyWidth), color, { bottom }),
    box(size(chord, width, bodyWidth * 0.12), DARK, { y: wingAt * length, bottom: bottom + bodyWidth * 0.3 }),
    box(size(chord * 0.6, width * 0.36, bodyWidth * 0.1), DARK, {
      y: -length * 0.44,
      bottom: bottom + bodyWidth * 0.6,
    }),
    box(size(length * 0.1, bodyWidth * 0.12, fin), color, {
      y: -length * 0.44,
      bottom: bottom + bodyWidth * 0.8,
    }),
  ];
}

/** A wing with no tail. */
export function flyingWing({ length, width, height }: Size, color: string): Part[] {
  return [
    box(size(length, width * 0.2, height * 0.6), color, { bottom: height * 0.4 }),
    box(size(length * 0.4, width, height * 0.2), color, { y: -length * 0.2, bottom: height * 0.45 }),
  ];
}

/** `rotors` gives the position of each rotor on the y axis. */
export function helicopter(
  sizeM: Size,
  color: string,
  rotor: number,
  bodyWidth: number,
  rotors = [0],
): Part[] {
  const { length, height } = sizeM;
  const disks = rotors.map(
    (y): Part => ({
      kind: "cylinder",
      radius: rotor / 2,
      height: 0.15,
      center: [0, y, height - 0.1],
      color: "#ffff00",
      opacity: 0.28,
    }),
  );
  const bodyLength = rotors.length > 1 ? length * 0.52 : length * 0.8;
  return [
    box(size(bodyLength, bodyWidth, height * 0.6), color, {
      y: rotors.length > 1 ? 0 : -length * 0.08,
      bottom: height * 0.12,
    }),
    ...disks,
  ];
}

export interface ShipLayout {
  /** Height of the main deck above the water. */
  deck: number;
  /** Blocks on the deck: center and length as a part of the ship length, width as a part of the beam, and height in m. */
  blocks: { at: number; length: number; width: number; height: number; color?: string; x?: number }[];
  /** Beam of the hull at the water, as a part of the full width. */
  hullWidth?: number;
}

/** The origin is on the waterline. A thin line shows the full height. */
export function ship({ length, width, height }: Size, color: string, layout: ShipLayout): Part[] {
  const { deck, blocks, hullWidth = 1 } = layout;
  const parts: Part[] = [box(size(length * 0.86, width * hullWidth, deck), color, { y: -length * 0.07 })];
  parts.push(box(size(length * 0.14, width * hullWidth * 0.5, deck), "#ffffff", { y: length * 0.43 }));
  if (hullWidth < 1) parts.push(box(size(length * 0.95, width, deck * 0.15), DARK, { bottom: deck * 0.85 }));
  let top = { at: 0, height: 0, x: 0 };
  for (const b of blocks) {
    const x = (b.x ?? 0) * width;
    parts.push(
      box(size(length * b.length, width * b.width, b.height), b.color ?? GLASS, {
        x,
        y: length * b.at,
        bottom: deck,
      }),
    );
    if (b.height > top.height) top = { at: b.at * length, height: b.height, x };
  }
  if (height > deck + top.height + 0.5) {
    parts.push({
      kind: "line",
      from: [top.x, top.at, deck + top.height],
      to: [top.x, top.at, height],
      color: "#ffffff",
    });
  }
  return parts;
}

/** A 4-leg animal. `back` is the height of the shoulder. A head that is higher than the back gets a neck. */
export function quadruped({ length, width, height }: Size, color: string, back = height): Part[] {
  const leg = size(length * 0.09, width * 0.3, back * 0.5);
  const legs = [0.17, -0.44].flatMap((y) =>
    [-0.35, 0.35].map((x) => box(leg, color, { x: x * width, y: y * length })),
  );
  const headBottom = height > back ? back * 0.75 : back * 0.55;
  return [
    box(size(length * 0.75, width, back * 0.55), color, { y: -length * 0.125, bottom: back * 0.45 }),
    box(size(length * 0.25, width * 0.5, height - headBottom), "#ffffff", {
      y: length * 0.375,
      bottom: headBottom,
    }),
    ...legs,
  ];
}

/** The width is the wingspan. */
export function bird({ length, width, height }: Size, color: string): Part[] {
  return [
    box(size(length, width * 0.12, height), color),
    box(size(length * 0.35, width, height * 0.2), DARK, { y: length * 0.08, bottom: height * 0.6 }),
  ];
}

/** The width is with the fins. */
export function swimmer({ length, width, height }: Size, color: string, bodyWidth: number): Part[] {
  const body = height * 0.75;
  return [
    box(size(length * 0.8, bodyWidth, body), color, { y: length * 0.1 }),
    box(size(length * 0.2, bodyWidth * 0.4, body * 0.5), color, { y: -length * 0.4, bottom: body * 0.25 }),
    box(size(length * 0.12, width, body * 0.12), DARK, { y: length * 0.18, bottom: body * 0.2 }),
    box(size(length * 0.1, bodyWidth * 0.12, height - body), DARK, { bottom: body }),
  ];
}
