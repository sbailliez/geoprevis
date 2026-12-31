import { describe, expect, it } from "vitest";
import { BUILT_IN_OBJECTS, describeType, searchDefinitions } from "../../src/core/catalog.ts";
import type { ObjectDefinition, Part } from "../../src/core/model.ts";
import { faceNormal } from "../../src/core/solids.ts";

const find = (query: string) => searchDefinitions(BUILT_IN_OBJECTS, query).map((d) => d.id);

/** Lowest and highest value of a part on each axis: x, y, z. */
function extent(part: Part): [number, number][] {
  if (part.kind === "line")
    return [0, 1, 2].map((i) => [
      Math.min(part.from[i] ?? 0, part.to[i] ?? 0),
      Math.max(part.from[i] ?? 0, part.to[i] ?? 0),
    ]);
  if (part.kind === "solid")
    return [0, 1, 2].map((i) => {
      const values = part.points.map((p) => p[i] ?? 0);
      return [Math.min(...values), Math.max(...values)];
    });
  const half =
    part.kind === "box"
      ? [part.size.width / 2, part.size.length / 2, part.size.height / 2]
      : [part.radius, part.radius, part.height / 2];
  return half.map((h, i) => [(part.center[i] ?? 0) - h, (part.center[i] ?? 0) + h]);
}

/** Width, length, and the top above the ground. The body of an airplane does not touch the ground. */
function drawnSize({ shape }: ObjectDefinition): number[] {
  const parts = shape.parts.map(extent);
  const top = (i: number) => Math.max(...parts.map((p) => p[i]?.[1] ?? 0));
  const bottom = (i: number) => Math.min(...parts.map((p) => p[i]?.[0] ?? 0));
  return [top(0) - bottom(0), top(1) - bottom(1), top(2)];
}

describe("catalog", () => {
  it("has one definition for each id", () => {
    expect(new Set(BUILT_IN_OBJECTS.map((d) => d.id)).size).toBe(BUILT_IN_OBJECTS.length);
  });
  it.each(BUILT_IN_OBJECTS.map((d) => [d.id, d] as const))("draws %s at its true size", (_, definition) => {
    const { length, width, height } = definition.sizeM;
    const [x = 0, y = 0, z = 0] = drawnSize(definition);
    for (const [drawn, real] of [
      [x, width],
      [y, length],
      [z, height],
    ] as const) {
      expect(drawn / real).toBeGreaterThan(0.85);
      expect(drawn / real).toBeLessThan(1.02);
    }
    expect(Math.min(...definition.shape.parts.map((p) => extent(p)[2]?.[0] ?? 0))).toBeGreaterThanOrEqual(
      -0.001,
    );
  });
  it("draws closed solids with convex faces that look to the outside", () => {
    for (const { id, shape } of BUILT_IN_OBJECTS)
      shape.parts.forEach((part, number) => {
        if (part.kind !== "solid") return;
        const { points, faces } = part;
        const edges = new Set(faces.flatMap((f) => f.map((a, i) => `${a} ${f[(i + 1) % f.length]}`)));
        const open = [...edges].filter((edge) => !edges.has(edge.split(" ").reverse().join(" ")));
        const hollow = faces.filter((face) => {
          const n = faceNormal(points, face);
          return face.slice(2).some((_, i) => {
            const t = faceNormal(points, [face[0] ?? 0, face[i + 1] ?? 0, face[i + 2] ?? 0]);
            return n[0] * t[0] + n[1] * t[1] + n[2] * t[2] < -0.2;
          });
        });
        expect({ id, number, open, hollow }).toEqual({ id, number, open: [], hollow: [] });
      });
  });
  it("finds types by name, category and tag", () => {
    expect(find("F-16")).toEqual(["f-16"]);
    expect(find("aircraft carrier")).toHaveLength(4);
    expect(find("tanker oil")).toEqual(["tanker-ulcc", "tanker"]);
    expect(find("no such thing")).toEqual([]);
  });
  it("gives a believable terminal speed to each animal that can fall", () => {
    const speed = (id: string) => BUILT_IN_OBJECTS.find((d) => d.id === id)?.terminalMps ?? 0;
    expect(speed("rat")).toBeLessThan(speed("cat"));
    expect(speed("cat")).toBeLessThan(speed("dog"));
    expect(speed("dog")).toBeLessThan(speed("horse"));
    expect(speed("elephant")).toBeLessThan(120);
    expect(speed("hawk")).toBe(0);
  });
  it("tells the source and the estimates", () => {
    const [frigate] = searchDefinitions(BUILT_IN_OBJECTS, "perry");
    expect(frigate && describeType(frigate)).toMatch(
      /135\.6 m × 13\.7 m[\s\S]*Estimates: height[\s\S]*Source: https/,
    );
  });
});
