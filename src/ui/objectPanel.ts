import { normalizeDegrees } from "../core/angles.ts";
import { allDefinitions, definitionFor } from "../core/catalog.ts";
import { addPoint, faceAlong, reshape, straighten } from "../core/editPath.ts";
import { aboveSeaLevelM, type GeoPoint, moveBy, seaLevelM } from "../core/geo.ts";
import { MAX_PATH_POINTS, type PlacedObject } from "../core/model.ts";
import { feetToMeters, metersToFeet } from "../core/units.ts";
import type { AppState } from "../state.ts";
import { button, h, numberField, section } from "./dom.ts";
import type { Page, SurfaceHeight } from "./sidebar.ts";

type Movement = "none" | PlacedObject["motion"];
const MOVEMENTS: [Movement, string, string][] = [
  ["none", "Stays", "The object stays at A"],
  ["steady", "Moves", "Move from A to B"],
  ["fall", "Falls", "Fall from rest at A to the height of B"],
  ["arc", "Jumps", "Jump or throw from A to B in the time of the clip"],
];
const EASINGS: [NonNullable<PlacedObject["easing"]> | "", string][] = [
  ["", "Constant"],
  ["start", "Starts slowly"],
  ["stop", "Stops slowly"],
  ["both", "Starts and stops slowly"],
];
const COMPASS = [
  { letter: "N", name: "north", bearing: 0, northM: 1, eastM: 0 },
  { letter: "W", name: "west", bearing: 270, northM: 0, eastM: -1 },
  { letter: "E", name: "east", bearing: 90, northM: 0, eastM: 1 },
  { letter: "S", name: "south", bearing: 180, northM: -1, eastM: 0 },
];
const STEPS_M = [0.1, 1, 10] as const;

export function objectPanel(state: AppState, surfaceHeight: SurfaceHeight, openTypes: () => void): Page {
  const list = h("ul", { className: "objects" });
  const add = button("+ Add object", "Select an object type", openTypes);
  const banner = h("p");
  const placing = h(
    "div",
    { className: "placing" },
    banner,
    button("Cancel", "Do not place the object (Esc)", () => state.select({ placing: undefined })),
  );
  placing.setAttribute("role", "status");
  const problem = h("p", { className: "bad" });
  problem.setAttribute("role", "alert");

  const atEnd = () => state.slot === "end" && state.object?.end !== undefined;
  const change = (update: <T extends GeoPoint>(place: T) => T): void => {
    problem.textContent = "";
    state.editPlace(update);
  };
  const surfaceAt = (place: GeoPoint): number | null => {
    const surface = surfaceHeight(place);
    problem.textContent =
      surface === undefined
        ? "The city below the object is not on the screen. Point the camera at it, then try again."
        : "";
    return surface ?? null;
  };

  const setMovement = (movement: Movement): void => {
    const { object } = state;
    if (!object) return;
    problem.textContent = "";
    if (movement === "none") {
      state.editObject((o) => {
        straighten(o);
        delete o.end;
        o.motion = "steady";
      });
      return;
    }
    let end = object.end ?? { ...object.start };
    if (movement === "fall" && end.heightM >= object.start.heightM) {
      const surface = surfaceAt(end);
      if (surface === null) return;
      end = { ...end, heightM: surface };
    }
    state.editObject((o) => {
      if (movement !== "steady") straighten(o);
      o.motion = movement;
      o.end = o.end ? { ...o.end, heightM: end.heightM } : end;
    });
    // The next step is to move the object to its end.
    if (!object.end) state.goTo("end");
  };
  const movements = MOVEMENTS.map(([movement, text, help]) => ({
    movement,
    item: button(text, help, () => setMovement(movement)),
  }));

  const easing = h("select", { ariaLabel: "Speed of the object" });
  easing.append(...EASINGS.map(([value, text]) => h("option", { value, textContent: text })));
  easing.addEventListener("change", () => {
    const [value] = EASINGS.find(([own]) => own === easing.value) ?? [""];
    state.editObject((object) => {
      if (value) object.easing = value;
      else delete object.easing;
    });
    // With the focus here, the letter keys change this list and do not move the camera.
    easing.blur();
  });
  const addPointButton = button(
    "+ Add point",
    "Add a point to the path at the time of the timeline. At A or B, it goes to the middle",
    () => {
      let point = 0;
      state.editObject((object) => {
        point = addPoint(object, state.t);
      });
      state.selectPoint(point);
    },
  );
  const pointButtons = h("div", { className: "chips" });
  const path = h(
    "div",
    {},
    h("div", { className: "field" }, h("span", { textContent: "Speed" }), easing),
    h("div", { className: "field" }, h("span", { textContent: "Path" }), pointButtons),
  );
  const removePoint = button("Remove point", "Remove this point from the path", () => {
    const { point } = state;
    if (point === undefined) return;
    state.editObject((object) =>
      reshape(object, (o) => {
        const via = o.via?.toSpliced(point, 1);
        if (via?.length) o.via = via;
        else delete o.via;
      }),
    );
    state.goTo(state.slot);
  });
  const face = button("Face the path", "Turn the front of the object to where it goes", () =>
    state.editObject((object) => faceAlong(object)),
  );

  let step = 1;
  const steps = STEPS_M.map((meters) => ({
    meters,
    item: button(`${meters} m`, `Move ${meters} m with each click`, () => {
      step = meters;
      showStep();
    }),
  }));
  const showStep = (): void => {
    for (const { meters, item } of steps) item.ariaPressed = `${meters === step}`;
  };
  showStep();
  const move = (text: string, name: string, northM: number, eastM: number, upM = 0): HTMLButtonElement => {
    const item = button(text, `Move the object ${name}`, () =>
      change((place) => {
        const moved = moveBy(place, step * northM, step * eastM);
        return { ...moved, heightM: moved.heightM + step * upM };
      }),
    );
    item.ariaLabel = item.title;
    return item;
  };
  // The compass turns with the camera: the top of the dial is the direction in which the camera looks.
  const compass = h(
    "div",
    { className: "compass", title: "The top is the direction in which the camera looks" },
    h("i", { ariaHidden: "true" }),
    ...COMPASS.map(({ letter, name, bearing, northM, eastM }) => {
      const item = move(letter, name, northM, eastM);
      item.style.setProperty("--bearing", `${bearing}deg`);
      return item;
    }),
  );
  const height = numberField(
    "Height",
    { min: 0, max: 1600, step: 1, unit: "ft", name: "Object height, ft above sea" },
    (feet) => change((place) => ({ ...place, heightM: seaLevelM(place) + feetToMeters(feet) })),
  );
  const yaw = numberField(
    "Faces",
    { min: 0, max: 359, step: 1, unit: "°", name: "Object direction, 0 = north" },
    (value) => change((place) => ("yaw" in place ? { ...place, yaw: normalizeDegrees(value) } : place)),
  );
  const sameHeight = button("Same height as A", "Copy the height of A to this position", () => {
    const heightM = state.object?.start.heightM;
    if (heightM !== undefined) change((place) => ({ ...place, heightM }));
  });
  const where = h("h3");
  const editor = h(
    "div",
    { className: "editor" },
    h(
      "div",
      { className: "field" },
      h("span", { textContent: "Motion" }),
      h("div", { className: "segments" }, ...movements.map((m) => m.item)),
    ),
    path,
    where,
    h(
      "div",
      { className: "mover" },
      compass,
      h(
        "div",
        { className: "stack" },
        move("▲", "up", 0, 0, 1),
        h("small", { textContent: "Height" }),
        move("▼", "down", 0, 0, -1),
      ),
      h("div", { className: "stack segments" }, ...steps.map((s) => s.item)),
    ),
    height.element,
    yaw.element,
    h(
      "div",
      { className: "row" },
      button("Put on surface", "Move the object to the surface of the city below it", () => {
        const { place } = state;
        const surface = place ? surfaceAt(place) : null;
        if (surface !== null) change((p) => ({ ...p, heightM: surface }));
      }),
      sameHeight,
      face,
      removePoint,
    ),
    problem,
  );

  const remove = (id: string): void => {
    state.editShot((shot) => {
      shot.objects = shot.objects.filter((o) => o.id !== id);
    });
    if (state.objectId === id) state.select({ objectId: state.shot?.objects[0]?.id });
  };
  let drawn = -1;
  return {
    element: section("Objects", placing, list, editor, add),
    update() {
      const { shot, object } = state;
      if (drawn !== state.version) {
        drawn = state.version;
        const definitions = allDefinitions(state.project);
        const type = state.placing ? definitions.get(state.placing) : undefined;
        placing.hidden = !type;
        banner.textContent = type ? `Click in the picture to place: ${type.name}` : "";
        add.hidden = type !== undefined;
        add.disabled = !shot;
        list.replaceChildren(
          ...(shot?.objects ?? []).map((o) => {
            const { missing } = definitionFor(o, definitions);
            const item = h(
              "button",
              {
                type: "button",
                title: "Select this object",
                onclick: () => state.select({ objectId: o.id }),
              },
              h("span", { textContent: o.label }),
              h("small", { textContent: missing ? "type is missing" : o.end ? "A→B" : "" }),
            );
            if (o.id === object?.id) item.ariaCurrent = "true";
            const bin = button("×", `Remove ${o.label}`, () => remove(o.id));
            bin.ariaLabel = `Remove ${o.label}`;
            bin.className = "icon";
            return h("li", {}, item, bin);
          }),
        );
        editor.hidden = !object || type !== undefined;
        const movement = object?.end ? object.motion : "none";
        for (const { movement: own, item } of movements) item.ariaPressed = `${own === movement}`;
        const { point } = state;
        const onPoint = point !== undefined;
        const end = atEnd() ? "Position at B" : "Position at A";
        where.textContent = onPoint ? `Position of point ${point + 1}` : object?.end ? end : "Position";
        sameHeight.hidden = !atEnd() && !onPoint;
        path.hidden = movement !== "steady";
        easing.value = object?.easing ?? "";
        const points = object?.via ?? [];
        addPointButton.disabled = points.length >= MAX_PATH_POINTS;
        pointButtons.replaceChildren(
          ...points.map((_, i) => {
            const item = button(`${i + 1}`, `Go to point ${i + 1}`, () => state.selectPoint(i));
            item.ariaLabel = item.title;
            item.ariaPressed = `${i === point}`;
            return item;
          }),
          addPointButton,
        );
        removePoint.hidden = !onPoint;
        yaw.element.hidden = onPoint;
        face.hidden = onPoint || !points.length;
      }
      compass.style.setProperty("--turn", `${-state.view.heading}deg`);
      const { place } = state;
      if (place) {
        height.show(metersToFeet(aboveSeaLevelM(place)));
        if (place.yaw !== undefined) yaw.show(place.yaw);
      }
    },
  };
}
