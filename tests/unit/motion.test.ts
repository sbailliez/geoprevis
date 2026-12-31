import { describe, expect, it } from "vitest";
import { BUILT_IN_OBJECTS } from "../../src/core/catalog.ts";
import { moveBy } from "../../src/core/geo.ts";
import { ObjectDefinition, type Placement } from "../../src/core/model.ts";
import {
  describeMotion,
  describeSpeed,
  describeSupport,
  fallDistance,
  fallSeconds,
  fallSpeed,
  placementAt,
} from "../../src/core/motion.ts";

const a: Placement = { lat: 40.7, lon: -74, heightM: 100, yaw: 0 };
const at = (northM: number, heightM: number): Placement => ({ ...moveBy(a, northM, 0), heightM });
const find = (id: string): ObjectDefinition => {
  const found = BUILT_IN_OBJECTS.find((d) => d.id === id);
  if (!found) throw new Error(id);
  return found;
};
const texts = (id: string, end: Placement, seconds: number, motion: "steady" | "fall" | "arc" = "steady") =>
  describeMotion({ start: a, end, motion }, find(id), seconds).map((n) =>
    n.warning ? `! ${n.text}` : n.text,
  );

describe("gravity", () => {
  it("falls 4.9 m in the first second without air", () => {
    expect(fallDistance(1)).toBeCloseTo(4.903, 3);
    expect(fallSeconds(44.13)).toBeCloseTo(3, 3);
  });
  it("comes near to the terminal speed and stays finite", () => {
    expect(fallSpeed(60, 55)).toBeCloseTo(55, 3);
    expect(fallDistance(1000, 55)).toBeCloseTo(55 * 1000 - (55 ** 2 / 9.80665) * Math.LN2, 3);
    expect(fallDistance(1, 55)).toBeLessThan(fallDistance(1));
  });
  it("gives the time of each distance", () => {
    for (const drop of [0.01, 10, 400, 50_000]) {
      expect(fallDistance(fallSeconds(drop, 55), 55) / drop).toBeCloseTo(1, 6);
    }
  });
  it("accelerates a fall and stops it at B", () => {
    const fall = { start: a, end: at(0, 80), motion: "fall" as const };
    expect(placementAt(fall, 0.25, 4).heightM).toBeCloseTo(95.097, 3);
    expect(placementAt(fall, 0.6, 4)).toEqual(fall.end);
  });
  it("does not go to B when the clip is too short", () => {
    const fall = { start: a, end: at(0, 0), motion: "fall" as const };
    expect(placementAt(fall, 1, 4).heightM).toBeCloseTo(100 - fallDistance(4), 6);
    expect(texts("human", at(0, 0), 4, "fall")[1]).toBe("! the clip ends before the impact");
  });
  it("makes an arc that is highest in the middle", () => {
    const arc = { start: a, end: at(6, 100), motion: "arc" as const };
    expect(placementAt(arc, 0.5, 1).heightM).toBeCloseTo(101.226, 3);
    expect(placementAt(arc, 1, 1)).toEqual(arc.end);
  });
});

describe("usual speeds", () => {
  it("names the gait of a person", () => {
    expect(texts("human", at(5.4, 100), 4)[1]).toBe("walk");
    expect(texts("human", at(12, 100), 4)[1]).toBe("jog");
    expect(texts("human", at(60, 100), 4)[1]).toBe("! too fast for Person, 6 ft, maximum 27.8 mph");
  });
  it("knows the limits of aircraft", () => {
    expect(describeSpeed(10, find("cessna-172"))?.warning).toBe(true);
    expect(texts("aw139", at(100, 160), 4)).toContain("! climbs at 33.6 mph, maximum 24.4 mph");
    expect(texts("canopy", at(40, 40), 4).at(-1)).toMatch(/^! sinks at/);
  });
  it("warns about a person that goes down at a constant speed", () => {
    expect(texts("human", at(0, 80), 4).at(-1)).toBe("! goes down at a constant speed, a fall takes 2.0 s");
  });
  it("has correct definitions with ranges from slow to fast", () => {
    for (const definition of BUILT_IN_OBJECTS) {
      expect(ObjectDefinition.parse(definition)).toEqual(definition);
      expect(definition.speeds.length, definition.id).toBeGreaterThan(0);
      definition.speeds.forEach((speed, i) => {
        expect(speed.maxMps).toBeGreaterThan(speed.minMps);
        expect(speed.minMps).toBeGreaterThanOrEqual(definition.speeds[i - 1]?.maxMps ?? 0);
      });
    }
  });
  it("accepts a parachute at its sink speed and reports nothing for an object that does not move", () => {
    expect(texts("canopy", at(0, 80), 4).join()).not.toContain("!");
    expect(texts("human", a, 4)).toEqual([]);
  });
  it("finds an object that floats", () => {
    expect(describeSupport(10.1, 10)).toEqual({ text: "on the surface", warning: false });
    expect(describeSupport(13, 10)).toEqual({ text: "9.8 ft above the surface", warning: true });
  });
});
