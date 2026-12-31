import { cameraAt, projectObject } from "../core/camera.ts";
import { allDefinitions, definitionFor } from "../core/catalog.ts";
import { aboveSeaLevelM, distanceM, type GeoPoint } from "../core/geo.ts";
import type { CameraKey } from "../core/model.ts";
import { describeMotion, describeSupport, placementAt } from "../core/motion.ts";
import { metersPerSecondToMph, metersToFeet } from "../core/units.ts";
import type { Scene } from "../scene/scene.ts";
import type { AppState } from "../state.ts";
import { button, h } from "./dom.ts";

const FAST_CAMERA_MPH = 80;
const STILL_M = 0.05;
const signed = (value: number): string => `${value >= 0 ? "+" : ""}${value.toFixed(0)}`;

const sameView = (a: CameraKey, b: CameraKey): boolean =>
  (["lat", "lon", "heightM", "heading", "pitch", "lensMm"] as const).every(
    (key) => Math.abs(a[key] - b[key]) < 1e-7,
  );

export function readout(state: AppState, surfaceHeight: Scene["surfaceHeight"]): string[] {
  const { shot, view, t } = state;
  const lines = [
    `${shot?.id ?? "No shot"} · ${view.lensMm.toFixed(0)} mm`,
    `${view.lat.toFixed(6)}, ${view.lon.toFixed(6)}`,
    `${metersToFeet(aboveSeaLevelM(view)).toFixed(0)} ft above sea · heading ${view.heading.toFixed(1)}° · pitch ${view.pitch.toFixed(1)}°`,
  ];
  if (!shot) return lines;
  if (!sameView(view, cameraAt(shot, t))) lines.push("The view is not the saved camera");
  const travel = (name: string, a: GeoPoint, b: GeoPoint, limit = Infinity): void => {
    const meters = distanceM(a, b);
    if (meters < STILL_M) return;
    const mph = metersPerSecondToMph(meters / shot.clipSeconds);
    const warning = mph > limit ? "⚠ " : "";
    lines.push(
      `${warning}${name}: ${meters.toFixed(0)} m · ${mph.toFixed(1)} mph · height ${signed(metersToFeet(b.heightM - a.heightM))} ft`,
    );
  };
  if (shot.cameraEnd) travel("Camera", shot.cameraStart, shot.cameraEnd, FAST_CAMERA_MPH);
  const definitions = allDefinitions(state.project);
  for (const object of shot.objects) {
    const { definition } = definitionFor(object, definitions);
    const place = placementAt(object, t, shot.clipSeconds, definition.terminalMps);
    const notes = describeMotion(object, definition, shot.clipSeconds);
    // The surface search draws the scene one more time, so it does not run during playback.
    if (definition.placement === "ground" && object.motion === "steady" && !state.playing) {
      const surface = object.id === state.objectId ? surfaceHeight(place) : undefined;
      if (surface !== undefined) notes.push(describeSupport(place.heightM, surface));
    }
    for (const { text, warning } of notes) lines.push(`${warning ? "⚠ " : ""}${object.label}: ${text}`);
    const p = projectObject(view, place, object.sizeM);
    lines.push(
      p
        ? `${object.label}: x ${p.xPercent.toFixed(0)} % · y ${p.yPercent.toFixed(0)} % · ${p.widthPercent.toFixed(1)} % × ${p.heightPercent.toFixed(1)} % · ${p.distanceM.toFixed(0)} m`
        : `${object.label}: behind the camera`,
    );
  }
  return lines;
}

export function buildOverlay(stage: HTMLElement, state: AppState, scene: Scene): () => void {
  const { tiles } = scene;
  const text = h("pre", { className: "readout" });
  const tileText = h("p", { className: "tiles" });
  tileText.setAttribute("role", "status");
  const play = button("Play", "Play the shot", () => (state.playing ? state.stop() : state.play()));
  const scrub = h("input", { type: "range", min: "0", max: "1", step: "0.005", ariaLabel: "Time" });
  scrub.addEventListener("input", () => {
    state.stop();
    state.setTime(scrub.valueAsNumber);
  });
  const time = h("output");
  const timeline = h("div", { className: "timeline" }, play, scrub, time);
  const hint = h("p", {
    className: "hint",
    textContent:
      "WASD move · Q/E down, up · drag look · right-drag or scroll move · Shift+scroll height · Shift fast",
  });
  stage.append(h("div", { className: "panel" }, text, tileText), hint);
  stage.after(timeline);
  return () => {
    const { shot, t } = state;
    text.textContent = readout(state, (place) => scene.surfaceHeight(place)).join("\n");
    tileText.className = `tiles ${tiles.error ? "bad" : tiles.ready ? "good" : "busy"}`;
    tileText.textContent =
      tiles.error ||
      (tiles.ready ? "City loaded" : `City loads… ${tiles.pending}`) +
        (tiles.failed ? ` · ${tiles.failed} tiles failed` : "") +
        (state.placing ? " · Click in the scene to place the object" : "");
    timeline.hidden = !shot?.cameraEnd && !shot?.objects.some((o) => o.end);
    play.textContent = state.playing ? "Pause" : "Play";
    scrub.value = `${t}`;
    const seconds = shot?.clipSeconds ?? 0;
    time.textContent = `${(t * seconds).toFixed(1)} / ${seconds.toFixed(1)} s`;
  };
}
