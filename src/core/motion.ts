import { lerp, lerpDegrees } from "./angles.ts";
import { distanceM } from "./geo.ts";
import type { ObjectDefinition, PlacedObject, Placement } from "./model.ts";
import { metersPerSecondToMph, metersToFeet } from "./units.ts";

/** Standard gravity, in m/s². */
export const GRAVITY = 9.80665;
const STILL_M = 0.05;
/** A calculated speed can differ from a limit by a small rounding error. */
const ROUNDING = 1.001;

type Path = Pick<PlacedObject, "start" | "end" | "motion">;
type MotionLimits = Pick<
  ObjectDefinition,
  "name" | "speeds" | "slowestMps" | "climbMps" | "sinkMps" | "terminalMps"
>;

/** Distance of a fall from rest. The air resistance grows with the square of the speed. */
export function fallDistance(seconds: number, terminalMps = Infinity): number {
  if (!Number.isFinite(terminalMps)) return (GRAVITY * seconds ** 2) / 2;
  const x = (GRAVITY * seconds) / terminalMps;
  // This form of ln(cosh(x)) does not overflow for a long fall.
  return (terminalMps ** 2 / GRAVITY) * (x + Math.log1p(Math.exp(-2 * x)) - Math.LN2);
}

export function fallSpeed(seconds: number, terminalMps = Infinity): number {
  if (!Number.isFinite(terminalMps)) return GRAVITY * seconds;
  return terminalMps * Math.tanh((GRAVITY * seconds) / terminalMps);
}

export function fallSeconds(dropM: number, terminalMps = Infinity): number {
  if (dropM <= 0) return 0;
  if (!Number.isFinite(terminalMps)) return Math.sqrt((2 * dropM) / GRAVITY);
  const y = (dropM * GRAVITY) / terminalMps ** 2;
  // acosh(exp(y)), in a form that does not overflow.
  return (terminalMps / GRAVITY) * (y + Math.log1p(Math.sqrt(-Math.expm1(-2 * y))));
}

/** Vertical launch speed of a jump or a throw that goes from A to B in the given time. */
export const launchSpeed = (riseM: number, seconds: number): number =>
  riseM / seconds + (GRAVITY * seconds) / 2;

/** Position of an object at a fraction of the clip. Gravity controls the height of a fall and of an arc. */
export function placementAt(path: Path, t: number, clipSeconds: number, terminalMps?: number): Placement {
  const { start: a, end: b, motion } = path;
  if (!b || t <= 0) return a;
  const seconds = t * clipSeconds;
  if (motion === "fall" && a.heightM > b.heightM) {
    const impact = fallSeconds(a.heightM - b.heightM, terminalMps);
    if (seconds >= impact) return b;
    return { ...between(a, b, seconds / impact), heightM: a.heightM - fallDistance(seconds, terminalMps) };
  }
  if (t >= 1) return b;
  if (motion === "arc") {
    const speed = launchSpeed(b.heightM - a.heightM, clipSeconds);
    return { ...between(a, b, t), heightM: a.heightM + speed * seconds - (GRAVITY * seconds ** 2) / 2 };
  }
  return between(a, b, t);
}

const between = (a: Placement, b: Placement, t: number): Placement => ({
  lat: lerp(a.lat, b.lat, t),
  lon: lerp(a.lon, b.lon, t),
  heightM: lerp(a.heightM, b.heightM, t),
  yaw: lerpDegrees(a.yaw, b.yaw, t),
});

export interface MotionNote {
  text: string;
  warning: boolean;
}

const mph = (speed: number): string => `${metersPerSecondToMph(speed).toFixed(1)} mph`;
const note = (text: string, warning = false): MotionNote => ({ text, warning });

/** Compares a speed with the known speeds of the object. */
export function describeSpeed(speed: number, limits: MotionLimits): MotionNote | null {
  const { speeds, name, slowestMps } = limits;
  const fastest = speeds.at(-1);
  if (!fastest) return null;
  if (slowestMps !== undefined && speed * ROUNDING < slowestMps) {
    return note(`too slow to fly, minimum ${mph(slowestMps)}`, true);
  }
  if (speed > fastest.maxMps * ROUNDING)
    return note(`too fast for ${name}, maximum ${mph(fastest.maxMps)}`, true);
  const match = speeds.find((s) => speed <= s.maxMps * ROUNDING);
  if (!match) return null;
  return note(speed * ROUNDING < match.minMps ? `slower than ${match.name}` : match.name);
}

/** The facts about the movement of an object: speed, comparison with the usual speeds, and gravity. */
export function describeMotion(path: Path, limits: MotionLimits, clipSeconds: number): MotionNote[] {
  const { start, end, motion } = path;
  if (!end) return [];
  const drop = start.heightM - end.heightM;
  const level = distanceM(start, { ...end, heightM: start.heightM });

  if (motion === "fall") {
    if (drop <= 0) return [note("B must be below A for a fall", true)];
    const seconds = fallSeconds(drop, limits.terminalMps);
    const height = `${metersToFeet(drop).toFixed(0)} ft`;
    const impact = `falls ${height} in ${seconds.toFixed(1)} s, impact at ${mph(fallSpeed(seconds, limits.terminalMps))}`;
    return seconds > clipSeconds
      ? [note(impact), note("the clip ends before the impact", true)]
      : [note(impact)];
  }
  if (motion === "arc") {
    const up = launchSpeed(-drop, clipSeconds);
    const top = up > 0 ? up ** 2 / (2 * GRAVITY) : 0;
    const launch = Math.hypot(up, level / clipSeconds);
    return [note(`launch at ${mph(launch)}, top ${metersToFeet(top).toFixed(0)} ft above A`)];
  }

  if (distanceM(start, end) < STILL_M) return [];
  const speed = distanceM(start, end) / clipSeconds;
  const notes = [note(`${distanceM(start, end).toFixed(0)} m at ${mph(speed)}`)];
  const comparison = describeSpeed(speed, limits);
  if (comparison) notes.push(comparison);
  const vertical = -drop / clipSeconds;
  if (limits.climbMps !== undefined && vertical > limits.climbMps) {
    notes.push(note(`climbs at ${mph(vertical)}, maximum ${mph(limits.climbMps)}`, true));
  }
  if (limits.sinkMps !== undefined && -vertical > limits.sinkMps) {
    notes.push(note(`sinks at ${mph(-vertical)}, maximum ${mph(limits.sinkMps)}`, true));
  }
  // A body in the air cannot go down slowly and steeply. Only its terminal speed is a constant speed.
  if (limits.terminalMps !== undefined && drop > 2 && drop > level && -vertical < limits.terminalMps * 0.8) {
    notes.push(
      note(
        `goes down at a constant speed, a fall takes ${fallSeconds(drop, limits.terminalMps).toFixed(1)} s`,
        true,
      ),
    );
  }
  return notes;
}

const ON_SURFACE_M = 0.3;

/** Compares the base of a ground object with the surface of the city at the same position. */
export function describeSupport(heightM: number, surfaceM: number): MotionNote {
  const gap = heightM - surfaceM;
  if (Math.abs(gap) <= ON_SURFACE_M) return note("on the surface");
  const feet = `${Math.abs(metersToFeet(gap)).toFixed(1)} ft`;
  return gap > 0 ? note(`${feet} above the surface`, true) : note(`${feet} below the top surface`);
}
