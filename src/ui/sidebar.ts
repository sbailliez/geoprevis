import type { Placement } from "../core/model.ts";
import type { Saver } from "../saver.ts";
import { isTextField } from "../scene/controls.ts";
import type { AppState } from "../state.ts";
import { cameraPanel } from "./cameraPanel.ts";
import { displayPanel } from "./displayPanel.ts";
import { button, h } from "./dom.ts";
import { objectPanel } from "./objectPanel.ts";
import { shotPage, shotSwitcher } from "./shotPanel.ts";
import { typePage } from "./typePage.ts";

const SAVE_TEXT = {
  saved: "Saved",
  saving: "Saving…",
  waiting: "Saving…",
  failed: "Not saved",
  conflict: "Not saved",
} as const;

export type SurfaceHeight = (place: Placement) => number | undefined;
/** The panel shows the current shot, or one of two lists in its place. */
export type PageName = "edit" | "shots" | "types";
export interface Page {
  element: HTMLElement;
  update(): void;
  /** Runs when the page opens. */
  open?(): void;
}

export function buildSidebar(
  root: HTMLElement,
  state: AppState,
  saver: Saver,
  places: Page,
  surfaceHeight: SurfaceHeight,
): () => void {
  let page: PageName = "edit";
  let opener: HTMLElement | null = null;
  const show = (name: PageName): void => {
    if (name !== "edit" && page === "edit") opener = document.activeElement as HTMLElement | null;
    page = name;
    for (const [key, { element }] of Object.entries(pages)) element.hidden = key !== page;
    pages[page].update();
    pages[page].open?.();
    if (page === "edit") opener?.focus();
  };

  const parts = [
    shotSwitcher(state, () => show("shots")),
    places,
    cameraPanel(state),
    objectPanel(state, surfaceHeight, () => show("types")),
    displayPanel(state),
  ];
  const pages: Record<PageName, Page> = {
    edit: {
      element: h("div", { className: "page" }, ...parts.map((part) => part.element)),
      update: () => {
        for (const part of parts) part.update();
      },
    },
    shots: shotPage(state, () => show("edit")),
    types: typePage(state, () => show("edit")),
  };
  const updateHeader = header(root, state, saver);
  root.append(...Object.values(pages).map((p) => p.element));
  show("edit");

  window.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") {
      if (page !== "edit") show("edit");
      else if (state.placing) state.select({ placing: undefined });
    }
    if (!(event.metaKey || event.ctrlKey) || event.code !== "KeyZ" || isTextField(event.target)) return;
    event.preventDefault();
    if (event.shiftKey) state.redo();
    else state.undo();
  });
  return () => {
    updateHeader();
    pages[page].update();
  };
}

function header(root: HTMLElement, state: AppState, saver: Saver): () => void {
  const status = h("output", { className: "save" });
  const undo = button("↶", "Undo (⌘Z or Ctrl+Z)", () => state.undo());
  const redo = button("↷", "Redo (⇧⌘Z or Ctrl+Shift+Z)", () => state.redo());
  undo.ariaLabel = "Undo";
  redo.ariaLabel = "Redo";
  root.append(
    h(
      "header",
      {},
      h("h1", { textContent: state.project.name, title: state.project.name }),
      status,
      h("div", { className: "icons" }, undo, redo),
    ),
  );
  return () => {
    status.textContent = [SAVE_TEXT[saver.status], saver.message].filter(Boolean).join(": ");
    status.classList.toggle("bad", saver.status === "failed" || saver.status === "conflict");
    undo.disabled = !state.canUndo;
    redo.disabled = !state.canRedo;
  };
}
