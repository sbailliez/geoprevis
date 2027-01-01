import { normalizeDegrees } from "../core/angles.ts";
import { sameView } from "../core/camera.ts";
import { FRAME_FORMATS, FRAMES, frameOf, setFrame } from "../core/frame.ts";
import { aboveSeaLevelM, seaLevelM } from "../core/geo.ts";
import { CLIP_SECONDS, LENSES_MM } from "../core/model.ts";
import { feetToMeters, metersToFeet } from "../core/units.ts";
import type { AppState, Slot } from "../state.ts";
import { button, choiceField, h, numberField, section } from "./dom.ts";
import type { Page } from "./sidebar.ts";

export function cameraPanel(state: AppState): Page {
  const cards = [momentCard(state, "start", "A", "Start"), momentCard(state, "end", "B", "End")];
  const height = numberField(
    "Height",
    { min: 3, max: 1600, step: 1, unit: "ft", name: "Camera height, ft above sea" },
    (feet) => state.setView({ heightM: seaLevelM(state.view) + feetToMeters(feet) }),
  );
  const heading = numberField(
    "Heading",
    { min: 0, max: 359, step: 1, digits: 1, unit: "°", name: "Camera heading, 0 = north" },
    (value) => state.setView({ heading: normalizeDegrees(value) }),
  );
  const pitch = numberField(
    "Tilt",
    { min: -89, max: 89, step: 1, digits: 1, unit: "°", name: "Camera tilt, 0 = horizon" },
    (value) => state.setView({ pitch: Math.min(89, Math.max(-89, value)) }),
  );
  const lens = choiceField("Lens", LENSES_MM, "mm", (mm) =>
    state.setView({ lensMm: Math.min(1200, Math.max(4, mm)) }),
  );
  const clip = choiceField("Length", CLIP_SECONDS, "s", (seconds) =>
    state.editShot((shot) => {
      shot.clipSeconds = Math.min(600, seconds);
    }),
  );
  const formats = FRAME_FORMATS.map((format) => {
    const { widthPx, heightPx } = FRAMES[format];
    const item = button(format, `Frame ${format} for all shots, ${widthPx} × ${heightPx} pixels`, () => {
      if (format !== frameOf(state.project)) state.edit((project) => setFrame(project, format));
    });
    return { format, item };
  });
  const frame = h(
    "div",
    { className: "field" },
    h("span", { textContent: "Frame" }),
    h("div", { className: "segments" }, ...formats.map((f) => f.item)),
    h("small", { textContent: "all shots" }),
  );
  return {
    element: h(
      "div",
      {},
      section(
        "Start and end",
        h("div", { className: "moments" }, ...cards.map((c) => c.element)),
        clip.element,
      ),
      section("Camera", height.element, heading.element, pitch.element, lens.element, frame),
    ),
    update() {
      const { view, shot } = state;
      for (const card of cards) card.update();
      height.show(metersToFeet(aboveSeaLevelM(view)));
      heading.show(view.heading);
      pitch.show(view.pitch);
      lens.show(view.lensMm);
      clip.show(shot?.clipSeconds);
      for (const { format, item } of formats) item.ariaPressed = `${format === frameOf(state.project)}`;
    },
  };
}

/** The start or the end of the shot. Its actions are inside it, so that you cannot mix A and B. */
function momentCard(state: AppState, slot: Slot, letter: string, name: string): Page {
  const status = h("small");
  const go = h(
    "button",
    {
      type: "button",
      className: "go",
      title: `Show ${letter} and change the objects at ${letter}`,
      onclick: () => state.goTo(slot),
    },
    h("b", { textContent: letter }),
    h("span", { textContent: name }),
    status,
  );
  go.ariaLabel = `Go to ${letter}`;
  const save = button("Save view", `Save the view on the screen as camera ${letter}`, () =>
    state.saveView(slot),
  );
  save.ariaLabel = `Save view to ${letter}`;
  const remove = button("Remove", "Remove camera B. The camera then stays at A", () => {
    state.goTo("start");
    state.editShot((shot) => {
      delete shot.cameraEnd;
    });
  });
  remove.ariaLabel = "Remove camera B";
  const element = h(
    "div",
    { className: "moment" },
    go,
    h("div", { className: "row" }, save, ...(slot === "end" ? [remove] : [])),
  );
  return {
    element,
    update() {
      const { shot, view } = state;
      const camera = slot === "end" ? shot?.cameraEnd : shot?.cameraStart;
      const shown = camera !== undefined && sameView(view, camera);
      const active = state.slot === slot && state.point === undefined;
      // Between A and B the view is different from both cameras, but you did not change it.
      const changed =
        active && !shown && !state.playing && !state.flying && state.t === (slot === "end" ? 1 : 0);
      status.textContent = !camera ? "No camera" : shown ? "On screen" : changed ? "View changed" : "Saved";
      status.className = camera && changed ? "busy" : "";
      go.disabled = !shot;
      go.ariaPressed = `${active}`;
      element.classList.toggle("active", active);
      save.disabled = !shot || shown;
      save.classList.toggle("primary", changed);
      remove.hidden = !camera;
    },
  };
}
