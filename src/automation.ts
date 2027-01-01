import type { GeoPoint } from "./core/geo.ts";
import { exportShots, type ServerStatus } from "./exporter.ts";
import type { Scene } from "./scene/scene.ts";
import type { AppState } from "./state.ts";

/** The functions that the command line calls in its hidden browser. */
export interface Automation {
  render(ids: string[], withCity: boolean): Promise<{ files: string[]; problems: string[] }>;
  surfaceHeights(points: Pick<GeoPoint, "lat" | "lon">[]): Promise<(number | null)[]>;
  cityError(): string;
}

export function automate(state: AppState, scene: Scene, server: ServerStatus): void {
  const automation: Automation = {
    render(ids, withCity) {
      const shots = state.project.shots.filter((shot) => ids.includes(shot.id));
      const status = { ...server, exportCityImage: withCity };
      return exportShots(shots, state, scene, status, () => undefined, new AbortController().signal);
    },
    surfaceHeights: (points) => scene.surfaceHeights(points),
    cityError: () => scene.tiles.error,
  };
  Object.assign(window, { geoprevisAutomation: automation });
}
