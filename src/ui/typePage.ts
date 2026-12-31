import { allDefinitions, describeType, searchDefinitions } from "../core/catalog.ts";
import type { ObjectDefinition } from "../core/model.ts";
import type { AppState } from "../state.ts";
import { button, h } from "./dom.ts";
import { pageTitle } from "./shotPanel.ts";
import type { Page } from "./sidebar.ts";

const ALL = "all";
const USED = "in this project";

/** All object types, with a filter for the category. A click on a type starts the placement. */
export function typePage(state: AppState, close: () => void): Page {
  const list = h("div", { className: "list palette" });
  const chips = h("div", { className: "chips" });
  chips.setAttribute("role", "group");
  chips.ariaLabel = "Category";
  let category = ALL;
  const search = h("input", {
    type: "search",
    placeholder: "Find a type: bus, tanker, F-16…",
    ariaLabel: "Find an object type",
    oninput: () => {
      // A search looks in all categories.
      category = ALL;
      draw();
    },
  });
  const row = (definition: ObjectDefinition): HTMLElement => {
    const { id, name, sizeM } = definition;
    const item = h(
      "button",
      {
        type: "button",
        title: describeType(definition),
        onclick: () => {
          state.select({ placing: id });
          close();
        },
      },
      h("span", { textContent: name }),
      h("small", { textContent: longest(sizeM) }),
    );
    item.ariaLabel = `Add ${name}`;
    return item;
  };
  const draw = (): void => {
    const definitions = [...allDefinitions(state.project).values()];
    const used = new Set(state.project.shots.flatMap((s) => s.objects.map((o) => o.definitionId)));
    const categories = [ALL, ...(used.size ? [USED] : []), ...new Set(definitions.map((d) => d.category))];
    chips.replaceChildren(
      ...categories.map((name) => {
        const chip = button(name, `Show ${name}`, () => {
          category = name;
          search.value = "";
          draw();
          list.scrollTop = 0;
        });
        chip.ariaPressed = `${category === name}`;
        return chip;
      }),
    );
    const found = searchDefinitions(definitions, search.value);
    const groups = new Map<string, HTMLElement[]>();
    const put = (group: string, definition: ObjectDefinition) =>
      groups.set(group, [...(groups.get(group) ?? []), row(definition)]);
    if (category === USED || (category === ALL && !search.value))
      for (const d of found) if (used.has(d.id)) put(USED, d);
    for (const d of found) if (category === ALL || category === d.category) put(d.category, d);
    list.replaceChildren(
      ...(groups.size
        ? [...groups].flatMap(([group, items]) => [h("h3", { textContent: group }), ...items])
        : [
            h("p", { className: "empty", textContent: `No type has “${search.value}”. Try a shorter word.` }),
          ]),
    );
  };
  return {
    element: h(
      "div",
      { className: "page drill", hidden: true },
      pageTitle("Add an object", close),
      search,
      chips,
      list,
    ),
    update() {},
    open() {
      search.value = "";
      category = ALL;
      draw();
      list.scrollTop = 0;
      search.focus();
    },
  };
}

const longest = ({ length, width, height }: ObjectDefinition["sizeM"]): string => {
  const meters = Math.max(length, width, height);
  return `${meters.toFixed(meters < 10 ? 1 : 0)} m`;
};
