import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emptyProject, type Shot } from "../../src/core/model.ts";
import { AppState } from "../../src/state.ts";

const camera = { lat: 40.7, lon: -74, heightM: 10, heading: 0, pitch: 0, lensMm: 35 };
const shot = (id: string): Shot => ({
  id,
  name: id,
  notes: "",
  clipSeconds: 4,
  cameraStart: camera,
  objects: [],
});
const ids = (state: AppState): string[] => state.project.shots.map((s) => s.id);
let state: AppState;

beforeEach(() => {
  // No frame runs, so a flight of the camera does not end during a test.
  vi.stubGlobal("requestAnimationFrame", () => 0);
  state = new AppState({ ...emptyProject("Film"), shots: ["1", "2", "3", "4"].map(shot) });
  state.selectShot("3");
  state.stop();
});
afterEach(() => vi.unstubAllGlobals());

it("keeps the shot, the moment and the view when its number changes, also with undo", () => {
  state.slot = "end";
  state.setView({ heading: 90 });
  state.renameShot("3", "3B");
  expect([state.shotId, state.slot, state.view.heading, state.flying]).toEqual(["3B", "end", 90, false]);
  state.undo();
  expect([state.shotId, state.slot, state.view.heading, state.flying]).toEqual(["3", "end", 90, false]);
  state.redo();
  expect([state.shotId, state.slot, state.view.heading, state.flying]).toEqual(["3B", "end", 90, false]);
});

it("goes to the shot that gets its old number back", () => {
  state.renameShot("3", "3B");
  state.selectShot("1");
  state.undo();
  expect(state.shotId).toBe("3");
});

it("selects a copy, and undo goes back to the original", () => {
  state.copyShot("3");
  expect(ids(state)).toEqual(["1", "2", "3", "5", "4"]);
  expect(state.shotId).toBe("5");
  state.undo();
  expect(state.shotId).toBe("3");
  state.redo();
  expect(state.shotId).toBe("5");
});

it("selects the next shot after a removal, and undo brings the shot back", () => {
  state.removeShot("3");
  expect(state.shotId).toBe("4");
  state.undo();
  expect([state.shotId, ids(state)]).toEqual(["3", ["1", "2", "3", "4"]]);
  state.redo();
  expect(state.shotId).toBe("4");
  state.selectShot("1");
  state.undo();
  expect(state.shotId).toBe("3");
});

it("keeps the selected shot when the order changes", () => {
  state.moveShot("3", 1);
  expect([state.shotId, ids(state)]).toEqual(["3", ["1", "3", "2", "4"]]);
  state.sortShots();
  expect([state.shotId, ids(state)]).toEqual(["3", ["1", "2", "3", "4"]]);
  state.undo();
  state.undo();
  expect([state.shotId, ids(state), state.canUndo]).toEqual(["3", ["1", "2", "3", "4"], false]);
});

it("makes one undo step for each change of the list, also when they are fast", () => {
  state.editShot((s) => {
    s.notes = "text";
  });
  state.copyShot("3");
  state.removeShot("5");
  expect(state.canUndo).toBe(true);
  state.undo();
  expect(ids(state)).toEqual(["1", "2", "3", "5", "4"]);
  state.undo();
  expect(state.shot?.notes).toBe("text");
});

it("works without a shot after the last one goes away", () => {
  for (const id of ["1", "2", "3", "4"]) state.removeShot(id);
  expect([state.shotId, state.shot, state.objectId]).toEqual([undefined, undefined, undefined]);
  state.undo();
  expect(state.shotId).toBe("4");
  state.redo();
  expect(state.shotId).toBeUndefined();
});

it("follows a new number and a removal from a different program", () => {
  const { project } = state;
  state.load({ ...project, shots: project.shots.map((s) => (s.id === "3" ? { ...s, id: "3B" } : s)) });
  expect([state.shotId, state.flying]).toEqual(["3B", false]);
  state.load({ ...project, shots: project.shots.filter((s) => s.id !== "3") });
  expect(state.shotId).toBe("4");
});

it("continues the flight to the selected shot when a different program changes another shot", () => {
  state.shotFields = { open: () => true, close: () => undefined };
  state.selectShot("2");
  expect(state.flying).toBe(true);
  const other = structuredClone(state.project);
  for (const s of other.shots) if (s.id === "4") s.notes = "new";
  state.load(other);
  expect([state.shotId, state.flying]).toEqual(["2", true]);
});
