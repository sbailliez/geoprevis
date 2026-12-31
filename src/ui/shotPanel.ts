import { Id, type Shot } from "../core/model.ts";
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

/** All shots, a filter, and a form for a new shot. */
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
        if (!Id.safeParse(newId).success)
          problem.textContent = "For the number, use only letters, digits, _ and -.";
        else if (state.project.shots.some((s) => s.id === newId))
          problem.textContent = `Shot ${newId} exists. Use a different number.`;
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
  const draw = (): void => {
    const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = state.project.shots.filter((shot) => {
      const text = `${shot.id} ${shot.name} ${shot.notes}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    list.replaceChildren(
      ...found.map((shot) => {
        const item = h(
          "button",
          {
            type: "button",
            title: [shot.name, shot.notes].filter(Boolean).join("\n"),
            onclick: () => {
              state.selectShot(shot.id);
              close();
            },
          },
          h("b", { textContent: shot.id }),
          h("small", { textContent: describe(shot) }),
          h("span", { textContent: shot.name }),
        );
        if (shot.id === state.shotId) item.ariaCurrent = "true";
        return h("li", {}, item);
      }),
    );
    if (!found.length)
      list.replaceChildren(
        h("li", {
          className: "empty",
          textContent: words.length ? "No shot has this text." : "This project has no shots.",
        }),
      );
  };
  let drawn = -1;
  return {
    element: h(
      "div",
      { className: "page drill", hidden: true },
      pageTitle("Shots", close),
      filter,
      list,
      form,
    ),
    update() {
      if (drawn === state.version) return;
      drawn = state.version;
      draw();
    },
    open() {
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
