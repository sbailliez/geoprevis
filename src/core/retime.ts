/** One point of a change of timing: a time in the generated clip, and the time where it belongs. */
export interface TimePoint {
  clip: number;
  planned: number;
}

const STEPS = 48;

/** Changes positions to a progress from 0 at the start to 1 at the end. */
function progressOf(positions: number[], goesBack: string): number[] {
  const first = positions[0] ?? 0;
  const length = (positions.at(-1) ?? 0) - first;
  if (positions.length < 2 || Math.abs(length) < 1)
    throw new Error("The object must move by 1 % of the frame or more");
  const progress = positions.map((p) => (p - first) / length);
  // A slow start or a slow stop can give the same position 2 times.
  if (progress.some((p, i) => i > 0 && p < (progress[i - 1] ?? 0))) throw new Error(goesBack);
  return progress;
}

/** Finds the time from 0 to 1 at which equally spaced values get to a value. */
function timeAt(values: number[], value: number): number {
  const found = values.findIndex((v) => v >= value);
  const next = found < 0 ? values.length - 1 : Math.max(1, found);
  const before = values[next - 1] ?? 0;
  const part = (value - before) / ((values[next] ?? 1) - before || 1);
  return Math.min(1, Math.max(0, (next - 1 + part) / (values.length - 1)));
}

/**
 * Compares the positions of an object in a generated clip with the planned positions.
 * The 2 lists have positions at equal intervals, from the start to the end of the clip.
 */
export function retime(measured: number[], planned: number[], seconds: number): TimePoint[] {
  const clip = progressOf(measured, "Each position must be equal to the position before it, or farther");
  const plan = progressOf(planned, "The object goes back in the plan. Try the other direction of the frame");
  // The plan can have a slow start, so its points are at equal times and not at equal distances.
  const times = Array.from({ length: STEPS + 1 }, (_, i) => valueAt(plan, i / STEPS));
  const steps = [...new Set([...times, ...clip])].sort((a, b) => a - b);
  return steps.map((progress) => ({
    clip: timeAt(clip, progress) * seconds,
    planned: timeAt(plan, progress) * seconds,
  }));
}

/** The value at a time from 0 to 1, between equally spaced values. */
function valueAt(values: number[], time: number): number {
  const index = time * (values.length - 1);
  const [before = 0, after = before] = values.slice(Math.floor(index));
  return before + (after - before) * (index % 1);
}

/**
 * Writes the change of timing as an expression for the setpts filter of ffmpeg. ffmpeg accepts 100 levels at most,
 * so each `if` divides the list into 2 halves.
 */
export function timeExpression(points: TimePoint[]): string {
  const lines = points.slice(1).map((to, i) => {
    const from = points[i] ?? to;
    const rate = (to.planned - from.planned) / (to.clip - from.clip || 1);
    const text = `${from.planned.toFixed(5)}+(T-${from.clip.toFixed(5)})*${rate.toFixed(5)}`;
    return { until: to.clip.toFixed(5), text };
  });
  const choose = (from: number, to: number): string => {
    if (to - from <= 1) return lines[from]?.text ?? "T";
    const middle = (from + to) >> 1;
    return `if(lt(T,${lines[middle - 1]?.until}),${choose(from, middle)},${choose(middle, to)})`;
  };
  return choose(0, lines.length);
}
