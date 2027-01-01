import { describe, expect, it } from "vitest";
import { notMeasured, visibilityLines, visibilityWarnings } from "../../src/core/visibility.ts";

const at = (visiblePercent: number | null, label = "City bus") => [
  { shot: "1A", moment: "B", objects: [{ id: "bus-1", label, visiblePercent }] },
];

describe("permission to measure", () => {
  it("never measures in the Google city, also when its images are permitted", () => {
    expect(notMeasured({ source: "google", inImages: true })).toContain("Google does not permit");
    expect(notMeasured({ source: "google", inImages: false })).toContain("Google does not permit");
  });

  it("measures in a local city that is loaded", () => {
    expect(notMeasured({ source: "local", inImages: true })).toBeUndefined();
    expect(notMeasured({ source: "local", inImages: false })).toContain("not loaded");
  });
});

describe("text about the visible part", () => {
  it("warns when less than 30 % is visible", () => {
    expect(visibilityWarnings(at(29))).toEqual([
      "1A at B: the city or another object hides 71 % of the part of City bus (bus-1) that is in the frame",
    ]);
    expect(visibilityWarnings(at(30))).toEqual([]);
    expect(visibilityWarnings(at(null))).toEqual([]);
  });

  it("gives each value, or the reason why there is none", () => {
    const lines = (visiblePercent: number | null, label?: string) =>
      visibilityLines({ visibility: at(visiblePercent, label), warnings: [] });
    expect(lines(45)).toEqual(["1A at B, visible: City bus (bus-1) 45 %"]);
    expect(lines(null, "bus-1")).toEqual([
      "1A at B, visible: bus-1 is outside the frame or too small to measure",
    ]);
    expect(visibilityLines({ visibility: [], visibilityNote: "No city.", warnings: [] })).toEqual([
      "No city.",
    ]);
  });
});
