import type { AppState, Detail } from "../state.ts";
import { button, h } from "./dom.ts";
import type { Page } from "./sidebar.ts";

const DETAILS: [Detail, string][] = [
  ["draft", "Draft"],
  ["medium", "Medium"],
  ["fine", "Fine"],
];

/** Options of the screen. They do not change the shot, so they are closed at first. */
export function displayPanel(state: AppState): Page {
  const details = DETAILS.map(([detail, text]) => ({
    detail,
    item: button(text, `City detail: ${text}. More detail loads more slowly`, () => state.select({ detail })),
  }));
  const paths = h("input", {
    type: "checkbox",
    onchange: () => state.select({ showAllPaths: paths.checked }),
  });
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
  return {
    element: h(
      "details",
      {},
      h("summary", { textContent: "Display" }),
      h(
        "div",
        { className: "field" },
        h("span", { textContent: "Detail" }),
        h("div", { className: "segments" }, ...details.map((d) => d.item)),
      ),
      h(
        "div",
        { className: "row" },
        h("label", { className: "check" }, paths, "Show the paths of all shots"),
        copy,
      ),
    ),
    update() {
      for (const { detail, item } of details) item.ariaPressed = `${state.detail === detail}`;
      paths.checked = state.showAllPaths;
    },
  };
}
