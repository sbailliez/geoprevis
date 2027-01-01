import { describe, expect, it } from "vitest";
import { distanceM } from "../../src/core/geo.ts";
import {
  directionOr,
  fromCamera,
  parseDirection,
  parseHeight,
  parseRelativePoint,
  parseSpeed,
} from "../../src/core/relative.ts";

const camera = { lat: 40.7, lon: -74, heightM: 50, heading: 90, pitch: -30, lensMm: 35 };

describe("positions from the camera", () => {
  it("measures forward and right from the compass direction of the camera", () => {
    const point = fromCamera(camera, parseRelativePoint("30,4,0"));
    expect(distanceM(camera, point)).toBeCloseTo(Math.hypot(30, 4), 1);
    // The camera looks to the east, so right is south.
    expect(point.lon).toBeGreaterThan(camera.lon);
    expect(point.lat).toBeLessThan(camera.lat);
    expect(point.heightM).toBe(50);
  });

  it("reads heights, speeds and directions", () => {
    expect(parseHeight("-3.5")).toEqual({ surface: false, meters: -3.5 });
    expect(parseHeight("surface")).toEqual({ surface: true, meters: 0 });
    expect(parseHeight("surface+1.7")).toEqual({ surface: true, meters: 1.7 });
    expect(parseSpeed("40mph")).toBeCloseTo(17.88, 2);
    expect(parseSpeed("120 kn")).toBeCloseTo(61.73, 2);
    expect(parseDirection("right", camera)).toBe(180);
    expect(parseDirection("toward", camera)).toBe(270);
    expect(parseDirection("-10", camera)).toBe(350);
  });

  it("refuses a value that is not complete", () => {
    expect(() => parseRelativePoint("30,4")).toThrow("forward,right,up");
    expect(() => parseRelativePoint("30,,0")).toThrow("not a number");
    expect(() => parseHeight("surface+")).toThrow("not a number");
    expect(() => parseSpeed("40")).toThrow("40mph");
    expect(() => parseDirection("up", camera)).toThrow("not a number");
  });

  it("keeps the direction of an object that moves only up or down", () => {
    expect(directionOr(camera, { ...camera, heightM: 0 }, 123)).toBe(123);
    expect(directionOr(camera, { ...camera, lon: -73.999 }, 123)).toBeCloseTo(90, 1);
  });
});
