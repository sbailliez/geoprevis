import "./styles.css";
import { automate } from "./automation.ts";
import type { Project } from "./core/model.ts";
import { ObjectDrag } from "./dragging.ts";
import type { ServerStatus } from "./exporter.ts";
import { placeObject } from "./placing.ts";
import { Saver } from "./saver.ts";
import { attachControls } from "./scene/controls.ts";
import { Scene } from "./scene/scene.ts";
import { AppState } from "./state.ts";
import { buildExportPanel } from "./ui/exportPanel.ts";
import { buildOverlay } from "./ui/overlay.ts";
import { placePanel } from "./ui/placePanel.ts";
import { buildSidebar } from "./ui/sidebar.ts";
import { watchProject } from "./watcher.ts";

const element = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`No element ${id}`);
  return found;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body as T;
}

async function start(): Promise<void> {
  const [{ project, revision }, status] = await Promise.all([
    getJson<{ project: Project; revision: string }>("/api/project"),
    getJson<ServerStatus>("/api/status"),
  ]);
  document.title = `${project.name} · geoprevis`;
  const state = new AppState(project);
  const saver = new Saver(revision, () => state.notify());
  state.onProjectChange((next) => saver.save(next));
  window.addEventListener("beforeunload", (event) => {
    if (saver.status === "saved") return;
    saver.flush();
    event.preventDefault();
  });

  const stage = element("stage");
  const scene = new Scene(stage, element("frame"), state);
  const places = placePanel(state, (points) => scene.surfaceHeights(points), status.searchHost);
  const updateSidebar = buildSidebar(element("sidebar"), state, saver, places, (place) =>
    scene.surfaceHeight(place),
  );
  const updateExport = buildExportPanel(element("sidebar"), state, scene, status);
  const updateOverlay = buildOverlay(stage, state, scene);
  state.onChange(() => {
    scene.draw();
    updateSidebar();
    updateExport();
    updateOverlay();
  });
  const objects = new ObjectDrag(state, scene);
  attachControls(scene.viewer.scene.canvas, state, objects, (x, y) => placeObject(state, scene.pick(x, y)));
  const options = new URLSearchParams(location.search);
  if (options.has("debug")) Object.assign(window, { geoprevis: { state, scene } });
  state.notify();
  if (!options.has("automation")) watchProject(state, saver);
  if (options.get("city") !== "none") await scene.loadTiles(status.tilesUrl);
  if (options.has("automation")) automate(state, scene, status);
}

start().catch((error: Error) => {
  const message = document.createElement("pre");
  message.className = "fatal";
  message.textContent = error.message;
  document.body.replaceChildren(message);
});
