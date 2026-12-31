import { normalizeDegrees } from "../core/angles.ts";
import { allDefinitions, definitionFor, describeType, searchDefinitions } from "../core/catalog.ts";
import { aboveSeaLevelM, moveBy, seaLevelM } from "../core/geo.ts";
import { CLIP_SECONDS, Id, LENSES_MM, type Placement } from "../core/model.ts";
import { feetToMeters, metersToFeet } from "../core/units.ts";
import type { Saver } from "../saver.ts";
import type { AppState, Detail, Slot } from "../state.ts";
import { button, h, numberField, section } from "./dom.ts";

const SLOTS: [Slot, string][] = [
  ["start", "A"],
  ["end", "B"],
];
const MOTION_HELP = {
  steady: "Constant speed from A to B",
  fall: "Fall from rest at A to the height of B",
  arc: "Jump or throw from A to B in the time of the clip",
} as const;
const SAVE_TEXT = {
  saved: "Saved",
  saving: "Saving…",
  waiting: "Saving…",
  failed: "Not saved",
  conflict: "Not saved",
} as const;

type SurfaceHeight = (place: Placement) => number | undefined;

export function buildSidebar(
  root: HTMLElement,
  state: AppState,
  saver: Saver,
  surfaceHeight: SurfaceHeight,
): () => void {
  const updates = [
    header(root, state, saver),
    shotList(root, state),
    cameraPanel(root, state),
    objectPanel(root, state, surfaceHeight),
    viewPanel(root, state),
  ];
  return () => {
    for (const update of updates) update();
  };
}

function header(root: HTMLElement, state: AppState, saver: Saver): () => void {
  const status = h("output", { className: "save" });
  root.append(h("header", {}, h("h1", { textContent: state.project.name }), status));
  return () => {
    status.textContent = [SAVE_TEXT[saver.status], saver.message].filter(Boolean).join(": ");
    status.classList.toggle("bad", saver.status === "failed" || saver.status === "conflict");
  };
}

function shotList(root: HTMLElement, state: AppState): () => void {
  const list = h("ol", { className: "shots" });
  const add = button("+ New shot", "Make a shot from the present view", () => {
    const id = prompt("Name of the new shot (letters, digits, _ and -):")?.trim();
    if (!id) return;
    if (!Id.safeParse(id).success) return alert("Use only letters, digits, _ and -.");
    if (state.project.shots.some((s) => s.id === id))
      return alert(`Shot ${id} exists. Use a different name.`);
    const name = prompt("Short description:", id)?.trim() || id;
    const cameraStart = state.view;
    state.edit((p) => p.shots.push({ id, name, notes: "", clipSeconds: 4, cameraStart, objects: [] }));
    state.selectShot(id);
  });
  root.append(section("Shots", list, add));
  let drawn = -1;
  return () => {
    if (drawn === state.version) return;
    drawn = state.version;
    list.replaceChildren(
      ...state.project.shots.map((shot) => {
        const item = h(
          "button",
          {
            type: "button",
            title: [shot.name, shot.notes].filter(Boolean).join("\n"),
            onclick: () => state.selectShot(shot.id),
          },
          h("b", { textContent: shot.id }),
          h("span", { textContent: shot.name }),
        );
        if (shot.id === state.shotId) item.ariaCurrent = "true";
        return h("li", {}, item);
      }),
    );
  };
}

function cameraPanel(root: HTMLElement, state: AppState): () => void {
  const height = numberField("Height, ft above sea", { min: 3, max: 1600, step: 1 }, (feet) =>
    state.setView({ heightM: seaLevelM(state.view) + feetToMeters(feet) }),
  );
  const heading = numberField("Heading, °", { min: 0, max: 359, step: 1, digits: 1 }, (value) =>
    state.setView({ heading: normalizeDegrees(value) }),
  );
  const pitch = numberField("Pitch, °", { min: -89, max: 89, step: 1, digits: 1 }, (value) =>
    state.setView({ pitch: Math.min(89, Math.max(-89, value)) }),
  );
  const lenses = LENSES_MM.map((mm) => {
    const item = button(`${mm}`, `${mm} mm lens`, () => state.setView({ lensMm: mm }));
    return { mm, item };
  });
  const setA = button("Set A", "Save this view as the start camera", () => {
    state.stop();
    state.t = 0;
    state.editShot((shot) => {
      shot.cameraStart = state.view;
    });
  });
  const setB = button("Set B", "Save this view as the end camera", () => {
    state.stop();
    state.t = 1;
    state.editShot((shot) => {
      shot.cameraEnd = state.view;
    });
  });
  const goA = button("Go to A", "Show the start camera", () => state.goTo("start"));
  const goB = button("Go to B", "Show the end camera", () => state.goTo("end"));
  const clearB = button("Remove B", "Remove the end camera", () => {
    state.stop();
    state.t = 0;
    state.editShot((shot) => {
      delete shot.cameraEnd;
    });
  });
  const clips = CLIP_SECONDS.map((seconds) => ({
    seconds,
    item: button(`${seconds} s`, `Clip length of ${seconds} seconds`, () =>
      state.editShot((shot) => {
        shot.clipSeconds = seconds;
      }),
    ),
  }));
  root.append(
    section(
      "Camera",
      height.element,
      heading.element,
      pitch.element,
      h("div", { className: "row" }, h("span", { textContent: "Lens, mm" }), ...lenses.map((l) => l.item)),
      h("div", { className: "row" }, setA, setB, goA, goB, clearB),
      h("div", { className: "row" }, h("span", { textContent: "Clip" }), ...clips.map((c) => c.item)),
    ),
  );
  return () => {
    const { view, shot } = state;
    height.show(metersToFeet(aboveSeaLevelM(view)));
    heading.show(view.heading);
    pitch.show(view.pitch);
    for (const { mm, item } of lenses) item.ariaPressed = `${Math.abs(view.lensMm - mm) < 0.01}`;
    for (const { seconds, item } of clips) {
      item.ariaPressed = `${shot?.clipSeconds === seconds}`;
      item.disabled = !shot;
    }
    for (const item of [setA, setB, goA]) item.disabled = !shot;
    for (const item of [goB, clearB]) item.disabled = !shot?.cameraEnd;
  };
}

function objectPanel(root: HTMLElement, state: AppState, surfaceHeight: SurfaceHeight): () => void {
  const palette = h("div", { className: "palette" });
  const search = h("input", {
    type: "search",
    placeholder: "Find a type: bus, tanker, F-16…",
    ariaLabel: "Find an object type",
    oninput: () => drawPalette(),
  });
  const drawPalette = (): void => {
    const groups = new Map<string, HTMLElement[]>();
    for (const definition of searchDefinitions(allDefinitions(state.project).values(), search.value)) {
      const { id, name, category } = definition;
      const item = button(`+ ${name}`, describeType(definition), () =>
        state.select({ placing: state.placing === id ? undefined : id }),
      );
      item.ariaPressed = `${state.placing === id}`;
      item.disabled = !state.shot;
      groups.set(category, [...(groups.get(category) ?? []), item]);
    }
    palette.replaceChildren(
      ...(groups.size
        ? [...groups].flatMap(([category, items]) => [h("h3", { textContent: category }), ...items])
        : ["No type has this name"]),
    );
  };
  const list = h("ul", { className: "objects" });
  const slots = SLOTS.map(([slot, name]) => ({
    slot,
    item: button(`Position ${name}`, `Change the position at ${name}`, () => {
      if (slot === "end" && !state.object?.end) {
        state.editObject((object) => {
          object.end = { ...object.start };
        });
      }
      state.stop();
      state.select({ slot });
      state.setTime(slot === "end" ? 1 : 0);
    }),
  }));
  const current = (): Placement | undefined =>
    (state.slot === "end" ? state.object?.end : undefined) ?? state.object?.start;
  const change = (update: (place: Placement) => Placement): void =>
    state.editObject((object) => {
      if (state.slot === "end") object.end = update(object.end ?? object.start);
      else object.start = update(object.start);
    });
  const nudge = (label: string, northM: number, eastM: number) =>
    button(label, `Move the object ${label}`, () => change((place) => moveBy(place, northM, eastM)));
  const surfaceAt = (place: Placement): number | null => {
    const surface = surfaceHeight(place);
    if (surface !== undefined) return surface;
    alert("The city below the object is not on the screen. Point the camera at it, then try again.");
    return null;
  };
  const motions = (["steady", "fall", "arc"] as const).map((motion) => ({
    motion,
    item: button(motion, MOTION_HELP[motion], () => {
      const { object } = state;
      if (!object) return;
      let { end } = object;
      if (motion === "fall" && (!end || end.heightM >= object.start.heightM)) {
        const place = end ?? object.start;
        const surface = surfaceAt(place);
        if (surface === null) return;
        end = { ...place, heightM: surface };
      }
      state.editObject((o) => {
        o.motion = motion;
        if (end) o.end = end;
      });
    }),
  }));
  const height = numberField("Height, ft above sea", { min: 0, max: 1600, step: 1 }, (feet) =>
    change((place) => ({ ...place, heightM: seaLevelM(place) + feetToMeters(feet) })),
  );
  const yaw = numberField("Direction, °", { min: 0, max: 359, step: 1 }, (value) =>
    change((place) => ({ ...place, yaw: normalizeDegrees(value) })),
  );
  const editor = h(
    "div",
    {},
    h("div", { className: "row" }, ...slots.map((s) => s.item)),
    h(
      "div",
      { className: "row" },
      nudge("1 m N", 1, 0),
      nudge("1 m S", -1, 0),
      nudge("1 m E", 0, 1),
      nudge("1 m W", 0, -1),
    ),
    h(
      "div",
      { className: "row" },
      nudge("10 m N", 10, 0),
      nudge("10 m S", -10, 0),
      nudge("10 m E", 0, 10),
      nudge("10 m W", 0, -10),
    ),
    height.element,
    yaw.element,
    h("div", { className: "row" }, h("span", { textContent: "Motion" }), ...motions.map((m) => m.item)),
    h(
      "div",
      { className: "row" },
      button("Put on surface", "Move the object down or up to the surface of the city", () => {
        const place = current();
        const surface = place ? surfaceAt(place) : null;
        if (surface !== null) change((p) => ({ ...p, heightM: surface }));
      }),
      button("Same height as A", "Copy the height of A to B", () =>
        state.editObject((object) => {
          if (object.end) object.end.heightM = object.start.heightM;
        }),
      ),
      button("Remove", "Remove this object from the shot", () => {
        const { objectId } = state;
        state.editShot((shot) => {
          shot.objects = shot.objects.filter((o) => o.id !== objectId);
        });
        state.select({ objectId: state.shot?.objects[0]?.id, slot: "start" });
      }),
    ),
  );
  root.append(section("Objects", search, palette, list, editor));

  let drawn = -1;
  return () => {
    const { shot, object } = state;
    if (drawn !== state.version) {
      drawn = state.version;
      const definitions = allDefinitions(state.project);
      drawPalette();
      list.replaceChildren(
        ...(shot?.objects ?? []).map((o) => {
          const { missing } = definitionFor(o, definitions);
          const item = button(
            `${o.label}${missing ? " (type is missing)" : ""}${o.end ? "  A→B" : ""}`,
            "Select",
            () => state.select({ objectId: o.id, slot: "start" }),
          );
          if (o.id === object?.id) item.ariaCurrent = "true";
          return h("li", {}, item);
        }),
      );
      editor.hidden = !object;
      for (const { motion, item } of motions) item.ariaPressed = `${object?.motion === motion}`;
      for (const { slot, item } of slots) item.ariaPressed = `${state.slot === slot}`;
    }
    const place = current();
    if (place) {
      height.show(metersToFeet(aboveSeaLevelM(place)));
      yaw.show(place.yaw);
    }
  };
}

function viewPanel(root: HTMLElement, state: AppState): () => void {
  const details = (["draft", "medium", "fine"] as Detail[]).map((detail) => ({
    detail,
    item: button(detail, `Tile detail: ${detail}`, () => state.select({ detail })),
  }));
  const paths = button("All paths", "Show the paths of all shots", () =>
    state.select({ showAllPaths: !state.showAllPaths }),
  );
  const copy = button("Copy camera", "Copy the present view as JSON", async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ shot: state.shotId, ...state.view }));
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Not copied";
    }
    setTimeout(() => {
      copy.textContent = "Copy camera";
    }, 1500);
  });
  root.append(
    section(
      "View",
      h("div", { className: "row" }, h("span", { textContent: "Detail" }), ...details.map((d) => d.item)),
      h("div", { className: "row" }, paths, copy),
    ),
  );
  return () => {
    for (const { detail, item } of details) item.ariaPressed = `${state.detail === detail}`;
    paths.ariaPressed = `${state.showAllPaths}`;
  };
}
