import { lerp, lerpDegrees, normalizeDegrees, toRadians } from "./angles.ts";
import {
  type Easing,
  easedProgress,
  highestAcceleration,
  highestFactor,
  lowestFactor,
  speedFactor,
  timeOfProgress,
} from "./easing.ts";
import { distanceM } from "./geo.ts";
import type { ObjectDefinition, PlacedObject, Placement } from "./model.ts";
import { type Curve, curveOf, pathLengthM, pathPoints } from "./path.ts";
import { metersPerSecondToMph, metersToFeet } from "./units.ts";

/** Standard gravity, in m/s². */
export const GRAVITY = 9.80665;
const STILL_M = 0.05;
/** A calculated speed can differ from a limit by a small rounding error. */
const ROUNDING = 1.001;

type Path = Pick<PlacedObject, "start" | "end" | "motion" | "via" | "easing">;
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
  const progress = easedProgress(t, path.easing);
  const curve = curveOf(path);
  return curve ? onCurve(curve, a, b, progress) : between(a, b, progress);
}

/** The front keeps its angle to the path. This angle goes from its value at A to its value at B. */
function onCurve(curve: Curve, a: Placement, b: Placement, progress: number): Placement {
  const { lat, lon, heightM, direction } = curve.at(progress * curve.lengthM);
  const [first, last] = [curve.samples[0]?.direction ?? 0, curve.samples.at(-1)?.direction ?? 0];
  const angle = lerpDegrees(a.yaw - first, b.yaw - last, progress);
  return { lat, lon, heightM, yaw: normalizeDegrees(direction + angle) };
}

/** The part of the clip at which the object goes through a point. The first point between A and B is 0. */
export function pointTime(path: Path, index: number): number {
  const curve = curveOf(path);
  return curve ? timeOfProgress((curve.pointsAlongM[index + 1] ?? 0) / curve.lengthM, path.easing) : 0;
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

/** Compares a speed with the known speeds of the object. With easing, the lowest speed is different. */
export function describeSpeed(speed: number, limits: MotionLimits, lowest = speed): MotionNote | null {
  const { speeds, name, slowestMps } = limits;
  const fastest = speeds.at(-1);
  if (!fastest) return null;
  if (slowestMps !== undefined && lowest * ROUNDING < slowestMps) {
    const when = speed * ROUNDING < slowestMps ? "" : " at its lowest speed";
    return note(`too slow to fly${when}, minimum ${mph(slowestMps)}`, true);
  }
  if (speed > fastest.maxMps * ROUNDING)
    return note(`too fast for ${name}, maximum ${mph(fastest.maxMps)}`, true);
  const match = speeds.find((s) => speed <= s.maxMps * ROUNDING);
  if (!match) return null;
  return note(speed * ROUNDING < match.minMps ? `slower than ${match.name}` : match.name);
}

interface SteadyFacts {
  lengthM: number;
  averageMps: number;
  highestMps: number;
  lowestMps: number;
  climbMps: number;
  sinkMps: number;
  /** The curve of the path, seen from above. It is absent for a straight path. */
  turn?: { radiusM: number; sideMps2: number };
}

const factsOfCurve = new WeakMap<Curve, { key: string; facts: SteadyFacts }>();

/** The length of the path and the speeds on it, for an object that moves with the motion "steady". */
export function steadyFacts(path: Path, clipSeconds: number): SteadyFacts {
  const { start, end, easing } = path;
  const lengthM = pathLengthM(path);
  const averageMps = lengthM / clipSeconds;
  const highestMps = averageMps * highestFactor(easing);
  const lowestMps = averageMps * lowestFactor(easing);
  const facts = { lengthM, averageMps, highestMps, lowestMps };
  const curve = curveOf(path);
  if (!curve) {
    const climb = (((end?.heightM ?? start.heightM) - start.heightM) / clipSeconds) * highestFactor(easing);
    return { ...facts, climbMps: climb, sinkMps: -climb };
  }
  const key = `${clipSeconds} ${easing}`;
  const known = factsOfCurve.get(curve);
  if (known?.key === key) return known.facts;
  const found = { ...facts, ...extremes(curve, averageMps, easing) };
  factsOfCurve.set(curve, { key, facts: found });
  return found;
}

function extremes(curve: Curve, averageMps: number, easing: Easing) {
  let [climbMps, sinkMps, radiusM, sideMps2] = [0, 0, Infinity, 0];
  curve.samples.forEach((to, i) => {
    const from = curve.samples[i - 1];
    const stepM = from ? to.alongM - from.alongM : 0;
    if (!from || stepM <= 0) return;
    const progress = (from.alongM + to.alongM) / 2 / curve.lengthM;
    const speed = averageMps * speedFactor(timeOfProgress(progress, easing), easing);
    const rise = Math.max(-1, Math.min(1, (to.heightM - from.heightM) / stepM));
    climbMps = Math.max(climbMps, speed * rise);
    sinkMps = Math.max(sinkMps, -speed * rise);
    const level = Math.sqrt(1 - rise ** 2);
    const turn = toRadians(Math.abs(to.direction - from.direction));
    if (turn === 0) return;
    radiusM = Math.min(radiusM, (level * stepM) / turn);
    sideMps2 = Math.max(sideMps2, (speed ** 2 * level * turn) / stepM);
  });
  return { climbMps, sinkMps, turn: { radiusM, sideMps2 } };
}

/** The highest drop in which each leg of the path goes more down than to the side. */
function steepDrop(path: Path): number {
  let [drop, highest] = [0, 0];
  const points = pathPoints(path);
  points.forEach((to, i) => {
    const from = points[i - 1];
    if (!from) return;
    const down = from.heightM - to.heightM;
    drop = down > distanceM(from, { ...to, heightM: from.heightM }) ? drop + down : 0;
    highest = Math.max(highest, drop);
  });
  return highest;
}

const EASING_TEXT = {
  start: "accelerates",
  stop: "brakes",
  both: "accelerates and brakes",
} as const;
const ON_THE_SPOT_M = 0.5;
/** A larger radius is almost a straight line. */
const STRAIGHT_RADIUS_M = 10_000;

/** The facts that have no limit with a source: the acceleration and the turn. */
function describeForces(facts: SteadyFacts, easing: Easing, clipSeconds: number): MotionNote[] {
  const notes: MotionNote[] = [];
  const g = (mps2: number): string => `${(mps2 / GRAVITY).toFixed(2)} g`;
  if (easing) {
    const acceleration = highestAcceleration(easing, facts.averageMps, clipSeconds);
    notes.push(note(`${EASING_TEXT[easing]} with ${g(acceleration)} at most`));
  }
  const { radiusM, sideMps2 } = facts.turn ?? { radiusM: Infinity, sideMps2: 0 };
  if (radiusM < ON_THE_SPOT_M) notes.push(note("turns almost on the spot"));
  else if (radiusM < STRAIGHT_RADIUS_M)
    notes.push(
      note(`tightest turn has a radius of ${radiusM.toFixed(0)} m, ${g(sideMps2)} to the side at most`),
    );
  return notes;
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

  const facts = steadyFacts(path, clipSeconds);
  const { lengthM, averageMps, highestMps, lowestMps, climbMps, sinkMps } = facts;
  const { easing } = path;
  if (lengthM < STILL_M) return [];
  const speeds = easing ? `up to ${mph(highestMps)}, average ${mph(averageMps)}` : mph(averageMps);
  const notes = [note(`${lengthM.toFixed(0)} m at ${speeds}`)];
  const comparison = describeSpeed(highestMps, limits, lowestMps);
  if (comparison) notes.push(comparison);
  if (limits.climbMps !== undefined && climbMps > limits.climbMps) {
    notes.push(note(`climbs at ${mph(climbMps)}, maximum ${mph(limits.climbMps)}`, true));
  }
  if (limits.sinkMps !== undefined && sinkMps > limits.sinkMps) {
    notes.push(note(`sinks at ${mph(sinkMps)}, maximum ${mph(limits.sinkMps)}`, true));
  }
  // A body in the air cannot go down slowly and steeply. Only its terminal speed is a constant speed.
  const steepM = steepDrop(path);
  if (limits.terminalMps !== undefined && steepM > 2 && sinkMps < limits.terminalMps * 0.8) {
    const how = easing ? "goes down more slowly than a fall" : "goes down at a constant speed";
    const seconds = fallSeconds(steepM, limits.terminalMps).toFixed(1);
    notes.push(note(`${how}, a fall takes ${seconds} s`, true));
  }
  notes.push(...describeForces(facts, easing, clipSeconds));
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
