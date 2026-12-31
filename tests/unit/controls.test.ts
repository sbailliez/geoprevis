import { expect, it } from "vitest";
import { distanceM, seaLevelM } from "../../src/core/geo.ts";
import type { CameraKey } from "../../src/core/model.ts";
import { keyMotion, moveCamera } from "../../src/scene/controls.ts";

const view: CameraKey = { lat: 40.7, lon: -74, heightM: 50, heading: 90, pitch: -30, lensMm: 24 };

it("moves the same distance at 60 and at 120 frames each second", () => {
  const run = (frames: number) => {
    let now = view;
    for (let i = 0; i < frames; i += 1)
      now = moveCamera(now, keyMotion(new Set(["KeyW"]), 1 / frames, false));
    return distanceM(view, now);
  };
  expect(run(60)).toBeCloseTo(60, 1);
  expect(run(120)).toBeCloseTo(run(60), 3);
});

it("keeps the height during a move and goes in the direction of the camera", () => {
  const moved = moveCamera(view, { forwardM: 100 });
  expect(moved.heightM).toBe(50);
  expect(moved.lon).toBeGreaterThan(view.lon);
  expect(moved.lat).toBeCloseTo(view.lat, 6);
});

it("stays above the water", () => {
  expect(moveCamera(view, { upM: -500 }).heightM).toBeCloseTo(seaLevelM(view) + 1, 6);
});
