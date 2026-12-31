import { describe, expect, it } from "vitest";
import { lerpDegrees, normalizeDegrees, shortestTurn } from "../../src/core/angles.ts";
import { aboveSeaLevelM, distanceM, moveBy, seaLevelM, toEarthCentered } from "../../src/core/geo.ts";
import { metersToFeet } from "../../src/core/units.ts";

describe("angles", () => {
  it("turns through north", () => {
    expect(shortestTurn(350, 10)).toBe(20);
    expect(shortestTurn(10, 350)).toBe(-20);
    expect(lerpDegrees(350, 10, 0.5)).toBe(0);
    expect(normalizeDegrees(-1e-20)).toBe(0);
  });
});

describe("geo", () => {
  const home = { lat: 40.7, lon: -74, heightM: 10 };
  it("puts the equator at the semi-major axis", () => {
    expect(toEarthCentered({ lat: 0, lon: 0, heightM: 0 })).toEqual([6378137, 0, 0]);
    expect(toEarthCentered({ lat: 90, lon: 0, heightM: 0 })[2]).toBeCloseTo(6356752.314, 2);
  });
  it("moves by the distance that you ask for", () => {
    for (const lat of [0, 40.7, 68]) {
      const from = { lat, lon: 12, heightM: 100 };
      expect(distanceM(from, moveBy(from, 300, 400))).toBeCloseTo(500, 1);
    }
  });
  it("knows the sea level of each city", () => {
    expect(metersToFeet(seaLevelM(home))).toBeCloseTo(-107.5, 0);
    expect(seaLevelM({ lat: 48.8566, lon: 2.3522 })).toBeGreaterThan(40);
    expect(aboveSeaLevelM(home)).toBeCloseTo(10 - seaLevelM(home), 6);
  });
});
