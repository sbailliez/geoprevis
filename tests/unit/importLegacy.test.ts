import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shortestTurn } from "../../src/core/angles.ts";
import { travelDirection } from "../../src/core/camera.ts";
import { importLegacy, readDefaultShots } from "../../src/core/importLegacy.ts";
import { metersToFeet } from "../../src/core/units.ts";
import { LEGACY_CAMERAS, LEGACY_HTML } from "../fixtures/legacy.ts";

const run = () => importLegacy("Demo", readDefaultShots(LEGACY_HTML), LEGACY_CAMERAS);
const shot = (id: string) => {
  const found = run().project.shots.find((s) => s.id === id);
  if (!found) throw new Error(`no shot ${id}`);
  return found;
};

describe("import of the old editor", () => {
  it("keeps the shots that exist only in the page", () => {
    expect(run().project.shots.map((s) => s.id)).toEqual([
      "1A",
      "1B",
      "2A",
      "3A",
      "4A_end",
      "5A",
      "5A_end",
      "6A",
    ]);
    expect(shot("1B").name).toBe("Only in the page");
  });
  it("takes the saved camera and the saved name first", () => {
    expect(shot("1A").cameraStart.heading).toBe(278);
    expect(shot("1A").name).toBe("Roof (Tower Right)");
    expect(shot("2A").name).toBe("New name");
  });
  it("does not change the height", () => {
    expect(metersToFeet(shot("1B").cameraStart.heightM)).toBeCloseTo(-90, 9);
  });
  it("joins an end record only when its camera is equal", () => {
    expect(shot("2A").cameraEnd?.heading).toBe(263);
    expect(shot("2A").notes).toBe("End: The end view");
    expect(shot("5A").cameraEnd?.heading).toBe(263);
    expect(shot("5A_end").cameraStart.heading).toBe(100);
  });
  it("points each object in its direction of travel", () => {
    for (const id of ["2A", "3A"]) {
      const object = shot(id).objects[0];
      if (!object?.end) throw new Error("no object path");
      expect(shortestTurn(object.start.yaw, travelDirection(object.start, object.end))).toBeCloseTo(0, 3);
    }
    expect(shot("6A").objects[0]?.start.yaw).toBe(316);
  });
  it("refuses an unknown object and a page with no shots", () => {
    const record = {
      ...LEGACY_CAMERAS["6A"],
      subject: { type: "ufo", start: { lat: 1, lon: 1, alt_ft: 1 } },
    };
    expect(() => importLegacy("x", [], { a: record as never })).toThrow("ufo");
    expect(() => readDefaultShots("<html>")).toThrow("DEFAULT_SHOTS");
  });
});

const legacyDir = process.env.GEOPREVIS_LEGACY_DIR;
describe.skipIf(!legacyDir || !existsSync(legacyDir))("import of a real project on this machine", () => {
  it("gives 25 shots and keeps each camera", () => {
    const dir = legacyDir as string;
    const cameras = JSON.parse(readFileSync(join(dir, "assets/refs/nyc_3d/cameras.json"), "utf8"));
    const html = readFileSync(join(dir, "tools/nyc_scout.html"), "utf8");
    const { project } = importLegacy("Real", readDefaultShots(html), cameras);
    expect(project.shots).toHaveLength(25);
    for (const s of project.shots) {
      const old = cameras[s.id] ?? readDefaultShots(html).find((d) => d.id === s.id);
      expect(s.cameraStart).toMatchObject({
        lat: old.lat,
        lon: old.lon,
        pitch: old.pitch,
        lensMm: old.lens_mm,
      });
      expect(metersToFeet(s.cameraStart.heightM)).toBeCloseTo(old.alt_ft, 6);
      for (const o of s.objects) {
        if (o.end && travelMoves(o.start, o.end))
          expect(Math.abs(travelDirection(o.start, o.end) - o.start.yaw)).toBeLessThan(5);
      }
    }
  });
});
const travelMoves = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  a.lat !== b.lat || a.lon !== b.lon;
