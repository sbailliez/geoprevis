import { describe, expect, it } from "vitest";
import { easedProgress } from "../../src/core/easing.ts";
import { retime } from "../../src/core/retime.ts";

const at = (points: ReturnType<typeof retime>, planned: number): number =>
  points.reduce((a, b) => (Math.abs(b.planned - planned) < Math.abs(a.planned - planned) ? b : a)).clip;

describe("retime", () => {
  it("changes nothing when the clip agrees with the plan", () => {
    for (const { clip, planned } of retime([10, 20, 30], [10, 20, 30], 4)) expect(clip).toBeCloseTo(planned);
  });

  it("takes later frames when the clip starts slowly", () => {
    const points = retime([0, 25, 100], [0, 50, 100], 4);
    expect(at(points, 1)).toBeCloseTo(2);
    expect(at(points, 2)).toBeCloseTo(2 + 2 / 3);
    expect(points[0]).toEqual({ clip: 0, planned: 0 });
    expect(points.at(-1)).toEqual({ clip: 4, planned: 4 });
  });

  it("works for a movement to the left and for a different scale", () => {
    expect(at(retime([80, 70, 40], [90, 50, 10], 4), 2)).toBeCloseTo(2 + 2 / 3);
  });

  it("refuses a path that goes back or does not move", () => {
    expect(() => retime([0, 30, 20, 100], [0, 100], 4)).toThrow("farther");
    expect(() => retime([0, 100], [0, 60, 40, 100], 4)).toThrow("plan");
    expect(() => retime([50, 50.2], [0, 100], 4)).toThrow("1 %");
  });

  it("follows a plan that starts and stops slowly", () => {
    const plan = Array.from({ length: 97 }, (_, i) => easedProgress(i / 96, "both"));
    for (const { clip, planned } of retime(plan, plan, 4)) expect(clip).toBeCloseTo(planned, 6);
    // The clip has a constant speed, so its frame at 10 % of the path is at 10 % of the time.
    for (const { clip, planned } of retime([0, 100], plan, 4))
      expect(easedProgress(planned / 4, "both")).toBeCloseTo(clip / 4, 2);
  });

  it("accepts a clip that waits at the start or at the end", () => {
    const points = retime([10, 10, 60, 110, 110], [0, 50, 100], 4);
    for (const { clip, planned } of points) expect(Number.isFinite(clip + planned)).toBe(true);
    expect(at(points, 2)).toBeCloseTo(2);
    expect(points.at(-1)?.planned).toBe(4);
  });
});
