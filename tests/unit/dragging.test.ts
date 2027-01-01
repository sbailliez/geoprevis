import { beforeEach, describe, expect, it, vi } from "vitest";
import { addObject } from "../../src/core/addObject.ts";
import { toRadians } from "../../src/core/angles.ts";
import { projectPoint, travelDirection } from "../../src/core/camera.ts";
import { allDefinitions } from "../../src/core/catalog.ts";
import { slide } from "../../src/core/drag.ts";
import {
  distanceM,
  dot,
  type GeoPoint,
  localFrame,
  moveBy,
  subtract,
  toEarthCentered,
  type Vec3,
} from "../../src/core/geo.ts";
import { type CameraKey, emptyProject, type PlacedObject } from "../../src/core/model.ts";
import { placementAt, pointTime } from "../../src/core/motion.ts";
import { type DragScene, ObjectDrag, type Role } from "../../src/dragging.ts";
import { AppState } from "../../src/state.ts";

const GROUND_M = 10;
const camera: CameraKey = { lat: 40.7, lon: -74, heightM: 40, heading: 0, pitch: -20, lensMm: 24 };
const SIZE = { width: 1600, height: 900 };

const toward = (to: GeoPoint): Vec3 => subtract(toEarthCentered(to), toEarthCentered(camera));
const north = (meters: number, heightM = GROUND_M) => ({ ...moveBy(camera, meters, 0), heightM });
const northOf = (point: GeoPoint): number => dot(toward(point), localFrame(camera).north);

/** A flat city without buildings. It has a hole where `hole` is true. */
class FlatScene implements DragScene {
  role: Role = "now";
  hole = false;
  objectId = "sedan-1";
  objectAt() {
    return { objectId: this.objectId, role: this.role };
  }
  rayAt(x: number, y: number): Vec3 {
    const { east, north: n, up } = localFrame(camera);
    const pitch = toRadians(camera.pitch);
    const right = ((x / SIZE.width - 0.5) * 36) / camera.lensMm;
    const top = (((0.5 - y / SIZE.height) * 36) / camera.lensMm) * (9 / 16);
    const forward = Math.cos(pitch) - top * Math.sin(pitch);
    const rise = Math.sin(pitch) + top * Math.cos(pitch);
    return [0, 1, 2].map((i) => {
      const at = (v: Vec3) => v[i] ?? 0;
      return at(east) * right + at(n) * forward + at(up) * rise;
    }) as unknown as Vec3;
  }
  onPage(point: GeoPoint) {
    const found = projectPoint(camera, toEarthCentered(point), "16:9");
    return found && { x: found.x * SIZE.width, y: found.y * SIZE.height };
  }
  cityAlong(from: GeoPoint, direction: Vec3): GeoPoint | null {
    const { east, north: n, up } = localFrame(from);
    const scale = (GROUND_M - from.heightM) / dot(direction, up);
    if (this.hole || !(scale > 0)) return null;
    const point = moveBy(from, dot(direction, n) * scale, dot(direction, east) * scale);
    return { lat: point.lat, lon: point.lon, heightM: GROUND_M };
  }
}

let state: AppState;
let scene: FlatScene;
let drag: ObjectDrag;
let saves: number;
const object = () => {
  if (!state.object) throw new Error("no object");
  return state.object;
};
const page = (point: GeoPoint) => scene.onPage(point) ?? { x: 0, y: 0 };

function setUp(type: string, start: GeoPoint, end?: GeoPoint): void {
  const project = emptyProject("Film");
  const definition = allDefinitions(project).get(type);
  if (!definition) throw new Error(`no type ${type}`);
  const shot = { id: "1A", name: "", notes: "", clipSeconds: 4, cameraStart: camera, objects: [] };
  project.shots.push(shot);
  const place = ({ lat, lon, heightM }: GeoPoint) => ({ lat, lon, heightM, yaw: 30 });
  const added = addObject(shot, definition, place(start));
  if (end) added.end = place(end);
  state = new AppState(project);
  scene = new FlatScene();
  scene.objectId = added.id;
  drag = new ObjectDrag(state, scene);
  saves = 0;
  state.onProjectChange(() => {
    saves += 1;
  });
}

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
});

describe("a drag of an object", () => {
  it("keeps a ground object below the pointer, at the same distance from it", () => {
    setUp("sedan", north(60));
    const from = page(object().start);
    const to = page(north(90));
    // The press is on the roof, above the base.
    expect(drag.start(from.x + 9, from.y - 14)).toBe(true);
    drag.move(from.x + 9, from.y - 8, false);
    expect(distanceM(object().start, north(60))).toBeLessThan(3);
    drag.move(to.x + 9, to.y - 14, false);
    drag.drop();
    expect(distanceM(object().start, north(90))).toBeLessThan(0.05);
    expect(object().start.yaw).toBe(30);
  });

  it("is one undo step and one save, also when it is slow", () => {
    setUp("sedan", north(60));
    const before = state.project;
    const now = vi.spyOn(performance, "now");
    const from = page(object().start);
    drag.start(from.x, from.y);
    for (let i = 1; i <= 50; i += 1) {
      now.mockReturnValue(i * 1000);
      drag.move(from.x + i * 5, from.y, false);
    }
    expect(saves).toBe(0);
    drag.drop();
    now.mockRestore();
    expect(saves).toBe(1);
    state.editShot((shot) => {
      shot.notes = "next";
    });
    state.undo();
    expect(state.shot?.notes).toBe("");
    expect(object().start).not.toEqual(before.shots[0]?.objects[0]?.start);
    state.undo();
    expect(state.project).toBe(before);
    expect(state.canUndo).toBe(false);
  });

  it("only selects after a small movement", () => {
    setUp("sedan", north(60));
    const before = state.project;
    state.select({ objectId: undefined });
    const from = page(north(60));
    drag.start(from.x, from.y);
    drag.move(from.x + 2, from.y + 1, false);
    drag.drop();
    expect(state.objectId).toBe("sedan-1");
    expect(state.project).toBe(before);
    expect([saves, state.canUndo]).toEqual([0, false]);
  });

  it("puts the object back after a cancel", () => {
    setUp("sedan", north(60));
    const before = state.project;
    const from = page(object().start);
    drag.start(from.x, from.y);
    drag.move(from.x + 200, from.y, false);
    expect(state.project).not.toBe(before);
    drag.cancel();
    drag.move(from.x + 300, from.y, false);
    drag.drop();
    expect(state.project).toBe(before);
    expect([saves, state.canUndo]).toEqual([0, false]);
  });

  it("stops when another program changes the project", () => {
    setUp("sedan", north(60));
    const from = page(object().start);
    const other = structuredClone(state.project);
    other.name = "Other";
    drag.start(from.x, from.y);
    drag.move(from.x + 200, from.y, false);
    state.load(other);
    drag.move(from.x + 300, from.y, false);
    drag.drop();
    expect(state.project).toBe(other);
    expect(saves).toBe(0);
  });

  it("stays at its last place above the horizon and over a hole", () => {
    setUp("sedan", north(60));
    const from = page(object().start);
    drag.start(from.x, from.y);
    drag.move(from.x + 100, from.y, false);
    const last = object().start;
    drag.move(from.x + 100, 0, false);
    expect(drag.blocked).toBe(true);
    scene.hole = true;
    drag.move(from.x + 50, from.y, false);
    expect(object().start).toEqual(last);
    scene.hole = false;
    drag.move(from.x, from.y, false);
    expect(drag.blocked).toBe(false);
    expect(distanceM(object().start, north(60))).toBeLessThan(0.05);
  });

  it("keeps the height of an object in the air", () => {
    for (const type of ["aw139", "sedan"]) {
      setUp(type, north(80, 30));
      const from = page(object().start);
      const to = page(north(120, 30));
      drag.start(from.x, from.y);
      drag.move(to.x, to.y, false);
      expect(object().start.heightM, type).toBe(30);
      expect(northOf(object().start), type).toBeGreaterThan(95);
      expect(northOf(object().start), type).toBeLessThan(125);
      drag.move(to.x, 0, false);
      expect(distanceM(camera, object().start), type).toBeLessThan(501);
      drag.cancel();
    }
  });

  it("changes only the height with Shift, and follows again without it", () => {
    setUp("sedan", north(60));
    const from = page(object().start);
    const up = page(north(60, 20));
    drag.start(from.x, from.y);
    drag.move(up.x, up.y, true);
    expect(object().start.heightM).toBeCloseTo(20, 0);
    expect(distanceM(object().start, north(60, object().start.heightM))).toBeLessThan(0.01);
    const lifted = object().start;
    drag.move(up.x, up.y, false);
    expect(distanceM(object().start, lifted)).toBeLessThan(0.01);
  });

  it("keeps a small raise of an object far away, and follows the surface with it", () => {
    for (const [far, raise] of [
      [60, 1],
      [150, 2],
      [200, 3],
    ] as const) {
      setUp("sedan", north(far, GROUND_M + raise));
      const from = page(object().start);
      drag.start(from.x, from.y);
      drag.move(from.x + 60, from.y, false);
      expect(object().start.heightM, `${far} m`).toBeCloseTo(GROUND_M + raise, 3);
      // Only an object that follows the surface has no place over a hole.
      scene.hole = true;
      drag.move(from.x + 90, from.y, false);
      expect(drag.blocked, `${far} m`).toBe(true);
      drag.cancel();
    }
  });

  it("does not follow the surface when Shift ends before the button", () => {
    setUp("sedan", north(60));
    const from = page(object().start);
    const up = page(north(60, GROUND_M + 1));
    drag.start(from.x, from.y);
    drag.move(up.x, up.y, true);
    const { heightM } = object().start;
    expect(heightM).toBeGreaterThan(GROUND_M + 0.7);
    drag.move(up.x, up.y, false);
    drag.move(up.x + 80, up.y, false);
    scene.hole = true;
    drag.move(up.x + 100, up.y, false);
    expect(drag.blocked).toBe(false);
    expect(object().start.heightM).toBe(heightM);
  });

  it("moves the end of a new movement, and then the end that you take", () => {
    setUp("sedan", north(60), north(60));
    const from = page(north(60));
    state.select({ slot: "end" });
    scene.role = "a";
    drag.start(from.x, from.y);
    drag.move(from.x + 200, from.y, false);
    drag.drop();
    const { end } = object();
    expect(distanceM(object().start, north(60))).toBe(0);
    expect(distanceM(end ?? north(60), north(60))).toBeGreaterThan(5);
    drag.start(from.x, from.y);
    expect(state.slot).toBe("start");
    drag.move(from.x - 100, from.y, false);
    drag.drop();
    expect(object().end).toEqual(end);
    expect(distanceM(object().start, north(60))).toBeGreaterThan(3);
  });

  it("moves the point where the object is, in one undo step, and the object turns with the path", () => {
    const beside = (meters: number, east: number) => {
      const { lat, lon } = moveBy(camera, meters, east);
      return { lat, lon, heightM: GROUND_M };
    };
    setUp("sedan", beside(60, -15), beside(60, 15));
    state.editObject((o) => {
      o.start.yaw = o.end ? travelDirection(o.start, o.end) : 0;
      if (o.end) o.end.yaw = o.start.yaw;
      o.via = [beside(60, 0)];
    });
    const before = state.project;
    const angleAtA = (o: PlacedObject) => {
      const next = placementAt(o, 0.001, 4);
      return (o.start.yaw - travelDirection(o.start, next) + 540) % 360;
    };
    const atPoint = () => distanceM(placementAt(object(), state.t, 4), object().via?.[0] ?? camera);
    state.setTime(pointTime(object(), 0));
    saves = 0;
    const from = page(beside(60, 0));
    const to = page(beside(80, 5));
    expect(drag.hover(from.x, from.y)).toBe("move");
    expect(drag.start(from.x, from.y)).toBe(true);
    expect(state.point).toBe(0);
    for (const part of [0.3, 1.2, 1])
      drag.move(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part, false);
    expect(atPoint()).toBeLessThan(0.01);
    drag.drop();
    const moved = object();
    expect(distanceM(moved.via?.[0] ?? camera, beside(80, 5))).toBeLessThan(0.05);
    expect(Object.keys(moved.via?.[0] ?? {}).sort()).toEqual(["heightM", "lat", "lon"]);
    expect({ ...moved.start, yaw: 0 }).toEqual({ ...before.shots[0]?.objects[0]?.start, yaw: 0 });
    expect(Math.abs(moved.start.yaw - 90)).toBeGreaterThan(20);
    expect(Math.abs(angleAtA(moved) - 180)).toBeLessThan(1);
    expect(saves).toBe(1);
    state.undo();
    expect(state.project).toBe(before);
    // The object is on its point again, so the next drag also moves it.
    expect(atPoint()).toBeLessThan(0.01);
    const { t } = state;
    drag.start(from.x, from.y);
    drag.move(to.x, to.y, false);
    drag.cancel();
    expect([state.project, state.t]).toEqual([before, t]);
  });

  it("moves the selected point, also when it is at the same place as A or B", () => {
    for (const at of [60, 80]) {
      setUp("sedan", north(60), north(80));
      state.editObject((o) => {
        o.via = [north(at)];
      });
      const { start, end } = object();
      state.selectPoint(0);
      const from = page(north(at));
      drag.start(from.x, from.y);
      drag.move(from.x + 200, from.y, false);
      drag.drop();
      expect(distanceM(object().via?.[0] ?? camera, north(at))).toBeGreaterThan(5);
      expect([object().start, object().end].map((p) => p && distanceM(p, north(0)))).toEqual(
        [start, end].map((p) => p && distanceM(p, north(0))),
      );
    }
  });

  it("moves the end of a closed path at the end of the clip, and its start at the start", () => {
    for (const t of [0, 1]) {
      setUp("sedan", north(60), north(60));
      state.editObject((o) => {
        o.via = [north(80), { ...moveBy(camera, 80, 15), heightM: GROUND_M }];
      });
      state.setTime(t);
      const from = page(north(60));
      drag.start(from.x, from.y);
      drag.move(from.x + 200, from.y, false);
      drag.drop();
      const moved = [object().start, object().end].map((p) => !!p && distanceM(p, north(60)) > 5);
      expect(moved).toEqual([t === 0, t === 1]);
    }
  });

  it("turns the object with its path when A goes through B", () => {
    setUp("sedan", north(60), north(80));
    state.editObject((o) => {
      o.via = [{ ...moveBy(camera, 70, 8), heightM: GROUND_M }];
    });
    const from = page(north(60));
    const aside = page({ ...moveBy(camera, 60, -12), heightM: GROUND_M });
    drag.start(from.x, from.y);
    drag.move(aside.x, aside.y, false);
    const direct = object();
    drag.move(page(north(80)).x, page(north(80)).y, false);
    drag.move(aside.x, aside.y, false);
    expect(object()).toEqual(direct);
    drag.move(from.x, from.y, false);
    expect(object().start.yaw).toBeCloseTo(30, 1);
  });

  it("does not move an object between A and B, and nothing during the playback", () => {
    setUp("sedan", north(60), north(100));
    state.setTime(0.5);
    expect(drag.hover(0, 0)).toBe("select");
    expect(drag.start(0, 0)).toBe(false);
    state.setTime(1);
    expect(drag.hover(0, 0)).toBe("move");
    drag.start(0, 0);
    expect(state.slot).toBe("end");
    drag.drop();
    state.play();
    expect(drag.hover(0, 0)).toBeUndefined();
    expect(drag.start(0, 0)).toBe(false);
  });
});

it("moves an object at the height of the camera slowly, and in the direction of the pointer", () => {
  const from = north(50, 40);
  const ray = (up: number): Vec3 => {
    const frame = localFrame(camera);
    return [0, 1, 2].map((i) => (frame.north[i] ?? 0) + (frame.up[i] ?? 0) * up) as unknown as Vec3;
  };
  expect(distanceM(slide(camera, from, ray(0), 500), from)).toBeLessThan(0.01);
  expect(northOf(slide(camera, from, ray(0.02), 500)) - 50).toBeLessThan(10);
  expect(northOf(slide(camera, from, ray(0.02), 500))).toBeGreaterThan(50);
  expect(northOf(slide(camera, from, ray(-0.02), 500))).toBeLessThan(50);
  expect(northOf(slide(camera, from, ray(2), 500))).toBeCloseTo(500, 0);
});
