import { describe, expect, it } from "vitest";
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

  it("refuses a path that stops or goes back", () => {
    expect(() => retime([0, 30, 20, 100], [0, 100], 4)).toThrow("farther");
    expect(() => retime([50, 50.2], [0, 100], 4)).toThrow("1 %");
  });
});
