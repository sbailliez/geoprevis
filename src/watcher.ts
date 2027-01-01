import type { Project } from "./core/model.ts";
import type { Saver } from "./saver.ts";
import type { AppState } from "./state.ts";

const INTERVAL_MS = 1000;

/** Shows the changes that another program makes in the project file, such as an agent. */
export function watchProject(state: AppState, saver: Saver, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const look = async (): Promise<void> => {
    const { revision } = saver;
    if (saver.status !== "saved" || document.hidden) return;
    const response = await fetcher("/api/project", {
      headers: { "if-none-match": revision },
      cache: "no-store",
    });
    // 422 is a file that is not correct. The page waits until the other program repairs it.
    if (response.status !== 200) return;
    const next = (await response.json()) as { project: Project; revision: string };
    // A change on this page during the request goes first. The server then reports the conflict.
    if (saver.status !== "saved" || saver.revision !== revision || next.revision === revision) return;
    saver.revision = next.revision;
    state.load(next.project);
  };
  const repeat = (): void => {
    look()
      .catch(() => undefined)
      .finally(() => setTimeout(repeat, INTERVAL_MS));
  };
  setTimeout(repeat, INTERVAL_MS);
}
