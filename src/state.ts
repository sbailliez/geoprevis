import { clamp } from "./core/angles.ts";
import { cameraAt } from "./core/camera.ts";
import type { CameraKey, PlacedObject, Project, Shot } from "./core/model.ts";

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

/** The state of the page. Each change calls the listeners one time in the next frame. */
export class AppState {
  project: Project;
  shotId: string | undefined;
  objectId: string | undefined;
  slot: Slot = "start";
  /** Position on the timeline, from 0 to 1. */
  t = 0;
  playing = false;
  /** The camera on the screen. It changes a shot only when you set A or B. */
  view: CameraKey = FALLBACK_VIEW;
  detail: Detail = "draft";
  showAllPaths = false;
  /** The object type that the next click puts in the scene. */
  placing: string | undefined;
  /** It goes up with each change of the project, the shot or the selection. */
  version = 0;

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
    this.project = next;
    this.version += 1;
    for (const listener of this.projectListeners) listener(next);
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

  select(change: Partial<Pick<AppState, "objectId" | "slot" | "placing" | "detail" | "showAllPaths">>): void {
    Object.assign(this, change);
    this.version += 1;
    this.notify();
  }

  selectShot(id: string): void {
    this.stop();
    this.shotId = id;
    this.objectId = this.shot?.objects[0]?.id;
    this.slot = "start";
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

  setTime(t: number): void {
    this.t = clamp(t, 0, 1);
    if (this.shot?.cameraEnd) this.view = cameraAt(this.shot, this.t);
    this.notify();
  }

  goTo(slot: Slot): void {
    this.stop();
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
    if (this.playing) {
      this.playing = false;
      this.notify();
    }
  }

  private flyTo(target: CameraKey): void {
    const cameraStart = this.view;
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
