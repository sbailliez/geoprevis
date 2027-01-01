import type { PlacedObject } from "./model.ts";

/** start: the object accelerates from rest. stop: it brakes to rest. both: it does the two. */
export type Easing = PlacedObject["easing"];

/** An acceleration, and a braking, takes this part of the clip. */
const RAMP = 1 / 3;
const HIGHEST_SLOPE = 1.5;

const starts = (easing: Easing): boolean => easing === "start" || easing === "both";
const stops = (easing: Easing): boolean => easing === "stop" || easing === "both";

/** The highest speed divided by the average speed. During a ramp, the object goes half as far as at full speed. */
export const highestFactor = (easing: Easing): number =>
  1 / (1 - (RAMP / 2) * (Number(starts(easing)) + Number(stops(easing))));

/** The lowest speed divided by the average speed. */
export const lowestFactor = (easing: Easing): number => (easing ? 0 : 1);

/** The highest acceleration, in m/s². It is in the middle of a ramp. */
export const highestAcceleration = (easing: Easing, averageMps: number, clipSeconds: number): number =>
  easing ? (HIGHEST_SLOPE * highestFactor(easing) * averageMps) / (RAMP * clipSeconds) : 0;

/** The speed in a ramp goes from 0 to 1 as 3x² - 2x³, so the acceleration starts and ends at 0. */
const rampSpeed = (x: number): number => x ** 2 * (3 - 2 * x);
const rampDistance = (x: number): number => x ** 3 - x ** 4 / 2;

/** The part of the path that is complete at a part of the clip. */
export function easedProgress(t: number, easing: Easing): number {
  if (!easing) return t;
  const top = highestFactor(easing);
  if (stops(easing) && t > 1 - RAMP) return 1 - top * RAMP * rampDistance((1 - t) / RAMP);
  if (!starts(easing)) return top * t;
  return top * (t < RAMP ? RAMP * rampDistance(t / RAMP) : t - RAMP / 2);
}

/** The speed at a part of the clip, divided by the average speed. */
export function speedFactor(t: number, easing: Easing): number {
  const top = highestFactor(easing);
  if (stops(easing) && t > 1 - RAMP) return top * rampSpeed((1 - t) / RAMP);
  return starts(easing) && t < RAMP ? top * rampSpeed(t / RAMP) : top;
}

/** The part of the clip at which a part of the path is complete. */
export function timeOfProgress(progress: number, easing: Easing): number {
  if (!easing || progress <= 0 || progress >= 1) return Math.min(1, Math.max(0, progress));
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (easedProgress(middle, easing) < progress) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}
