export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
export const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

/** Puts an angle in the range 0 (included) to 360 (not included). */
export function normalizeDegrees(degrees: number): number {
  const result = ((degrees % 360) + 360) % 360;
  return result === 360 ? 0 : result;
}

/** The signed turn from `from` to `to`, from -180 to 180. */
export function shortestTurn(from: number, to: number): number {
  const turn = normalizeDegrees(to - from);
  return turn > 180 ? turn - 360 : turn;
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerpDegrees = (a: number, b: number, t: number): number =>
  normalizeDegrees(a + shortestTurn(a, b) * t);

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
