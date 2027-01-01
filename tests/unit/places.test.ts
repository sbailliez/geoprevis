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
    expect(parseCoordinates("40.7061 -73.9969")).toEqual({ lat: 40.7061, lon: -73.9969 });
    expect(parseCoordinates("40.7061° N, 73.9969° W")).toEqual({ lat: 40.7061, lon: -73.9969 });
    expect(parseCoordinates("33.86°S 151.21°E")).toEqual({ lat: -33.86, lon: 151.21 });
    for (const text of ["40.5, −73.25", "(40.5, -73.25)", "N 40.5, W 73.25", "W 73.25 N 40.5", "40.5;-73.25"])
      expect(parseCoordinates(text), text).toEqual({ lat: 40.5, lon: -73.25 });
    for (const text of ["40.7061 -74", "40 -74", "40°N 74°W"])
      expect(parseCoordinates(text)?.lon, text).toBe(-74);
    for (const text of [
      `40°42'22.0"N 73°59'48.8"W`,
      "40° 42′ 22″ N, 73° 59′ 48.8″ W",
      "40°42.3667'N 73°59.8133'W",
    ]) {
      expect(parseCoordinates(text)?.lat, text).toBeCloseTo(40.70611, 4);
      expect(parseCoordinates(text)?.lon, text).toBeCloseTo(-73.99689, 4);
    }
  });
  it("leaves other text for the search", () => {
    for (const text of [
      "Brooklyn Bridge",
      "5, rue de Rivoli",
      "10 5",
      "1,2,3",
      "300 S 400 E",
      "350 5th Ave",
      "",
    ])
      expect(parseCoordinates(text), text).toBeNull();
  });
  it("refuses numbers that are not on the earth", () => {
    expect(() => parseCoordinates("-73.9969, 400")).toThrow("longitude");
    expect(() => parseCoordinates("40.7 N 120.5 S")).toThrow("Write");
  });
  it("refuses a position that it cannot read, so that the search service does not get it", () => {
    for (const text of ["40.7061 73", "40 42 22 N 73 59 48 W", "40°42' 73°59' 12", "40.7061 -73.9969 12"])
      expect(() => parseCoordinates(text), text).toThrow("Write the position as");
  });
});

describe("the view of a place", () => {
  it("keeps the height above the city and looks at the place", () => {
    const above = heightAbovePlace(view, 10);
    expect(above).toBe(100);
    const next = viewOfPlace(view, place, above, { placeM: 1600, cameraM: 1590 });
    expect(next.heightM).toBe(1700);
    expect([next.heading, next.lensMm]).toEqual([75, 35]);
    const center = projectPoint(next, toEarthCentered({ ...place, heightM: 1600 }), "9:16");
    expect(center?.x).toBeCloseTo(0.5, 2);
    expect(center?.y).toBeCloseTo(0.5, 2);
  });
  it("is not in the street, not in space and not in a tower", () => {
    expect(heightAbovePlace({ ...view, heightM: 12 }, 10)).toBe(60);
    expect(heightAbovePlace({ ...view, heightM: 9000 }, 10)).toBe(500);
    expect(heightAbovePlace(view, null)).toBeCloseTo(110 - seaLevelM(view), 6);
    const next = viewOfPlace(view, place, 100, { placeM: 10, cameraM: 400 });
    expect(next.heightM).toBe(430);
    const center = projectPoint(next, toEarthCentered({ ...place, heightM: 10 }), "16:9");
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
  const city = (heights: (number | null)[], open = true) => ({
    opened: async () => open,
    surfaceHeights: async (points: unknown[]) => points.map((_, i) => heights[i] ?? null),
  });
  it("changes the view and no shot, also without a city", async () => {
    const state = start();
    const { project } = state;
    await goToPlace(state, { ...city([]), opened: async () => false }, place);
    expect(state.view.lat).toBeCloseTo(place.lat, 1);
    expect(state.project).toBe(project);
    expect(state.canUndo).toBe(false);
  });
  it("does not move when the height of the city there is unknown", async () => {
    const state = start();
    await expect(goToPlace(state, city([10, null]), place)).rejects.toThrow("no height");
    expect(state.view).toBe(view);
  });
  it("does not move when the city there does not load in time", async () => {
    vi.useFakeTimers();
    const state = start();
    const late = { opened: async () => true, surfaceHeights: () => new Promise<number[]>(() => undefined) };
    const result = expect(goToPlace(state, late, place)).rejects.toThrow("10 seconds");
    await vi.advanceTimersByTimeAsync(10_001);
    await result;
    vi.useRealTimers();
    expect(state.view).toBe(view);
  });
  it("does not move when the city does not load at all, or does not answer", async () => {
    vi.useFakeTimers();
    const state = start();
    const failed = { ...city([]), opened: () => Promise.reject(new Error("No access to the city")) };
    await expect(goToPlace(state, failed, place)).rejects.toThrow("No access to the city");
    const silent = { ...city([]), opened: () => new Promise<boolean>(() => undefined) };
    const result = expect(goToPlace(state, silent, place)).rejects.toThrow("10 seconds");
    await vi.advanceTimersByTimeAsync(10_001);
    await result;
    vi.useRealTimers();
    expect(state.view).toBe(view);
  });
  it("waits for the first load of the city", async () => {
    const state = start();
    let open = (_: boolean): void => undefined;
    const opened = new Promise<boolean>((resolve) => {
      open = resolve;
    });
    const ready = goToPlace(state, { ...city([10, 1600]), opened: () => opened }, place);
    await Promise.resolve();
    expect(state.view).toBe(view);
    open(true);
    await ready;
    expect(state.view.heightM).toBe(1700);
  });
  it("stops when the person moves the camera before", async () => {
    const state = start();
    const ready = goToPlace(state, city([10, 10]), place);
    state.setView({ heading: 200 });
    await ready;
    expect(state.view).toEqual({ ...view, heading: 200 });
  });
});
