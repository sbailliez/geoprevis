import { describe, expect, it } from "vitest";
import { easedProgress } from "../../src/core/easing.ts";
import { retime, timeExpression } from "../../src/core/retime.ts";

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

describe("the expression for ffmpeg", () => {
  // ffmpeg refuses an expression with more than 100 levels.
  const depthOf = (text: string): number => {
    let [depth, deepest] = [0, 0];
    for (const letter of text) {
      if (letter === "(") deepest = Math.max(deepest, ++depth);
      if (letter === ")") depth -= 1;
    }
    return deepest;
  };
  const valueAt = (text: string, time: number): number => {
    const code = text.replaceAll("if(", "choose(");
    const run = new Function("T", "lt", "choose", `return ${code}`);
    return run(
      time,
      (a: number, b: number) => a < b,
      (test: boolean, yes: number, no: number) => (test ? yes : no),
    );
  };

  it.each([2, 5, 97, 200])("is not deep and gives the planned times for %i positions", (count) => {
    const measured = Array.from({ length: count }, (_, i) => 100 * (i / (count - 1)) ** 1.5);
    const points = retime(measured, [0, 20, 100], 4);
    const text = timeExpression(points);
    expect(depthOf(text)).toBeLessThan(25);
    for (const [i, to] of points.entries()) {
      const from = points[i - 1] ?? to;
      const middle = (from.clip + to.clip) / 2;
      expect(valueAt(text, middle)).toBeCloseTo((from.planned + to.planned) / 2, 3);
    }
    expect(valueAt(text, 4)).toBeCloseTo(4, 3);
  });
});
