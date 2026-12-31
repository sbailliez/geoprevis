import { describe, expect, it } from "vitest";
import { cameraAt, projectObject, projectPoint, travelDirection } from "../../src/core/camera.ts";
import { moveBy, toEarthCentered } from "../../src/core/geo.ts";
import type { CameraKey, Placement } from "../../src/core/model.ts";
import { placementAt } from "../../src/core/motion.ts";

const camera: CameraKey = { lat: 40.7, lon: -74, heightM: 50, heading: 90, pitch: 0, lensMm: 36 };
const at = (northM: number, eastM: number, upM = 0): Placement => ({
  ...moveBy({ lat: camera.lat, lon: camera.lon, heightM: camera.heightM, yaw: 0 }, northM, eastM),
  heightM: camera.heightM + upM,
});

describe("projection", () => {
  it("puts a point in front of the camera at the center", () => {
    const point = projectPoint(camera, toEarthCentered(at(0, 100)));
    expect(point?.x).toBeCloseTo(0.5, 4);
    expect(point?.y).toBeCloseTo(0.5, 3);
    expect(point?.depthM).toBeCloseTo(100, 2);
  });
  it("fills the frame width with 100 m at 100 m through a 36 mm lens", () => {
    expect(projectPoint(camera, toEarthCentered(at(50, 100)))?.x).toBeCloseTo(0, 3);
    expect(projectPoint(camera, toEarthCentered(at(-50, 100)))?.x).toBeCloseTo(1, 3);
    expect(projectPoint(camera, toEarthCentered(at(0, 100, 28.125)))?.y).toBeCloseTo(0, 3);
  });
  it("gives no position behind the camera", () => {
    expect(projectPoint(camera, toEarthCentered(at(0, -100)))).toBeNull();
  });
  it("uses the direction of the object for its width", () => {
    const size = { length: 16, width: 2, height: 4 };
    const side = projectObject(camera, { ...at(0, 200), yaw: 0 }, size);
    const nose = projectObject(camera, { ...at(0, 200), yaw: 90 }, size);
    expect(side?.widthPercent).toBeCloseTo((16 / 199) * 100, 1);
    expect(nose?.widthPercent).toBeCloseTo((2 / 192) * 100, 1);
  });
});

describe("path from A to B", () => {
  const end: CameraKey = { ...camera, heightM: 60, heading: 350, lensMm: 50 };
  it("uses the start camera when there is no end camera", () => {
    expect(cameraAt({ cameraStart: camera }, 0.7)).toEqual(camera);
  });
  it("gives the exact cameras at the ends and turns the short way", () => {
    const shot = { cameraStart: { ...camera, heading: 10 }, cameraEnd: end };
    expect(cameraAt(shot, 1)).toEqual(end);
    expect(cameraAt(shot, 0.5)).toMatchObject({ heightM: 55, heading: 0, lensMm: 43 });
  });
  it("moves an object", () => {
    expect(
      placementAt({ start: at(0, 0), end: at(0, 0, 10), motion: "steady" }, 0.25, 4).heightM,
    ).toBeCloseTo(52.5, 6);
    expect(travelDirection(at(0, 0), at(-10, 0))).toBeCloseTo(180, 3);
  });
});
