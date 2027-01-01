import { describe, expect, it } from "vitest";
import { toDegrees } from "../../src/core/angles.ts";
import {
  cameraAt,
  horizontalFov,
  projectObject,
  projectPoint,
  travelDirection,
} from "../../src/core/camera.ts";
import { FRAME_FORMATS, FRAMES } from "../../src/core/frame.ts";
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
    const point = projectPoint(camera, toEarthCentered(at(0, 100)), "16:9");
    expect(point?.x).toBeCloseTo(0.5, 4);
    expect(point?.y).toBeCloseTo(0.5, 3);
    expect(point?.depthM).toBeCloseTo(100, 2);
  });
  it("fills the frame width with 100 m at 100 m through a 36 mm lens", () => {
    expect(projectPoint(camera, toEarthCentered(at(50, 100)), "16:9")?.x).toBeCloseTo(0, 3);
    expect(projectPoint(camera, toEarthCentered(at(-50, 100)), "16:9")?.x).toBeCloseTo(1, 3);
    expect(projectPoint(camera, toEarthCentered(at(0, 100, 28.125)), "16:9")?.y).toBeCloseTo(0, 3);
  });
  it("gives no position behind the camera", () => {
    expect(projectPoint(camera, toEarthCentered(at(0, -100)), "16:9")).toBeNull();
  });
  it("uses the direction of the object for its width", () => {
    const size = { length: 16, width: 2, height: 4 };
    const side = projectObject(camera, { ...at(0, 200), yaw: 0 }, size, "16:9");
    const nose = projectObject(camera, { ...at(0, 200), yaw: 90 }, size, "16:9");
    expect(side?.widthPercent).toBeCloseTo((16 / 199) * 100, 1);
    expect(nose?.widthPercent).toBeCloseTo((2 / 192) * 100, 1);
  });
});

describe("frame formats", () => {
  const edge = (right: number, up: number, format: (typeof FRAME_FORMATS)[number]) =>
    projectPoint(camera, toEarthCentered(at(-right, 100, up)), format);

  it.each(FRAME_FORMATS)(
    "%s has even sizes, a long side of 1920 px and 36 mm, and square pixels",
    (format) => {
      const { widthPx, heightPx, sensorWidthMm, aspect } = FRAMES[format];
      expect(Math.max(widthPx, heightPx)).toBe(1920);
      expect([widthPx % 2, heightPx % 2]).toEqual([0, 0]);
      expect(Math.max(sensorWidthMm, sensorWidthMm / aspect)).toBeCloseTo(36, 9);
      const [x = 0, y = 1] = format.split(":").map(Number);
      expect(aspect).toBeCloseTo(x / y, 2);
      // 1 m to the right and 1 m up have the same number of pixels.
      const point = edge(1, 1, format);
      expect(((point?.x ?? 0) - 0.5) * widthPx).toBeCloseTo((0.5 - (point?.y ?? 0)) * heightPx, 1);
    },
  );

  it("turns the camera for 9:16 and cuts the height for 2.39:1", () => {
    expect(FRAMES["9:16"].sensorWidthMm).toBe(20.25);
    expect(edge(0, 50, "9:16")?.y).toBeCloseTo(0, 3);
    expect(edge(28.125, 0, "9:16")?.x).toBeCloseTo(1, 3);
    expect(edge(50, 0, "2.39:1")?.x).toBeCloseTo(1, 3);
    expect(edge(0, 50 / 2.388, "2.39:1")?.y).toBeCloseTo(0, 3);
  });

  it("gives the horizontal angle of view, also when the frame is high", () => {
    expect(toDegrees(horizontalFov(36, "16:9"))).toBeCloseTo(53.13, 2);
    expect(toDegrees(horizontalFov(36, "2.39:1"))).toBeCloseTo(53.13, 2);
    expect(toDegrees(horizontalFov(36, "9:16"))).toBeCloseTo(31.42, 2);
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
