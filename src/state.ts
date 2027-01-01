import { clamp } from "./core/angles.ts";
import { cameraAt, sameView } from "./core/camera.ts";
import { reshape } from "./core/editPath.ts";
import type { GeoPoint } from "./core/geo.ts";
import type { CameraKey, PlacedObject, Placement, Project, Shot } from "./core/model.ts";
import { pointTime } from "./core/motion.ts";
import { copyShot, moveShot, removeShot, renamedShot, renameShot, sortShots } from "./core/shotList.ts";

export type Slot = "start" | "end";
export type Detail = "draft" | "medium" | "fine";
/** An earlier or a later project, with the shot that was selected. */
interface Step {
  project: Project;
  shotId: string | undefined;
}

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
const SAME_TIME = 1e-6;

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
  /** The fields that change the selected shot. While they are open, `load` keeps their shot or closes them. */
  shotFields = { open: (): boolean => false, close: (_id: string): void => {} };
  /** The object type that the next click puts in the scene. */
  placing: string | undefined;
  /** It goes up with each change of the project, the shot or the selection. */
  version = 0;

  private past: Step[] = [];
  private future: Step[] = [];
  /** The project and the time before a drag that is not complete. */
  private held: { project: Project; t: number } | undefined;
  private lastEdit = Number.NEGATIVE_INFINITY;
  private listeners: (() => void)[] = [];
  private projectListeners: ((project: Project) => void)[] = [];
  private scheduled = false;
  private motion = 0;
  private flightTarget: CameraKey | undefined;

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
    // Each change in a drag starts from the project before it. Thus only the last place has an effect.
    const next = structuredClone(this.held?.project ?? this.project);
    change(next);
    if (this.held) {
      this.replace(next, false);
      return;
    }
    const now = performance.now();
    if (now - this.lastEdit > ONE_STEP_MS || !this.past.length)
      this.past = [...this.past, this.step].slice(-UNDO_STEPS);
    this.lastEdit = now;
    this.future = [];
    this.replace(next);
  }

  get holding(): boolean {
    return this.held !== undefined;
  }

  /** Starts a drag. Until `release`, the changes are only on the screen. They are one undo step and one save. */
  hold(): void {
    this.held ??= { project: this.project, t: this.t };
  }

  /** Ends a drag. It keeps the changes, or puts the project back. */
  release(keep: boolean): void {
    const { held, project } = this;
    this.held = undefined;
    if (!held || held.project === project) return;
    if (!keep) {
      this.t = held.t;
      this.replace(held.project, false);
      return;
    }
    this.past = [...this.past, { project: held.project, shotId: this.shotId }].slice(-UNDO_STEPS);
    this.future = [];
    this.lastEdit = Number.NEGATIVE_INFINITY;
    this.replace(project);
  }

  private get step(): Step {
    return { project: this.project, shotId: this.shotId };
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    if (this.held) {
      this.release(false);
      return;
    }
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.step);
    this.travel(previous);
  }

  redo(): void {
    if (this.held) return;
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.step);
    this.travel(next);
  }

  /** Shows a project that another program saved. Undo takes its change back. */
  load(project: Project): void {
    this.release(false);
    const previous = this.shot;
    const objectIds = new Set(previous?.objects.map((o) => o.id));
    this.past = [...this.past, this.step].slice(-UNDO_STEPS);
    this.future = [];
    // If the shot is not there, the next one is the best choice.
    const at = this.project.shots.findIndex((s) => s.id === this.shotId);
    const open = previous && this.shotFields.open();
    const target = this.flying ? this.flightTarget : undefined;
    const keep = !open
      ? undefined
      : project.shots.some((s) => s.id === previous.id)
        ? previous.id
        : renamedShot(this.project.shots, project.shots, previous.id);
    this.travel({ project, shotId: (project.shots[at] ?? project.shots.at(-1))?.id }, false, keep);
    if (open && !keep) this.shotFields.close(previous.id);
    const { shot } = this;
    // The new project stopped the flight. Without this, the camera stays in the middle.
    if (target && shot && !this.flying && shot.id === (keep ?? previous?.id)) this.flyTo(target);
    if (!shot || shot.id !== previous?.id) return;
    if (!sameView(shot.cameraStart, previous.cameraStart)) this.selectShot(shot.id);
    const added = shot.objects.find((o) => !objectIds.has(o.id));
    if (added) this.select({ objectId: added.id });
  }

  private travel({ project, shotId }: Step, save = true, keep?: string): void {
    this.stop();
    this.lastEdit = Number.NEGATIVE_INFINITY;
    const { shot, onPoint } = this;
    const before = new Map(this.project.shots.map((s) => [s.id, JSON.stringify(s)]));
    const changed = project.shots.find((s) => before.get(s.id) !== JSON.stringify(s));
    const newId = shot && renamedShot(this.project.shots, project.shots, shot.id);
    const renamed = project.shots.find((s) => s.id === newId);
    this.replace(project, save);
    // A new number is the same shot, so the camera does not move.
    if (
      shot &&
      renamed &&
      renamed.id === (keep ?? changed?.id) &&
      sameView(renamed.cameraStart, shot.cameraStart)
    )
      this.shotId = renamed.id;
    // Show the shot that changes. The current shot or object can be absent in this project.
    const next = keep ?? changed?.id ?? this.shot?.id ?? shotId;
    if (next !== this.shotId) this.selectShot(next);
    if (!this.object) this.objectId = this.shot?.objects[0]?.id;
    // The point comes back at a different time, and the object stays on it.
    if (onPoint && this.object && this.point !== undefined) this.t = pointTime(this.object, this.point);
  }

  private get onPoint(): boolean {
    const { object, point, t } = this;
    return object !== undefined && point !== undefined && Math.abs(pointTime(object, point) - t) < SAME_TIME;
  }

  private replace(project: Project, save = true): void {
    this.project = project;
    if (this.point !== undefined && !this.object?.via?.[this.point]) this.point = undefined;
    this.version += 1;
    if (save) for (const listener of this.projectListeners) listener(project);
    this.notify();
  }

  /** Changes the list of shots. It is always one undo step, also when it follows a different change quickly. */
  private editList(change: (project: Project) => void): void {
    this.lastEdit = Number.NEGATIVE_INFINITY;
    this.edit(change);
    this.lastEdit = Number.NEGATIVE_INFINITY;
  }

  /** Gives a shot a new number. It throws an error if the number is not correct. */
  renameShot(id: string, newId: string): void {
    this.editList((project) => renameShot(project, id, newId));
    if (this.shotId === id) this.shotId = newId;
  }

  copyShot(id: string): void {
    let copy = id;
    this.editList((project) => {
      copy = copyShot(project, id).id;
    });
    this.selectShot(copy);
  }

  moveShot(id: string, position: number): void {
    this.editList((project) => moveShot(project, id, position));
  }

  sortShots(): void {
    this.editList(sortShots);
  }

  /** Removes a shot and selects the one that takes its place. Undo brings the shot back. */
  removeShot(id: string): void {
    let next: string | undefined;
    this.editList((project) => {
      next = removeShot(project, id);
    });
    if (this.shotId === id) this.selectShot(next);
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

  select(
    change: Partial<Pick<AppState, "objectId" | "slot" | "point" | "placing" | "detail" | "showAllPaths">>,
  ): void {
    Object.assign(this, change);
    if (!("point" in change) && ("objectId" in change || "slot" in change)) this.point = undefined;
    this.version += 1;
    this.notify();
  }

  selectShot(id: string | undefined): void {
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

  /** Moves the screen camera to a view. It changes no shot. */
  flyTo(target: CameraKey): void {
    const cameraStart = this.view;
    this.flying = true;
    this.flightTarget = target;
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
