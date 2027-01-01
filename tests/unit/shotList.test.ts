import { describe, expect, it } from "vitest";
import { emptyProject, type Project, parseProject, type Shot } from "../../src/core/model.ts";
import {
  copyShot,
  freeShotId,
  isSorted,
  moveShot,
  removeShot,
  renamedShot,
  renameShot,
  shotIdProblem,
  sortShots,
} from "../../src/core/shotList.ts";

const camera = { lat: 40.7, lon: -74, heightM: 10, heading: 0, pitch: 0, lensMm: 35 };
const shot = (id: string, change: Partial<Shot> = {}): Shot => ({
  id,
  name: `Name of ${id}`,
  notes: "",
  clipSeconds: 4,
  cameraStart: camera,
  objects: [],
  ...change,
});
const film = (...ids: string[]): Project => ({ ...emptyProject("Film"), shots: ids.map((id) => shot(id)) });
const ids = (project: Project): string[] => project.shots.map((s) => s.id);

describe("the number of a shot", () => {
  it("must have the correct pattern and be free", () => {
    const project = film("1A", "1B");
    expect(shotIdProblem("1C", project.shots)).toBeUndefined();
    expect(shotIdProblem("1 C", project.shots)).toContain("letters, digits");
    expect(shotIdProblem("", project.shots)).toContain("letters, digits");
    expect(shotIdProblem("1B", project.shots)).toBe("Shot 1B exists. Use a different number.");
  });

  it("must not give the same export files as a different shot", () => {
    const moves = shot("6A", { cameraEnd: camera });
    expect(shotIdProblem("6A_end", [moves], shot("7"))).toContain("6A_end and 6A");
    expect(shotIdProblem("6a", [moves])).toContain("same files");
    // A shot does not conflict with its own old number.
    const project = { ...film(), shots: [moves] };
    renameShot(project, "6A", "6a");
    renameShot(project, "6a", "6a_end");
    expect(ids(project)).toEqual(["6a_end"]);
  });

  it("changes, and the shot keeps its position and its content", () => {
    const project = film("1A", "1B", "1C");
    renameShot(project, "1B", "9");
    expect(ids(project)).toEqual(["1A", "9", "1C"]);
    expect(project.shots[1]?.name).toBe("Name of 1B");
    expect(() => renameShot(project, "9", "1C")).toThrow("Shot 1C exists");
    expect(() => renameShot(project, "none", "2")).toThrow("There is no shot none");
    expect(ids(project)).toEqual(["1A", "9", "1C"]);
  });
});

it("uses the new number as the name of a shot without a description", () => {
  const project = { ...film(), shots: [shot("1A", { name: "1A" })] };
  renameShot(project, "1A", "2A");
  copyShot(project, "2A");
  expect(project.shots.map((s) => s.name)).toEqual(["2A", "2B"]);
});

describe("a copy", () => {
  it("is complete, independent and directly after the original", () => {
    const person = {
      id: "p-1",
      label: "P",
      definitionId: "human",
      sizeM: { length: 1, width: 1, height: 2 },
    };
    const start = { lat: 40.7, lon: -74, heightM: 0, yaw: 0 };
    const project = film("1A", "1B", "2");
    const original = shot("1A", { notes: "N", objects: [{ ...person, start, motion: "steady" }] });
    project.shots[0] = original;
    const copy = copyShot(project, "1A");
    expect(ids(project)).toEqual(["1A", "1C", "1B", "2"]);
    expect(copy).toEqual({ ...original, id: "1C" });
    copy.cameraStart.lat = 1;
    expect(original.cameraStart.lat).toBe(40.7);
    expect(() => parseProject(project)).not.toThrow();
    expect(() => copyShot(project, "1A", "2")).toThrow("Shot 2 exists");
  });

  it("gets the next free number", () => {
    const next = (id: string, ...others: string[]) => {
      const { shots } = film(id, ...others);
      return freeShotId(shots, shots[0] as Shot);
    };
    expect(next("7C")).toBe("7D");
    expect(next("7C", "7d", "7E")).toBe("7F");
    expect(next("12", "13")).toBe("14");
    expect(next("009")).toBe("010");
    expect(next("7Z")).toBe("7Z-2");
    expect(next("7Z-2")).toBe("7Z-3");
    expect(next("wide")).toBe("wide-2");
    expect(next("6A_end")).toBe("6A_end-2");
    const long = `${"x".repeat(63)}9`;
    expect(next(long)).toBe(`${"x".repeat(62)}10`);
    expect(next("x".repeat(64))).toBe(`${"x".repeat(62)}-2`);
    expect(next("99999999999999999999")).not.toBe("99999999999999999999");
  });
});

describe("the order", () => {
  it("changes by position and stops at the limits", () => {
    const project = film("1", "2", "3");
    moveShot(project, "3", 0);
    expect(ids(project)).toEqual(["3", "1", "2"]);
    moveShot(project, "3", 1);
    expect(ids(project)).toEqual(["1", "3", "2"]);
    moveShot(project, "1", -1);
    moveShot(project, "2", 9);
    expect(ids(project)).toEqual(["1", "3", "2"]);
  });

  it("can follow the numbers, with 2 before 10", () => {
    const project = film("10", "2B", "1A", "2", "2A", "1A_end");
    expect(isSorted(project)).toBe(false);
    sortShots(project);
    expect(ids(project)).toEqual(["1A", "1A_end", "2", "2A", "2B", "10"]);
    expect(isSorted(project)).toBe(true);
  });
});

describe("a removed shot", () => {
  it("gives its place to the next shot, or to the shot before it at the end", () => {
    const project = film("1", "2", "3");
    expect(removeShot(project, "2")).toBe("3");
    expect(removeShot(project, "3")).toBe("1");
    expect(removeShot(project, "1")).toBeUndefined();
    expect(project.shots).toEqual([]);
  });
});

describe("a shot with a new number in a different version of the project", () => {
  it("is found by its position", () => {
    const before = film("1", "2", "3").shots;
    expect(renamedShot(before, film("1", "9", "3").shots, "2")).toBe("9");
    expect(renamedShot(before, film("1", "3").shots, "2")).toBeUndefined();
    expect(renamedShot(before, film("1", "2", "9").shots, "2")).toBeUndefined();
    expect(renamedShot(before, film("2", "1", "3").shots, "2")).toBeUndefined();
  });
});
