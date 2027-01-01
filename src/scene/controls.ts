import { clamp, normalizeDegrees, toRadians } from "../core/angles.ts";
import { moveBy, seaLevelM } from "../core/geo.ts";
import type { CameraKey } from "../core/model.ts";
import type { ObjectDrag } from "../dragging.ts";
import type { AppState } from "../state.ts";

const MOVE_M_PER_S = 60;
const RISE_M_PER_S = 30;
const TURN_DEG_PER_S = 40;
const FAST = 5;
const FAST_TURN = 2.5;
const LOWEST_ABOVE_SEA_M = 1;
const MAX_PITCH = 89;

const KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

export interface Motion {
  forwardM?: number;
  rightM?: number;
  upM?: number;
  turn?: number;
  tilt?: number;
}

/** Moves the camera. A move forward keeps the height, and the camera stays above the water. */
export function moveCamera(view: CameraKey, motion: Motion): CameraKey {
  const { forwardM = 0, rightM = 0, upM = 0, turn = 0, tilt = 0 } = motion;
  const heading = toRadians(view.heading);
  const moved = moveBy(
    view,
    forwardM * Math.cos(heading) - rightM * Math.sin(heading),
    forwardM * Math.sin(heading) + rightM * Math.cos(heading),
  );
  return {
    ...moved,
    heightM: Math.max(seaLevelM(moved) + LOWEST_ABOVE_SEA_M, moved.heightM + upM),
    heading: normalizeDegrees(view.heading + turn),
    pitch: clamp(view.pitch + tilt, -MAX_PITCH, MAX_PITCH),
  };
}

/** The motion of the pressed keys. It depends on the time, not on the number of frames. */
export function keyMotion(keys: ReadonlySet<string>, seconds: number, fast: boolean): Motion {
  const axis = (plus: string, minus: string): number => Number(keys.has(plus)) - Number(keys.has(minus));
  const move = seconds * (fast ? FAST : 1);
  const turn = seconds * TURN_DEG_PER_S * (fast ? FAST_TURN : 1);
  return {
    forwardM: axis("KeyW", "KeyS") * MOVE_M_PER_S * move,
    rightM: axis("KeyD", "KeyA") * MOVE_M_PER_S * move,
    upM: axis("KeyE", "KeyQ") * RISE_M_PER_S * move,
    turn: axis("ArrowRight", "ArrowLeft") * turn,
    tilt: axis("ArrowUp", "ArrowDown") * turn,
  };
}

export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.matches("textarea, select, input:not([type=range])") || target.isContentEditable);

export function attachControls(
  canvas: HTMLElement,
  state: AppState,
  objects: ObjectDrag,
  onPlace: (x: number, y: number) => void,
): void {
  const move = (motion: Motion): void => state.setView(moveCamera(state.view, motion));

  /** ended = Escape stopped the move of an object, but the button is still down. */
  let drag: "look" | "pan" | "object" | "ended" | undefined;
  let pointerId = -1;

  const keys = new Set<string>();
  let fast = false;
  let last = 0;
  const step = (now: number): void => {
    if (!keys.size) return;
    // During the move of an object, the camera stays.
    if (drag !== "object") move(keyMotion(keys, Math.min(0.1, (now - last) / 1000), fast));
    last = now;
    requestAnimationFrame(step);
  };
  window.addEventListener("keydown", (event) => {
    fast = event.shiftKey;
    if (!KEYS.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTextField(event.target)) return;
    // The arrow keys belong to a slider that has the focus.
    if (event.code.startsWith("Arrow") && event.target instanceof HTMLInputElement) return;
    event.preventDefault();
    if (!keys.size) {
      last = performance.now();
      requestAnimationFrame(step);
    }
    keys.add(event.code);
  });
  window.addEventListener("keyup", (event) => {
    fast = event.shiftKey;
    // macOS sends no keyup for a letter while the Command key is down.
    if (event.key === "Meta") keys.clear();
    keys.delete(event.code);
  });
  window.addEventListener("blur", () => keys.clear());

  // Each search for an object or a surface draws the scene, so there is only one in each frame.
  let pointer: PointerEvent | undefined;
  const follow = (): void => {
    const event = pointer;
    pointer = undefined;
    if (!event) return;
    const { clientX: x, clientY: y } = event;
    if (drag === "object") {
      objects.move(x, y, event.shiftKey);
      canvas.style.cursor = objects.blocked ? "not-allowed" : "grabbing";
    } else if (!drag) {
      const action = state.placing || event.altKey ? undefined : objects.hover(x, y);
      canvas.style.cursor = action === "move" ? "grab" : action === "select" ? "pointer" : "";
    }
  };
  const followSoon = (event: PointerEvent): void => {
    if (!pointer) requestAnimationFrame(follow);
    pointer = event;
  };
  const finish = (keep: boolean): void => {
    if (drag === "object") {
      if (keep) objects.drop();
      else objects.cancel();
    }
    drag = undefined;
    canvas.style.cursor = "";
  };

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    // A second finger does not change the drag of the first one.
    if (drag) return;
    (document.activeElement as HTMLElement | null)?.blur();
    const main = event.button === 0 && !event.altKey;
    if (main && state.placing) {
      onPlace(event.clientX, event.clientY);
      return;
    }
    if (!main) drag = "pan";
    else drag = objects.start(event.clientX, event.clientY) ? "object" : "look";
    pointerId = event.pointerId;
    canvas.style.cursor = drag === "object" ? "grabbing" : "";
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag && event.pointerId !== pointerId) return;
    if (drag === "look") move({ turn: event.movementX * 0.25, tilt: -event.movementY * 0.2 });
    else if (drag === "pan") move({ forwardM: event.movementY * 0.45, rightM: -event.movementX * 0.45 });
    else followSoon(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(type, (event) => {
      if (!drag || event.pointerId !== pointerId) return;
      if (type === "pointerup") {
        pointer = event;
        follow();
      }
      finish(type === "pointerup");
    });
  }
  // This listener comes before the listeners of the panel, which also use Escape.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || drag !== "object") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      objects.cancel();
      drag = "ended";
      canvas.style.cursor = "";
    },
    { capture: true },
  );
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (drag === "object") return;
      // Some systems change Shift + wheel to a horizontal scroll.
      if (event.shiftKey) move({ upM: -(event.deltaY || event.deltaX) * 0.08 });
      else {
        move({
          forwardM: clamp(-event.deltaY * 0.18, -35, 35),
          rightM: clamp(event.deltaX * 0.18, -35, 35),
        });
      }
    },
    { passive: false },
  );
}
