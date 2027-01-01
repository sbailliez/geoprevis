import type { Shot } from "../core/model.ts";
import { isSorted, shotIdProblem } from "../core/shotList.ts";
import type { AppState } from "../state.ts";
import { button, h } from "./dom.ts";
import type { Page } from "./sidebar.ts";

/** The name of the current shot, with buttons for the shot before it and after it. */
export function shotSwitcher(state: AppState, openList: () => void): Page {
  const id = h("b");
  const name = h("span");
  const open = h(
    "button",
    { type: "button", className: "current", title: "Show all shots", onclick: openList },
    id,
    name,
    h("i", { textContent: "▾", ariaHidden: "true" }),
  );
  const index = () => state.project.shots.findIndex((s) => s.id === state.shotId);
  const step = (label: string, title: string, by: number): HTMLButtonElement => {
    const item = button(label, title, () => {
      const next = state.project.shots[index() + by];
      if (next) state.selectShot(next.id);
    });
    item.ariaLabel = title;
    return item;
  };
  const before = step("‹", "Previous shot", -1);
  const after = step("›", "Next shot", 1);
  return {
    element: h("nav", { className: "switcher", ariaLabel: "Shot" }, before, open, after),
    update() {
      const { shot } = state;
      const at = index();
      id.textContent = shot?.id ?? "No shot";
      name.textContent = shot?.name ?? "Make the first shot";
      open.title = [shot?.name, shot?.notes, "Show all shots"].filter(Boolean).join("\n");
      before.disabled = at <= 0;
      after.disabled = at < 0 || at >= state.project.shots.length - 1;
    },
  };
}

const describe = ({ cameraEnd, objects }: Shot): string =>
  [cameraEnd ? "A→B" : "", objects.length ? `${objects.length} obj` : ""].filter(Boolean).join(" · ");

/** One row of the list: the shot, and a button for its changes. */
function shotRow(onSelect: (shot: Shot) => void, onEdit: (shot: Shot) => void) {
  let shot: Shot;
  const id = h("b");
  const facts = h("small");
  const name = h("span");
  const item = h("button", { type: "button", onclick: () => onSelect(shot) }, id, facts, name);
  const change = button("⋯", "Rename, move, copy or remove", () => onEdit(shot));
  change.className = "icon";
  return {
    element: h("li", {}, item, change),
    show(next: Shot, current: boolean, editing: boolean) {
      shot = next;
      id.textContent = shot.id;
      facts.textContent = describe(shot);
      name.textContent = shot.name;
      item.title = [shot.name, shot.notes].filter(Boolean).join("\n");
      item.ariaCurrent = current ? "true" : null;
      change.ariaLabel = `Change shot ${shot.id}`;
      change.ariaExpanded = `${current && editing}`;
    },
  };
}

/** Tells what happened to the list, with a button that takes it back. A later change of the project hides it. */
function shotMessage(state: AppState, onUndo: () => void) {
  let project: AppState["project"] | undefined;
  const text = h("span");
  text.setAttribute("role", "status");
  const undo = button("Undo", "Take back this change", () => {
    state.undo();
    onUndo();
  });
  const update = (): void => {
    const valid = project === state.project;
    if (!valid) text.textContent = "";
    undo.hidden = !valid;
  };
  update();
  return {
    element: h("div", { className: "message" }, text, undo),
    update,
    show(value: string) {
      project = state.project;
      text.textContent = value;
      update();
    },
    hide() {
      project = undefined;
      update();
    },
    focus: () => undo.focus(),
  };
}

/** The fields and the buttons that change the selected shot. */
function shotEditor(
  state: AppState,
  on: {
    /** The present shots that the filter shows. A shot moves past the shots that you see. */
    visible(): Shot[];
    copied(from: string): void;
    removed(id: string): void;
    close(): void;
  },
) {
  const title = h("h3");
  title.setAttribute("role", "status");
  const problem = h("p", { className: "bad" });
  problem.setAttribute("role", "alert");
  const field = (maxLength: number, value: (shot: Shot) => string, change: (text: string) => void) => {
    const input = h("input", { type: "text", maxLength, autocomplete: "off" });
    input.addEventListener("change", () => {
      const { shot } = state;
      if (!shot) return;
      // A shot without a description shows its number.
      const text = input.value.trim() || (input === name ? shot.id : "");
      input.value = text;
      input.ariaInvalid = null;
      if (input === number) problem.textContent = "";
      if (text !== value(shot)) change(text);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !state.shot || input.value === value(state.shot)) return;
      // The first Escape takes back the text. The next one closes the list.
      event.stopPropagation();
      input.value = value(state.shot);
      input.ariaInvalid = null;
      if (input === number) problem.textContent = "";
    });
    return input;
  };
  const number: HTMLInputElement = field(
    64,
    (shot) => shot.id,
    (text) => {
      try {
        if (state.shot) state.renameShot(state.shot.id, text);
      } catch (error) {
        problem.textContent = (error as Error).message;
        number.ariaInvalid = "true";
      }
    },
  );
  const name: HTMLInputElement = field(
    200,
    (shot) => shot.name,
    (text) =>
      state.editShot((shot) => {
        shot.name = text;
      }),
  );
  /** The shot that changes places with the selected shot. */
  const neighbor = (by: number): Shot | undefined => {
    const selected = (shot: Shot): boolean => shot.id === state.shotId;
    const visible = on.visible();
    const shots = visible.some(selected) ? visible : state.project.shots;
    return shots[shots.findIndex(selected) + by];
  };
  const mover = (text: string, by: number): HTMLButtonElement =>
    button(text, `${text} in the list`, () => {
      const other = neighbor(by);
      if (other && state.shotId) state.moveShot(state.shotId, state.project.shots.indexOf(other));
    });
  const up = mover("Move up", -1);
  const down = mover("Move down", 1);
  const copy = button("Copy", "Make a copy after this shot", () => {
    const from = state.shotId;
    if (!from) return;
    state.copyShot(from);
    on.copied(from);
  });
  const remove = button("Remove", "Remove this shot", () => {
    const id = state.shotId;
    if (!id) return;
    state.removeShot(id);
    on.removed(id);
  });
  let shown: string | undefined;
  const update = (): void => {
    const { shot } = state;
    if (!shot) return;
    const { shots } = state.project;
    title.textContent = `Shot ${shot.id} · ${shots.indexOf(shot) + 1} of ${shots.length}`;
    if (shown !== shot.id) problem.textContent = "";
    for (const [input, value] of [
      [number, shot.id],
      [name, shot.name],
    ] as const) {
      if (shown !== shot.id) input.ariaInvalid = null;
      else if (document.activeElement === input || input.ariaInvalid) continue;
      input.value = value;
    }
    shown = shot.id;
    // A disabled button loses the focus. This one keeps it at the end of the list.
    up.ariaDisabled = `${!neighbor(-1)}`;
    down.ariaDisabled = `${!neighbor(1)}`;
  };
  return {
    element: h(
      "div",
      { className: "new" },
      h("div", { className: "title" }, title, button("Done", "Close these fields", on.close)),
      h("label", {}, "Number", number),
      h("label", {}, "Description", name),
      problem,
      h("div", { className: "row" }, up, down, copy, remove),
    ),
    update,
    open() {
      shown = undefined;
      update();
      number.focus();
      number.select();
    },
  };
}

/** All shots, a filter, and below them a form for a new shot or for the changes of one shot. */
export function shotPage(state: AppState, close: () => void): Page {
  const list = h("ol", { className: "list shots" });
  const filter = h("input", {
    type: "search",
    placeholder: "Find a shot",
    ariaLabel: "Find a shot",
    oninput: () => draw(),
  });
  const id = h("input", {
    type: "text",
    required: true,
    maxLength: 64,
    placeholder: "7C",
    autocomplete: "off",
  });
  const name = h("input", {
    type: "text",
    maxLength: 200,
    placeholder: "Wide view of the pier",
    autocomplete: "off",
  });
  const problem = h("p", { className: "bad" });
  problem.setAttribute("role", "alert");
  const form = h(
    "form",
    {
      className: "new",
      onsubmit: (event: SubmitEvent) => {
        event.preventDefault();
        const newId = id.value.trim();
        const reason = shotIdProblem(newId, state.project.shots);
        if (reason) problem.textContent = reason;
        else {
          const shot: Shot = {
            id: newId,
            name: name.value.trim() || newId,
            notes: "",
            clipSeconds: 4,
            cameraStart: state.view,
            objects: [],
          };
          state.edit((p) => p.shots.push(shot));
          state.selectShot(newId);
          form.reset();
          problem.textContent = "";
          close();
          return;
        }
        id.focus();
      },
    },
    h("h3", { textContent: "New shot from the present view" }),
    h("label", {}, "Number", id),
    h("label", {}, "Description", name),
    problem,
    h("button", { type: "submit", className: "primary", textContent: "Make the shot" }),
  );
  let editing = false;
  const bottom = h("div", {}, form);
  const edit = (on: boolean): void => {
    editing = on;
    bottom.replaceChildren(on ? editor.element : form);
    draw();
  };
  const currentRow = (): HTMLElement | null =>
    list.querySelector<HTMLElement>('[aria-current="true"] + .icon');
  const message = shotMessage(state, () => {
    draw();
    currentRow()?.focus();
  });
  const editor = shotEditor(state, {
    visible: () => visible(),
    copied: (from) => {
      message.show(`Shot ${state.shotId} is a copy of ${from}.`);
      editor.open();
    },
    removed: (id) => {
      edit(false);
      message.show(`Shot ${id} is removed.`);
      message.focus();
    },
    close: () => {
      edit(false);
      currentRow()?.focus();
    },
  });
  const sort = button("Sort by number", "Put all shots in the order of their numbers", () => {
    if (isSorted(state.project)) return;
    state.sortShots();
    message.show("The shots are in the order of their numbers.");
  });
  const heading = pageTitle("Shots", close);
  heading.append(sort);

  const searchWords = (): string[] => filter.value.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = (): Shot[] => {
    const words = searchWords();
    return state.project.shots.filter((shot) => {
      const text = `${shot.id} ${shot.name} ${shot.notes}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  };
  // Before the next frame, a row can hold the old number of the shot that the fields changed.
  const presentId = ({ id }: Shot): string | undefined =>
    state.project.shots.some((shot) => shot.id === id) ? id : state.shotId;
  const empty = h("li", { className: "empty" });
  list.append(empty);
  // The rows stay in the page. A new row between the press and the release of the mouse loses the click.
  const rows: ReturnType<typeof shotRow>[] = [];
  const addRow = (): ReturnType<typeof shotRow> => {
    const row = shotRow(
      (shot) => {
        state.selectShot(presentId(shot));
        close();
      },
      (shot) => {
        const id = presentId(shot);
        if (editing && id === state.shotId) return edit(false);
        if (id !== state.shotId) state.selectShot(id);
        edit(true);
        editor.open();
      },
    );
    empty.before(row.element);
    return row;
  };
  const draw = (): void => {
    const found = visible();
    for (const [i, shot] of found.entries()) {
      const row = rows[i] ?? addRow();
      rows[i] = row;
      row.show(shot, shot.id === state.shotId, editing);
    }
    for (const row of rows.splice(found.length)) row.element.remove();
    empty.hidden = found.length > 0;
    empty.textContent = searchWords().length ? "No shot has this text." : "This project has no shots.";
    sort.ariaDisabled = `${isSorted(state.project)}`;
    message.update();
    if (!editing) return;
    editor.update();
    currentRow()?.scrollIntoView({ block: "nearest" });
  };
  let drawn = -1;
  const element = h(
    "div",
    { className: "page drill", hidden: true },
    heading,
    filter,
    list,
    message.element,
    bottom,
  );
  state.shotFields = {
    open: () => editing && !element.hidden,
    close: (id) => {
      // The fields show the new shot before they lose the focus. Thus their text cannot go to it.
      editor.update();
      edit(false);
      message.show(`Shot ${id} is not in the project after a change by a different program.`);
      // Without a focus in a field, the letters that a person types move the camera.
      filter.focus();
    },
  };
  return {
    element,
    update() {
      if (drawn === state.version) return;
      drawn = state.version;
      if (editing && !state.shot) edit(false);
      else draw();
    },
    open() {
      message.hide();
      edit(false);
      if (!state.project.shots.length) return id.focus();
      filter.focus();
      list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
    },
  };
}

export const pageTitle = (title: string, close: () => void): HTMLElement =>
  h(
    "div",
    { className: "title" },
    button("‹ Back", "Go back to the shot (Esc)", close),
    h("h2", { textContent: title }),
  );
