import { describe, expect, it } from "vitest";
import { allDefinitions } from "../../src/core/catalog.ts";
import { exportConflict, exportData, exportFileKind, exportMoments } from "../../src/core/exportShot.ts";
import type { FrameFormat } from "../../src/core/frame.ts";
import { moveBy } from "../../src/core/geo.ts";
import { emptyProject, type Shot } from "../../src/core/model.ts";

const camera = { lat: 40.7, lon: -74, heightM: 10, heading: 0, pitch: 0, lensMm: 36 };
const start = { ...moveBy(camera, 100, 0), yaw: 0 };
const definition = [...allDefinitions(emptyProject("x")).values()].find((d) => d.name === "Person, 6 ft");
if (!definition) throw new Error("no person in the catalog");
const person = { id: "p", label: "P", definitionId: definition.id, sizeM: definition.sizeM, start };
const shot = (change: Partial<Shot> = {}): Shot => ({
  id: "6A",
  name: "",
  notes: "",
  clipSeconds: 4,
  cameraStart: camera,
  objects: [{ ...person, motion: "steady" }],
  ...change,
});
const files = (s: Shot, city: boolean) => exportMoments(s, city).flatMap((m) => [m.cityFile, m.guideFile]);

describe("export files", () => {
  it("makes B only when the camera or an object moves", () => {
    expect(files(shot(), true)).toEqual(["6A_pov.jpg", "6A_start_guide.jpg"]);
    expect(files(shot({ cameraEnd: camera }), true).slice(2)).toEqual(["6A_end_pov.jpg", "6A_end_guide.jpg"]);
    const moves = shot({ objects: [{ ...person, motion: "steady", end: start }] });
    expect(files(moves, true).slice(2)).toEqual([undefined, "6A_end_guide.jpg"]);
  });

  it("makes no city image without the permission and no guide without an object", () => {
    expect(files(shot({ cameraEnd: camera }), false).filter(Boolean)).toEqual([
      "6A_start_guide.jpg",
      "6A_end_guide.jpg",
    ]);
    expect(files(shot({ objects: [] }), false)).toEqual([undefined, undefined]);
  });

  it("knows its own file names", () => {
    expect(exportFileKind("6A_end_pov.jpg")).toBe("city");
    expect(exportFileKind("6A_start_guide.jpg")).toBe("guide");
    expect(exportFileKind("6A_shot.json")).toBe("data");
    expect(exportFileKind("cameras.json")).toBeNull();
  });

  it("finds 2 shots that write the same file", () => {
    const first = shot({ cameraEnd: camera });
    expect(exportConflict(first, [first, shot({ id: "6B" })])).toBeUndefined();
    expect(exportConflict(first, [first, shot({ id: "6A_end" })])).toBe("6A_end");
    expect(exportConflict(first, [first, shot({ id: "6a" })])).toBe("6a");
  });
});

describe("export data", () => {
  const city = { source: "local", inImages: true, credits: "", failedTiles: 0 } as const;
  const data = (s: Shot, frame: FrameFormat = "16:9") =>
    exportData(
      s,
      allDefinitions(emptyProject("x")),
      exportMoments(s, true),
      city,
      "2027-01-01T00:00:00Z",
      frame,
    );

  it("gives the lens, the position in the frame and the speed", () => {
    const end = { ...moveBy(start, 0, 8), yaw: 90 };
    const result = data(shot({ objects: [{ ...person, motion: "steady", end }] }));
    expect(result.moments[0]?.camera.horizontalFovDegrees).toBeCloseTo(53.13, 2);
    expect(result.moments[0]?.objects[0]?.frame).toMatchObject({ xPercent: 50, visible: true });
    expect(result.moments[1]?.objects[0]?.frame?.xPercent).toBeCloseTo(58, 1);
    expect(result.moments[1]?.objects[0]?.place.yaw).toBe(90);
    expect(result.objects[0]).toMatchObject({ type: "Person, 6 ft", averageSpeedMps: 2 });
    expect(result.objects[0]?.motionNotes[0]?.text).toContain("8 m at 4.5 mph");
  });

  it("gives the picture, the sensor and the angle of the frame format", () => {
    const place = { ...moveBy(camera, 100, 40), yaw: 0 };
    const s = shot({ objects: [{ ...person, motion: "steady", start: place }] });
    const high = data(s, "9:16");
    expect(high.image).toEqual({ widthPx: 1080, heightPx: 1920, sensorWidthMm: 20.25 });
    expect(high.moments[0]?.camera.horizontalFovDegrees).toBeCloseTo(31.42, 2);
    expect(high.moments[0]?.objects[0]?.frame?.visible).toBe(false);
    expect(data(s).image).toEqual({ widthPx: 1920, heightPx: 1080, sensorWidthMm: 36 });
    expect(data(s).moments[0]?.objects[0]?.frame?.visible).toBe(true);
  });

  it("gives the measured visible part, or the reason why there is none", () => {
    const s = shot();
    const definitions = allDefinitions(emptyProject("x"));
    const moments = exportMoments(s, true).map((moment) => ({ ...moment, visiblePercent: [40] }));
    const measured = exportData(s, definitions, moments, city, "", "16:9");
    expect(measured.moments[0]?.objects[0]?.visiblePercent).toBe(40);
    expect(measured).not.toHaveProperty("visibilityNote");
    const google = exportData(
      s,
      definitions,
      exportMoments(s, true),
      { ...city, source: "google" },
      "",
      "16:9",
    );
    expect(google.moments[0]?.objects[0]).not.toHaveProperty("visiblePercent");
    expect(google.visibilityNote).toContain("Google does not permit");
  });

  it("gives the curve of a path with points and a slow start", () => {
    const via = [moveBy(start, 30, 20), moveBy(start, 30, 60)];
    const end = { ...moveBy(start, 0, 80), yaw: 90 };
    const moving = { ...person, motion: "steady", via, easing: "start", end } as const;
    const { objects, moments } = data(shot({ objects: [moving] }));
    const [object] = objects;
    expect(object?.pathLengthM).toBeGreaterThan(90);
    expect(object?.averageSpeedMps).toBeCloseTo((object?.pathLengthM ?? 0) / 4, 1);
    expect(object?.highestSpeedMps).toBeCloseTo((object?.averageSpeedMps ?? 0) * 1.2, 1);
    expect(object).toMatchObject({ easing: "start", via });
    expect(object?.via?.[0]?.seconds).toBeGreaterThan(1);
    expect(object?.positions).toHaveLength(25);
    expect(object?.positions?.at(-1)?.seconds).toBe(4);
    expect(object?.positions?.at(-1)?.place.lon).toBeCloseTo(end.lon, 6);
    expect(object?.positions?.at(-1)?.frame?.xPercent).toBe(moments[1]?.objects[0]?.frame?.xPercent);
    const high = data(shot({ objects: [moving] }), "9:16");
    expect(high.objects[0]?.positions?.at(-1)?.frame?.xPercent).toBe(
      high.moments[1]?.objects[0]?.frame?.xPercent,
    );
  });

  it("has no list of positions for a straight path at a constant speed", () => {
    const end = { ...moveBy(start, 0, 8), yaw: 90 };
    const [object] = data(shot({ objects: [{ ...person, motion: "steady", end }] })).objects;
    expect(object).toMatchObject({ pathLengthM: 8, highestSpeedMps: 2 });
    expect(Object.keys(object ?? {})).not.toContain("positions");
  });

  it("tells when an object is outside the frame or behind the camera", () => {
    const at = (north: number, east: number) => {
      const place = { ...moveBy(camera, north, east), yaw: 0 };
      return data(shot({ objects: [{ ...person, motion: "steady", start: place }] })).moments[0]?.objects[0]
        ?.frame;
    };
    expect(at(100, 200)?.visible).toBe(false);
    expect(at(-100, 0)).toBeNull();
  });
});
