import { describe, expect, it } from "vitest";
import { shortestTurn } from "../../src/core/angles.ts";
import { BUILT_IN_OBJECTS } from "../../src/core/catalog.ts";
import { addPoint, endDirections, faceAlong, reshape, straighten } from "../../src/core/editPath.ts";
import { distanceM, type GeoPoint, moveBy } from "../../src/core/geo.ts";
import { PlacedObject, type Placement } from "../../src/core/model.ts";
import { describeMotion, GRAVITY, placementAt, pointTime, steadyFacts } from "../../src/core/motion.ts";
import { pathLengthM, pathLine } from "../../src/core/path.ts";

const origin = { lat: 40.7, lon: -74, heightM: 10 };
const at = (north: number, east: number, up = 0): GeoPoint => ({
  ...moveBy(origin, north, east),
  heightM: origin.heightM + up,
});
const SECONDS = 4;
type Change = Partial<Omit<PlacedObject, "start" | "end">> & { start?: Placement; end?: Placement };
const object = (via: GeoPoint[], change: Change = {}): PlacedObject => ({
  id: "car",
  label: "Car",
  definitionId: "sedan",
  sizeM: { length: 5, width: 2, height: 1.5 },
  start: { ...at(0, 0), yaw: 0 },
  end: { ...at(0, 100), yaw: 180 },
  motion: "steady",
  ...(via.length && { via }),
  ...change,
});
const places = (path: PlacedObject, steps = 400): Placement[] =>
  Array.from({ length: steps + 1 }, (_, i) => placementAt(path, i / steps, SECONDS));
const stepsOf = (list: Placement[]): number[] =>
  list.slice(1).map((place, i) => distanceM(place, list[i] ?? place));
const notes = (path: PlacedObject, id: string): string[] => {
  const limits = BUILT_IN_OBJECTS.find((d) => d.id === id);
  if (!limits) throw new Error(id);
  return describeMotion(path, limits, SECONDS).map((n) => (n.warning ? `! ${n.text}` : n.text));
};
const BEND = [at(40, 30), at(40, 70, 5), at(-20, 80, 5)];

describe("a path with points", () => {
  it("goes through A, each point and B", () => {
    const path = object(BEND);
    expect(placementAt(path, 0, SECONDS)).toEqual(path.start);
    expect(placementAt(path, 1, SECONDS)).toEqual(path.end);
    BEND.forEach((point, i) => {
      const t = pointTime(path, i);
      expect(distanceM(placementAt(path, t, SECONDS), point)).toBeLessThan(0.001);
    });
  });

  it("has a constant speed along the curve", () => {
    for (const via of [BEND, [at(0, 1), at(80, 50)], [at(1, 99)]]) {
      const path = object(via);
      const expected = pathLengthM(path) / 4000;
      for (const step of stepsOf(places(path, 4000)))
        expect(Math.abs(step / expected - 1)).toBeLessThan(0.015);
    }
  });

  it("stays straight when the points are on the line, and its position does not change", () => {
    const line = object([]);
    const same = object([at(0, 10), at(0, 70)]);
    places(line, 20).forEach((place, i) => {
      expect(distanceM(place, placementAt(same, i / 20, SECONDS))).toBeLessThan(0.001);
    });
  });

  it("does not go above or below the 2 ends of a leg", () => {
    const heights = places(object([at(0, 30), at(0, 40, 20), at(0, 60, 20)])).map((p) => p.heightM);
    expect(Math.min(...heights)).toBeGreaterThan(origin.heightM - 1e-6);
    expect(Math.max(...heights)).toBeLessThan(origin.heightM + 20 + 1e-6);
  });

  it("gives correct positions when 2 points are equal, and for a path back to A", () => {
    const start = { ...at(0, 0), yaw: 30 };
    const paths = [
      object([at(0, 0), at(20, 20), at(20, 20), at(0, 100)]),
      object([at(0, 0)], { start, end: start }),
      object([at(0, 50)], { start, end: start }),
      object([at(0, 0, 20), at(0, 0, 40)], { end: { ...at(0, 0, 60), yaw: 90 } }),
    ];
    for (const path of paths) {
      for (const place of places(path)) for (const value of Object.values(place)) expect(value).not.toBeNaN();
      for (const point of path.via ?? []) {
        const nearest = Math.min(...places(path).map((place) => distanceM(place, point)));
        expect(nearest).toBeLessThan(0.3);
      }
    }
  });

  it("uses the new points after a change of the same list", () => {
    const path = object([at(40, 50)]);
    const before = pathLengthM(path);
    if (path.via) path.via[0] = at(80, 50);
    expect(pathLengthM(path)).toBeGreaterThan(before + 20);
    path.end = { ...at(0, 300), yaw: 0 };
    expect(pathLengthM(path)).toBeGreaterThan(300);
  });

  it("draws the line on which the object moves", () => {
    const path = object(BEND);
    const line = pathLine(path);
    for (const place of places(path, 50)) {
      expect(Math.min(...line.map((point) => distanceM(point, place)))).toBeLessThan(2);
    }
    expect(pathLine(object([]))).toHaveLength(2);
  });
});

describe("direction on a path with points", () => {
  it("has the directions of A and B at the ends and no jump between them", () => {
    const list = places(object(BEND), 2000);
    expect(list[1]?.yaw).toBeCloseTo(0, 0);
    expect(list.at(-2)?.yaw).toBeCloseTo(180, 0);
    for (const [i, { yaw }] of list.entries())
      expect(Math.abs(shortestTurn(list[i - 1]?.yaw ?? yaw, yaw))).toBeLessThan(3);
  });

  it("looks where it goes, or keeps its angle to the path", () => {
    for (const angle of [0, 90, 180]) {
      const path = object(BEND);
      faceAlong(path, (endDirections(path)?.a ?? 0) + angle);
      const list = places(path, 4000);
      list.slice(1, -1).forEach((place, i) => {
        const from = list[i] ?? place;
        const north = place.lat - from.lat;
        const east = (place.lon - from.lon) * Math.cos((place.lat * Math.PI) / 180);
        const travel = (Math.atan2(east, north) * 180) / Math.PI;
        expect(Math.abs(shortestTurn(travel + angle, place.yaw))).toBeLessThan(2);
      });
    }
  });

  it("turns A and B with the path when a point moves, and back when the points go away", () => {
    const path = object([], { start: { ...at(0, 0), yaw: 90 }, end: { ...at(0, 100), yaw: 90 } });
    addPoint(path, 0.5);
    expect(path.start.yaw).toBeCloseTo(90, 6);
    reshape(path, (o) => {
      o.via = [at(50, 50)];
    });
    expect(path.start.yaw).toBeLessThan(45);
    expect(path.start.yaw + (path.end?.yaw ?? 0)).toBeCloseTo(180, 1);
    straighten(path);
    expect(path.start.yaw).toBeCloseTo(90, 6);
    expect(path.end?.yaw).toBeCloseTo(90, 6);
  });
});

describe("takeoff and landing", () => {
  const ground = { ...at(0, 0), yaw: 90 };
  const far = { ...at(0, 100, 30), yaw: 90 };
  const cases: [string, PlacedObject][] = [
    ["a vertical takeoff", object([at(0, 0, 30)], { start: ground, end: far })],
    ["an almost vertical takeoff", object([at(0, 1, 30)], { start: ground, end: far })],
    [
      "a vertical landing",
      object([at(0, 100, 30)], { start: { ...at(0, 0, 30), yaw: 90 }, end: { ...at(0, 100), yaw: 90 } }),
    ],
    [
      "an almost vertical landing",
      object([at(0, 99, 30)], { start: { ...at(0, 0, 30), yaw: 90 }, end: { ...at(0, 100), yaw: 90 } }),
    ],
  ];
  it.each(cases)("never goes back during %s", (_, path) => {
    const list = places(path, 2000);
    for (const [i, place] of list.entries()) {
      for (const value of Object.values(place)) expect(value).not.toBeNaN();
      // 1e-9 degrees are 0.1 mm.
      expect(place.lon - (list[i - 1]?.lon ?? place.lon)).toBeGreaterThan(-1e-9);
      expect(Math.abs(place.lat - origin.lat)).toBeLessThan(1e-7);
      expect(Math.abs(shortestTurn(90, place.yaw))).toBeLessThan(0.1);
    }
  });
  it.each(cases)("looks to the east during %s", (_, path) => {
    faceAlong(path);
    expect(path.start.yaw).toBeCloseTo(90, 1);
    expect(path.end?.yaw).toBeCloseTo(90, 1);
  });
});

describe("a steep leg next to a turn", () => {
  it.each([-3, -10])("does not go past a point at %i m before it turns back", (east) => {
    const path = object([at(0, east, 30)], { end: { ...at(0, 100, 30), yaw: 90 } });
    const west = Math.min(...places(path, 2000).map((place) => place.lon));
    expect(west).toBeGreaterThan(at(0, east).lon - 1e-9);
  });

  it.each([0, 0.05, 0.2, -0.2, 1, -1])("turns evenly on a climb with a lean of %d m", (lean) => {
    const start = { ...at(0, -50), yaw: 90 };
    const end = { ...at(50, lean, 20), yaw: 0 };
    for (const easing of [undefined, "both"] as const) {
      const path = object([at(0, 0), at(0, lean, 20)], { start, end, easing });
      faceAlong(path);
      const list = places(path, SECONDS * 24);
      const turns = list.slice(1).map((place, i) => Math.abs(shortestTurn(list[i]?.yaw ?? 0, place.yaw)));
      expect(Math.max(...turns)).toBeLessThan(30);
    }
  });
});

describe("a new point", () => {
  it("goes on the path at the time, and in the correct sequence", () => {
    const path = object([at(0, 50)]);
    expect(addPoint(path, 0.25)).toBe(0);
    expect(addPoint(path, 0.9)).toBe(2);
    expect(path.via?.map((p) => Math.round(distanceM(path.start, p)))).toEqual([25, 50, 90]);
  });
  it("goes to the middle of the longest leg at A, at B and at a point", () => {
    const path = object([]);
    expect(addPoint(path, 1)).toBe(0);
    expect(distanceM(path.start, path.via?.[0] ?? origin)).toBeCloseTo(50, 1);
    expect(addPoint(path, 0.5)).toBe(0);
    expect(distanceM(path.start, path.via?.[0] ?? origin)).toBeCloseTo(25, 1);
  });
});

describe("easing", () => {
  const speeds = (path: PlacedObject) => stepsOf(places(path)).map((step) => (step * 400) / SECONDS);
  it("starts and stops with the speed 0 and gets to B", () => {
    for (const via of [[], BEND]) {
      const average = pathLengthM(object(via)) / SECONDS;
      const both = speeds(object(via, { easing: "both" }));
      expect(both[0]).toBeLessThan(average * 0.01);
      expect(both.at(-1)).toBeLessThan(average * 0.01);
      expect(Math.max(...both) / average).toBeCloseTo(1.5, 1);
      const start = speeds(object(via, { easing: "start" }));
      expect(start[0]).toBeLessThan(average * 0.01);
      expect((start.at(-1) ?? 0) / average).toBeCloseTo(1.2, 1);
      const stop = speeds(object(via, { easing: "stop" }));
      expect((stop[0] ?? 0) / average).toBeCloseTo(1.2, 1);
      expect(stop.at(-1)).toBeLessThan(average * 0.01);
    }
  });

  it("has the highest speed and the highest acceleration that the notes give", () => {
    const path = object([], { easing: "both" });
    const list = speeds(path);
    const accelerations = list.slice(1).map((speed, i) => ((speed - (list[i] ?? 0)) * 400) / SECONDS);
    expect(Math.max(...accelerations) / GRAVITY).toBeCloseTo(4.3, 1);
    expect(notes(path, "sedan")[0]).toBe("100 m at up to 83.9 mph, average 55.9 mph");
    expect(notes(path, "sedan")).toContain("accelerates and brakes with 4.30 g at most");
  });

  it("gives the time at each point", () => {
    const path = object(BEND, { easing: "start" });
    BEND.forEach((point, i) => {
      expect(distanceM(placementAt(path, pointTime(path, i), SECONDS), point)).toBeLessThan(0.001);
    });
  });
});

describe("facts of a path", () => {
  it("compares the highest and the lowest speed, not the average", () => {
    const slow = object([], { end: { ...at(0, 34), yaw: 90 } });
    expect(notes(slow, "human")[1]).toBe("sprint of a top athlete");
    expect(notes({ ...slow, easing: "both" }, "human")).toContain(
      "! too fast for Person, 6 ft, maximum 27.8 mph",
    );
    const plane = object([], { end: { ...at(0, 200), yaw: 90 } });
    expect(notes(plane, "cessna-172").join()).not.toContain("slow to fly");
    expect(notes({ ...plane, easing: "stop" }, "cessna-172").join()).toContain(
      "! too slow to fly at its lowest speed",
    );
  });

  it("uses the true length and the steepest part", () => {
    const path = object([at(0, 40), at(0, 60, 30)], { end: { ...at(0, 100, 30), yaw: 90 } });
    const { lengthM, climbMps } = steadyFacts(path, SECONDS);
    expect(lengthM).toBeGreaterThan(110);
    // The 30 m are on a leg of 36 m, so the average of the whole path is too low.
    expect(climbMps).toBeGreaterThan(20);
    expect(notes(path, "aw139").join()).toContain("! climbs at");
  });

  it("gives the radius and the side force of a turn", () => {
    // A circle through the 3 points has a radius of 50 m. The curve turns more at the point in the middle.
    const path = object([at(50, 50)]);
    const { turn, averageMps } = steadyFacts(path, SECONDS);
    expect(turn?.radiusM).toBeGreaterThan(15);
    expect(turn?.radiusM).toBeLessThan(60);
    expect(turn?.sideMps2).toBeCloseTo(averageMps ** 2 / (turn?.radiusM ?? 1), 1);
    expect(notes(path, "sedan").at(-1)).toMatch(
      /^tightest turn has a radius of \d+ m, \d+\.\d\d g to the side/,
    );
  });

  it("finds a steep drop between 2 points", () => {
    const path = object([at(0, 50, 30), at(0, 51)], { start: { ...at(0, 0, 30), yaw: 90 } });
    expect(notes(path, "human").join()).toContain("! goes down at a constant speed, a fall takes 2.5 s");
  });
});

describe("the format", () => {
  it("refuses points and easing for a fall, a jump and an object that stays", () => {
    const wrong: PlacedObject[] = [
      object(BEND, { motion: "fall" }),
      object([], { motion: "arc", easing: "start" }),
      { ...object(BEND), end: undefined },
    ];
    for (const value of wrong) expect(PlacedObject.safeParse(value).success).toBe(false);
    expect(PlacedObject.safeParse(object(BEND, { easing: "both" })).success).toBe(true);
    expect(PlacedObject.safeParse(object(Array(21).fill(at(0, 1)))).success).toBe(false);
  });

  it("keeps the exact old positions without points and without easing", () => {
    const path = object([]);
    expect(placementAt(path, 0.3, SECONDS)).toEqual({
      lat: path.start.lat + ((path.end?.lat ?? 0) - path.start.lat) * 0.3,
      lon: path.start.lon + ((path.end?.lon ?? 0) - path.start.lon) * 0.3,
      heightM: 10,
      yaw: 54,
    });
    expect(Object.keys(PlacedObject.parse(path))).not.toContain("via");
  });
});
