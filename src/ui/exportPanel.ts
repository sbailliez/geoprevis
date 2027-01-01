import type { Shot } from "../core/model.ts";
import { visibilityLines } from "../core/visibility.ts";
import { exportShots, type ServerStatus } from "../exporter.ts";
import type { Scene } from "../scene/scene.ts";
import type { AppState } from "../state.ts";
import { button, h } from "./dom.ts";

const GOOGLE_RULES = "https://developers.google.com/maps/documentation/tile/policies";

export function buildExportPanel(
  root: HTMLElement,
  state: AppState,
  scene: Scene,
  server: ServerStatus,
): () => void {
  const result = h("p", { className: "result" });
  result.setAttribute("role", "status");
  const progress = h("p");
  progress.setAttribute("role", "status");
  let stop: AbortController | undefined;
  const dialog = h(
    "dialog",
    { className: "export", ariaLabel: "Export", oncancel: () => stop?.abort() },
    progress,
    button("Stop", "Stop the export", () => stop?.abort()),
  );
  document.body.append(dialog);

  const run = async (shots: Shot[]): Promise<void> => {
    if (dialog.open) return;
    stop = new AbortController();
    progress.textContent = "The export starts…";
    result.textContent = "";
    dialog.showModal();
    try {
      const show = (text: string): void => {
        progress.textContent = text;
      };
      const saved = await exportShots(shots, state, scene, server, show, stop.signal);
      const { files, problems, warnings } = saved;
      result.textContent = [
        `${files.length} files saved in ${server.exportDir}`,
        ...problems,
        ...warnings.map((warning) => `⚠ ${warning}`),
        ...visibilityLines(saved),
      ].join("\n");
      result.classList.toggle("bad", problems.length > 0);
    } catch (error) {
      result.textContent = `The export failed: ${(error as Error).message}`;
      result.classList.add("bad");
    } finally {
      dialog.close();
    }
  };
  const one = button("Export shot", "Save the images and the data of cameras A and B", () => {
    if (state.shot) void run([state.shot]);
  });
  const all = button("Export all shots", "Save the images and the data of each shot", () => {
    void run(state.project.shots);
  });

  const rules = h("a", {
    href: GOOGLE_RULES,
    target: "_blank",
    rel: "noreferrer",
    textContent: "Google rules",
  });
  const note =
    server.citySource === "local"
      ? []
      : server.exportCityImage
        ? ["The images contain the Google city. Google does not permit saved images. ", rules]
        : ["The images contain only the objects. Google does not permit saved images of its city."];
  root.append(
    h("footer", {}, h("div", { className: "row" }, one, all), h("p", { className: "note" }, ...note), result),
  );
  return () => {
    const wait = server.exportCityImage && !scene.hasCity;
    one.disabled = wait || !state.shot;
    all.disabled = wait || !state.project.shots.length;
  };
}
