/** One point of a change of timing: a time in the generated clip, and the time where it belongs. */
export interface TimePoint {
  clip: number;
  planned: number;
}

const STEPS = 48;

/** Changes positions to a progress from 0 at the start to 1 at the end. */
function progressOf(positions: number[]): number[] {
  const first = positions[0] ?? 0;
  const length = (positions.at(-1) ?? 0) - first;
  if (positions.length < 2 || Math.abs(length) < 1)
    throw new Error("The object must move by 1 % of the frame or more");
  const progress = positions.map((p) => (p - first) / length);
  if (progress.some((p, i) => i > 0 && p <= (progress[i - 1] ?? 0)))
    throw new Error("Each position must be farther than the position before it");
  return progress;
}

/** Finds the time from 0 to 1 at which equally spaced values get to a value. */
function timeAt(values: number[], value: number): number {
  const found = values.findIndex((v) => v >= value);
  const next = found < 0 ? values.length - 1 : Math.max(1, found);
  const before = values[next - 1] ?? 0;
  const part = (value - before) / ((values[next] ?? 1) - before);
  return Math.min(1, Math.max(0, (next - 1 + part) / (values.length - 1)));
}

/**
 * Compares the positions of an object in a generated clip with the planned positions.
 * The 2 lists have positions at equal intervals, from the start to the end of the clip.
 */
export function retime(measured: number[], planned: number[], seconds: number): TimePoint[] {
  const clip = progressOf(measured);
  const plan = progressOf(planned);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const progress = i / STEPS;
    return { clip: timeAt(clip, progress) * seconds, planned: timeAt(plan, progress) * seconds };
  });
}
