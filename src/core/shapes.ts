import type { Part, Size } from "./model.ts";
import { size } from "./solids.ts";

/** Animals from simple boxes. x = right, y = front, z = up. */

export function box(
  sizeM: Size,
  color: string,
  at: { x?: number; y?: number; bottom?: number } = {},
  opacity = 0.75,
): Part {
  const { x = 0, y = 0, bottom = 0 } = at;
  return { kind: "box", size: sizeM, center: [x, y, bottom + sizeM.height / 2], color, opacity };
}

const DARK = "#475569";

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
