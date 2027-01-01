import { describe, expect, it, vi } from "vitest";
import { projectPoint } from "../../src/core/camera.ts";
import { seaLevelM, toEarthCentered } from "../../src/core/geo.ts";
import { type CameraKey, emptyProject } from "../../src/core/model.ts";
import { heightAbovePlace, parseCoordinates, viewOfPlace } from "../../src/core/places.ts";
import { goToPlace } from "../../src/places.ts";
import { AppState } from "../../src/state.ts";

const view: CameraKey = { lat: 40.7, lon: -74, heightM: 110, heading: 75, pitch: 10, lensMm: 35 };
const place = { lat: 39.74, lon: -104.99 };

describe("coordinates", () => {
  it("reads a latitude and a longitude", () => {
    expect(parseCoordinates("40.7061, -73.9969")).toEqual({ lat: 40.7061, lon: -73.9969 });
    expect(parseCoordinates(" -33.86,151 ")).toEqual({ lat: -33.86, lon: 151 });
  });
  it("leaves other text for the search", () => {
    for (const text of ["Brooklyn Bridge", "5, rue de Rivoli", "10 5", "1,2,3", ""])
      expect(parseCoordinates(text), text).toBeNull();
  });
  it("refuses numbers that are not on the earth", () => {
    expect(() => parseCoordinates("-73.9969, 400")).toThrow("longitude");
  });
});

describe("the view of a place", () => {
  it("keeps the height above the city and looks at the place", () => {
    const above = heightAbovePlace(view, 10);
    expect(above).toBe(100);
    const next = viewOfPlace(view, place, above, { placeM: 1600, cameraM: 1590 });
    expect(next.heightM).toBe(1700);
    expect([next.heading, next.lensMm]).toEqual([75, 35]);
    const center = projectPoint(next, toEarthCentered({ ...place, heightM: 1600 }));
    expect(center?.x).toBeCloseTo(0.5, 2);
    expect(center?.y).toBeCloseTo(0.5, 2);
  });
  it("is not in the street, not in space and not in a tower", () => {
    expect(heightAbovePlace({ ...view, heightM: 12 }, 10)).toBe(60);
    expect(heightAbovePlace({ ...view, heightM: 9000 }, 10)).toBe(500);
    expect(heightAbovePlace(view, null)).toBeCloseTo(110 - seaLevelM(view), 6);
    const next = viewOfPlace(view, place, 100, { placeM: 10, cameraM: 400 });
    expect(next.heightM).toBe(430);
    const center = projectPoint(next, toEarthCentered({ ...place, heightM: 10 }));
    expect(center?.y).toBeCloseTo(0.5, 2);
  });
});

describe("the move to a place", () => {
  const start = (): AppState => {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const project = emptyProject("Film");
    project.shots.push({
      id: "1A",
      name: "",
      notes: "",
      clipSeconds: 4,
      cameraStart: view,
      objects: [],
    });
    return new AppState(project);
  };
  it("changes the view and no shot, also without a city", async () => {
    const state = start();
    const { project } = state;
    await goToPlace(state, () => Promise.reject(new Error("no city")), place);
    expect(state.view.lat).toBeCloseTo(place.lat, 1);
    expect(state.project).toBe(project);
    expect(state.canUndo).toBe(false);
  });
  it("stops when the person moves the camera before", async () => {
    const state = start();
    const ready = goToPlace(state, async (points) => points.map(() => 10), place);
    state.setView({ heading: 200 });
    await ready;
    expect(state.view).toEqual({ ...view, heading: 200 });
  });
});
