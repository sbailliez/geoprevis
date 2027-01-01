import { describe, expect, it } from "vitest";
import { frameOf, parseFrame, setFrame } from "../../src/core/frame.ts";
import { emptyProject, parseProject } from "../../src/core/model.ts";
import { wrapText } from "../../src/exporter.ts";

describe("frame of a project", () => {
  it("is 16:9 without a field in the file", () => {
    const project = emptyProject("x");
    const before = JSON.stringify(project);
    expect(frameOf(project)).toBe("16:9");
    setFrame(project, "9:16");
    expect(parseProject(project).frame).toBe("9:16");
    setFrame(project, "16:9");
    expect(JSON.stringify(parseProject(project))).toBe(before);
  });

  it("refuses an unknown format", () => {
    expect(() => parseFrame("3:2")).toThrow("Formats: 16:9, 9:16");
    expect(() => parseProject({ ...emptyProject("x"), frame: "3:2" })).toThrow("frame");
  });
});

describe("credits in the picture", () => {
  const wrap = (text: string, limit: number) => wrapText(text, limit, (line) => line.length);
  it("uses more lines only when the text is too wide", () => {
    expect(wrap("Google • Airbus", 20)).toEqual(["Google • Airbus"]);
    expect(wrap("Google • Airbus • Maxar", 15)).toEqual(["Google • Airbus", "• Maxar"]);
    expect(wrap("Landsat", 3)).toEqual(["Landsat"]);
  });
});
