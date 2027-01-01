import { clamp } from "./core/angles.ts";
import { cameraAt, sameView } from "./core/camera.ts";
import { reshape } from "./core/editPath.ts";
import type { GeoPoint } from "./core/geo.ts";
import type { CameraKey, PlacedObject, Placement, Project, Shot } from "./core/model.ts";
import { pointTime } from "./core/motion.ts";

export type Slot = "start" | "end";
export type Detail = "draft" | "medium" | "fine";

const FALLBACK_VIEW: CameraKey = {
  lat: 40.7052,
  lon: -74.0162,
  heightM: 107,
  heading: 185,
  pitch: -18,
  lensMm: 24,
};
const FLY_MS = 600;
const UNDO_STEPS = 100;
/** Changes that follow each other faster than this are one undo step, as when you drag a slider. */
const ONE_STEP_MS = 400;

/** The state of the page. Each change calls the listeners one time in the next frame. */
export class AppState {
  project: Project;
  shotId: string | undefined;
  objectId: string | undefined;
  slot: Slot = "start";
  /** The selected point between A and B, from 0. Without it, the position fields change A or B. */
  point: number | undefined;
  /** Position on the timeline, from 0 to 1. */
  t = 0;
  playing = false;
  /** The camera is on its way to a shot. */
  flying = false;
  /** The camera on the screen. It changes a shot only when you set A or B. */
  view: CameraKey = FALLBACK_VIEW;
  detail: Detail = "draft";
  showAllPaths = false;
  /** The object type that the next click puts in the scene. */
  placing: string | undefined;
  /** It goes up with each change of the project, the shot or the selection. */
  version = 0;

  private past: Project[] = [];
  private future: Project[] = [];
  private lastEdit = Number.NEGATIVE_INFINITY;
  private listeners: (() => void)[] = [];
  private projectListeners: ((project: Project) => void)[] = [];
  private scheduled = false;
  private motion = 0;

  constructor(project: Project) {
    this.project = project;
    const first = project.shots[0];
    if (first) {
      this.shotId = first.id;
      this.view = first.cameraStart;
      this.objectId = first.objects[0]?.id;
    }
  }

  get shot(): Shot | undefined {
    return this.project.shots.find((s) => s.id === this.shotId);
  }

  get object(): PlacedObject | undefined {
    return this.shot?.objects.find((o) => o.id === this.objectId);
  }

  /** The position that the fields show and change: the selected point, B or A. Only A and B have a direction. */
  get place(): (GeoPoint & Partial<Placement>) | undefined {
    const { object, point } = this;
    if (point !== undefined) return object?.via?.[point];
    return this.slot === "end" && object?.end ? object.end : object?.start;
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  onProjectChange(listener: (project: Project) => void): void {
    this.projectListeners.push(listener);
  }

  notify(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      for (const listener of this.listeners) listener();
    });
  }

  /** Changes a copy of the project, then replaces the project. All saved changes go through here. */
  edit(change: (project: Project) => void): void {
    const next = structuredClone(this.project);
    change(next);
    const now = performance.now();
    if (now - this.lastEdit > ONE_STEP_MS || !this.past.length)
      this.past = [...this.past, this.project].slice(-UNDO_STEPS);
    this.lastEdit = now;
    this.future = [];
    this.replace(next);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.project);
    this.travel(previous);
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.project);
    this.travel(next);
  }

  /** Shows a project that another program saved. Undo takes its change back. */
  load(project: Project): void {
    const previous = this.shot;
    const objectIds = new Set(previous?.objects.map((o) => o.id));
    this.past = [...this.past, this.project].slice(-UNDO_STEPS);
    this.future = [];
    this.travel(project, false);
    const { shot } = this;
    if (!shot || shot.id !== previous?.id) return;
    if (!sameView(shot.cameraStart, previous.cameraStart)) this.selectShot(shot.id);
    const added = shot.objects.find((o) => !objectIds.has(o.id));
    if (added) this.select({ objectId: added.id });
  }

  private travel(project: Project, save = true): void {
    this.stop();
    this.lastEdit = Number.NEGATIVE_INFINITY;
    const before = new Map(this.project.shots.map((s) => [s.id, JSON.stringify(s)]));
    const changed = project.shots.find((s) => before.get(s.id) !== JSON.stringify(s));
    this.replace(project, save);
    // Show the shot that changes. The current shot or object can be absent in this project.
    const next = changed?.id ?? this.shot?.id ?? project.shots[0]?.id;
    if (next && next !== this.shotId) this.selectShot(next);
    else if (!next) this.shotId = undefined;
    if (!this.object) this.objectId = this.shot?.objects[0]?.id;
  }

  private replace(project: Project, save = true): void {
    this.project = project;
    if (this.point !== undefined && !this.object?.via?.[this.point]) this.point = undefined;
    this.version += 1;
    if (save) for (const listener of this.projectListeners) listener(project);
    this.notify();
  }

  editShot(change: (shot: Shot) => void): void {
    this.edit((project) => {
      const shot = project.shots.find((s) => s.id === this.shotId);
      if (shot) change(shot);
    });
  }

  editObject(change: (object: PlacedObject) => void): void {
    this.editShot((shot) => {
      const object = shot.objects.find((o) => o.id === this.objectId);
      if (object) change(object);
    });
  }

  /** Changes the selected point, B or A. An object that goes through points turns with its path. */
  editPlace(update: <T extends GeoPoint>(place: T) => T): void {
    const { point, slot } = this;
    this.editObject((object) =>
      reshape(object, (o) => {
        const old = point === undefined ? undefined : o.via?.[point];
        if (point !== undefined) {
          if (old) o.via = o.via?.with(point, update(old));
        } else if (slot === "end" && o.end) o.end = update(o.end);
        else o.start = update(o.start);
      }),
    );
    if (point === undefined || !this.object) return;
    // The object stays on its point. The camera does not move, because you can look from a different place.
    this.stop();
    this.t = pointTime(this.object, point);
  }

  /** Selects a point between A and B, and shows the moment when the object is there. */
  selectPoint(point: number): void {
    if (!this.object?.via?.[point]) return;
    this.stop();
    this.point = point;
    this.version += 1;
    this.setTime(pointTime(this.object, point));
  }

  select(change: Partial<Pick<AppState, "objectId" | "slot" | "placing" | "detail" | "showAllPaths">>): void {
    Object.assign(this, change);
    if ("objectId" in change || "slot" in change) this.point = undefined;
    this.version += 1;
    this.notify();
  }

  selectShot(id: string): void {
    this.stop();
    this.shotId = id;
    this.objectId = this.shot?.objects[0]?.id;
    this.slot = "start";
    this.point = undefined;
    this.placing = undefined;
    this.t = 0;
    this.version += 1;
    if (this.shot) this.flyTo(this.shot.cameraStart);
    this.notify();
  }

  /** Changes the screen camera and stops a flight or a playback. */
  setView(change: Partial<CameraKey>): void {
    this.stop();
    this.view = { ...this.view, ...change };
    this.notify();
  }

  /** Saves the view on the screen as the start or the end camera. */
  saveView(slot: Slot): void {
    this.stop();
    this.slot = slot;
    this.point = undefined;
    this.t = slot === "end" ? 1 : 0;
    this.editShot((shot) => {
      if (slot === "end") shot.cameraEnd = this.view;
      else shot.cameraStart = this.view;
    });
  }

  setTime(t: number): void {
    this.t = clamp(t, 0, 1);
    if (this.shot?.cameraEnd) this.view = cameraAt(this.shot, this.t);
    this.notify();
  }

  /** Shows the start or the end. The position fields of the object then change that moment. */
  goTo(slot: Slot): void {
    this.stop();
    this.slot = slot;
    this.point = undefined;
    this.version += 1;
    this.setTime(slot === "end" ? 1 : 0);
    if (slot === "start" && this.shot) this.view = this.shot.cameraStart;
  }

  play(): void {
    const { shot } = this;
    if (!shot) return;
    this.stop();
    const from = this.t >= 0.99 ? 0 : this.t;
    this.playing = true;
    this.animate(shot.clipSeconds * 1000 * (1 - from), (fraction) =>
      this.setTime(from + (1 - from) * fraction),
    );
  }

  stop(): void {
    this.motion += 1;
    if (this.playing || this.flying) {
      this.playing = false;
      this.flying = false;
      this.notify();
    }
  }

  private flyTo(target: CameraKey): void {
    const cameraStart = this.view;
    this.flying = true;
    this.animate(FLY_MS, (fraction) => {
      this.view = cameraAt({ cameraStart, cameraEnd: target }, fraction ** 2 * (3 - 2 * fraction));
      this.notify();
    });
  }

  private animate(durationMs: number, step: (fraction: number) => void): void {
    const motion = ++this.motion;
    const begin = performance.now();
    const frame = (now: number): void => {
      if (motion !== this.motion) return;
      const fraction = clamp((now - begin) / durationMs, 0, 1);
      step(fraction);
      if (fraction < 1) requestAnimationFrame(frame);
      else this.stop();
    };
    requestAnimationFrame(frame);
  }
}
