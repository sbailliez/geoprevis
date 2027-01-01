import { allDefinitions, definitionFor } from "./core/catalog.ts";
import { levelDistanceM, levelStep, reachM, riseM, slide } from "./core/drag.ts";
import { distanceM, type GeoPoint, localFrame, moveBy, type Vec3 } from "./core/geo.ts";
import type { PlacedObject } from "./core/model.ts";
import { placementAt } from "./core/motion.ts";
import type { AppState, Slot } from "./state.ts";

/** A smaller move of the pointer is a click. */
const CLICK_PX = 4;
/**
 * An object that is nearer to the surface than this follows it. Far away, the city has less detail, so an object on
 * the surface can seem to be above or below it. The object keeps that distance, so a small raise also stays.
 */
const STANDS_M = 1;
const STANDS_PART = 0.02;
const SAME_PLACE_M = 0.01;
/** The second ray, to find if the surface below the pointer is a wall. */
const WALL_STEP_PX = 2;
const WALL_SLOPE = 1.5;
const WALL_HEIGHT_M = 1;
const FROM_WALL_M = 0.5;
/** A surface can be this much higher than the surface that the pointer shows. */
const HEADROOM_M = 3;

/** now = the object at the time on the timeline. a and b = the weak copies at the start and the end. */
export type Role = "now" | "a" | "b";
export interface ObjectHit {
  objectId: string;
  role: Role;
}

export interface DragScene {
  objectAt(x: number, y: number): ObjectHit | null;
  /** The direction from the camera through a position on the page. */
  rayAt(x: number, y: number): Vec3 | null;
  /** The position of a point on the page, or null when it is behind the camera. */
  onPage(point: GeoPoint): { x: number; y: number } | null;
  /** The first point of the city on a line. It ignores the objects. */
  cityAlong(from: GeoPoint, direction: Vec3): GeoPoint | null;
}

/** What a drag changes: A, B, or a point between them, from 0. */
type Target = Slot | number;

/** The values at the start of a move. They keep the distance between the pointer and the object. */
interface Grip {
  lift: boolean;
  from: GeoPoint;
  startRay: Vec3;
  /** From the base of the object to the pointer. */
  offsetX: number;
  offsetY: number;
  limitM: number;
  /** The object follows the surface of the city at this height above it. null = it keeps its height. */
  raiseM: number | null;
  /** From the surface behind or before the base to the base, when the base is not visible. */
  gap: { northM: number; eastM: number } | undefined;
}

/** Selects an object with a click and moves it with a drag. A drag is one undo step and one save. */
export class ObjectDrag {
  /** The pointer shows no place for the object. The object stays at its last place. */
  blocked = false;
  private press: { x: number; y: number } | undefined;
  private grip: Grip | undefined;
  /** Shift changed the height in this drag. The object then keeps it. */
  private lifted = false;
  private readonly state: AppState;
  private readonly scene: DragScene;

  constructor(state: AppState, scene: DragScene) {
    this.state = state;
    this.scene = scene;
  }

  /** What a press at this position does. Between two points of its path, an object has no position to change. */
  hover(x: number, y: number): "move" | "select" | undefined {
    const found = this.find(x, y);
    return found && (found.target !== undefined ? "move" : "select");
  }

  /** Selects the object at this position. The result is false when a drag must turn the camera. */
  start(x: number, y: number): boolean {
    const found = this.find(x, y);
    if (!found) return false;
    const { object, target } = found;
    const place = typeof target === "number" ? { point: target } : target && object.end && { slot: target };
    this.state.select({ objectId: object.id, ...place });
    if (target === undefined) return false;
    this.press = { x, y };
    return true;
  }

  move(x: number, y: number, lift: boolean): void {
    const { press, state } = this;
    if (!press) return;
    if (!this.grip) {
      if (Math.hypot(x - press.x, y - press.y) < CLICK_PX) return;
      this.grip = this.take(press.x, press.y, lift);
      if (!this.grip) return;
      state.hold();
    }
    // An undo or a change from another program ended the drag.
    if (!state.holding) {
      this.reset();
      return;
    }
    if (this.grip.lift !== lift) this.grip = this.take(x, y, lift) ?? this.grip;
    const place = this.placeAt(this.grip, x, y);
    this.blocked = !place;
    if (!place) return;
    const { lat, lon, heightM } = place;
    state.editPlace((old) => ({ ...old, lat, lon, heightM }));
  }

  drop(): void {
    if (this.grip) this.state.release(true);
    this.reset();
  }

  cancel(): void {
    if (this.grip) this.state.release(false);
    this.reset();
  }

  private reset(): void {
    this.press = undefined;
    this.grip = undefined;
    this.lifted = false;
    this.blocked = false;
  }

  private find(x: number, y: number): { object: PlacedObject; target: Target | undefined } | undefined {
    const { state } = this;
    if (state.playing || state.flying) return undefined;
    const hit = this.scene.objectAt(x, y);
    const object = hit && state.shot?.objects.find((o) => o.id === hit.objectId);
    if (!object) return undefined;
    const target = this.targetOf(object, hit.role);
    const place =
      typeof target === "number" ? object.via?.[target] : target === "end" ? object.end : object.start;
    return { object, target: place && this.scene.onPage(place) ? target : undefined };
  }

  /** The place that a drag changes. It is undefined for an object on its way from one point to the next. */
  private targetOf(object: PlacedObject, role: Role): Target | undefined {
    const { start, end, via = [] } = object;
    const { shot, t, slot, point, objectId } = this.state;
    if (!end || !shot) return "start";
    const { terminalMps } = definitionFor(object, allDefinitions(this.state.project)).definition;
    const now = placementAt(object, t, shot.clipSeconds, terminalMps);
    const isNow = (place: GeoPoint | undefined): boolean => !!place && distanceM(now, place) < SAME_PLACE_M;
    // Two points can be at the same place, also A or B. The selected one is then the best choice.
    if (role === "now" && object.id === objectId && point !== undefined && isNow(via[point])) return point;
    // A and B can be at the same place, as at the start of a new movement. A path that comes back has a time for each.
    if (distanceM(start, end) < SAME_PLACE_M && (role !== "now" || isNow(start)))
      return role === "now" && via.length ? (t < 0.5 ? "start" : "end") : slot;
    if (role !== "now") return role === "a" ? "start" : "end";
    if (isNow(start)) return "start";
    if (isNow(end)) return "end";
    const index = via.findIndex(isNow);
    return index < 0 ? undefined : index;
  }

  private take(x: number, y: number, lift: boolean): Grip | undefined {
    const { state, scene } = this;
    const { object, view, place: from } = state;
    const base = from && scene.onPage(from);
    const startRay = scene.rayAt(x, y);
    if (!object || !base || !startRay) return undefined;
    const { definition } = definitionFor(object, allDefinitions(state.project));
    this.lifted ||= lift;
    const grip: Grip = {
      lift,
      from,
      startRay,
      offsetX: x - base.x,
      offsetY: y - base.y,
      limitM: reachM(view, from),
      raiseM: this.lifted || definition.placement === "air" ? null : this.raise(from),
      gap: undefined,
    };
    const surface = grip.raiseM !== null && this.ground(base.x, base.y);
    if (surface && levelDistanceM(surface, from) > SAME_PLACE_M) grip.gap = levelStep(surface, from);
    return grip;
  }

  private placeAt(grip: Grip, x: number, y: number): GeoPoint | null {
    const { view } = this.state;
    const { from, gap, raiseM } = grip;
    if (grip.lift) {
      const ray = this.scene.rayAt(x, y);
      return ray && { ...from, heightM: from.heightM + riseM(view, from, grip.startRay, ray) };
    }
    const [baseX, baseY] = [x - grip.offsetX, y - grip.offsetY];
    if (raiseM === null) {
      const ray = this.scene.rayAt(baseX, baseY);
      return ray && slide(view, from, ray, grip.limitM);
    }
    let point = this.ground(baseX, baseY);
    if (!point || levelDistanceM(view, point) > grip.limitM) return null;
    if (gap) {
      const beside = moveBy(point, gap.northM, gap.eastM);
      point = this.below({ ...beside, heightM: point.heightM + HEADROOM_M }) ?? beside;
    }
    return { ...from, lat: point.lat, lon: point.lon, heightM: point.heightM + raiseM };
  }

  private below(point: GeoPoint): GeoPoint | null {
    const [x, y, z] = localFrame(point).up;
    return this.scene.cityAlong(point, [-x, -y, -z]);
  }

  /** The height of an object above the surface that it follows, or null when it is in the air. */
  private raise(place: GeoPoint): number | null {
    const near = Math.max(STANDS_M, STANDS_PART * distanceM(this.state.view, place));
    // From a low start, the surface is not the top of a bridge. With less detail, the city can be higher.
    for (const start of [STANDS_M, near]) {
      const surface = this.below({ ...place, heightM: place.heightM + start });
      if (surface && place.heightM - surface.heightM <= near) return place.heightM - surface.heightM;
    }
    return null;
  }

  /** The surface at a position on the page. At a wall, it is the surface at the foot of the wall. */
  private ground(x: number, y: number): GeoPoint | null {
    const { view } = this.state;
    const look = (atY: number): GeoPoint | null => {
      const ray = this.scene.rayAt(x, atY);
      return ray && this.scene.cityAlong(view, ray);
    };
    const point = look(y);
    if (!point) return null;
    const higher = look(y - WALL_STEP_PX);
    const isWall = higher && higher.heightM - point.heightM > WALL_SLOPE * levelDistanceM(point, higher);
    if (!isWall) return point;
    const { northM, eastM } = levelStep(point, view);
    const part = FROM_WALL_M / Math.max(FROM_WALL_M, Math.hypot(northM, eastM));
    const foot = this.below(moveBy(point, northM * part, eastM * part));
    return foot && point.heightM - foot.heightM > WALL_HEIGHT_M ? foot : point;
  }
}
