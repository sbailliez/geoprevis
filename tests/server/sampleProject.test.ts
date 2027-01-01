import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeEach, expect, it } from "vitest";
import { ProjectStore } from "../../server/projectStore.ts";
import { makeSample, sampleCity } from "../../server/sampleProject.ts";
import { emptyProject } from "../../src/core/model.ts";
import { shotReport } from "../../src/core/report.ts";

const cli = join(import.meta.dirname, "..", "..", "server", "cli.ts");
let dir: string;
let store: ProjectStore;

beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), "geoprevis-sample-")), "sample");
  store = new ProjectStore(dir);
});

it("makes shots with notes and without warnings, and their city", async () => {
  expect(await makeSample(dir)).toBe(true);
  const { project } = await store.read();
  expect(project.shots.map((shot) => shot.id)).toEqual(["1A", "2A", "3A", "4A"]);
  for (const shot of project.shots) {
    expect(shot.name).not.toBe("");
    expect(shot.notes).toContain("Press");
    expect(shotReport(shot, project).warnings).toEqual([]);
  }
  expect(sampleCity(dir)).toBe(join(dir, "city"));
  const { root } = JSON.parse(await readFile(join(dir, "city", "tileset.json"), "utf8"));
  expect(existsSync(join(dir, "city", root.content.uri))).toBe(true);
});

it("keeps the changes of the person, and makes only the parts that are missing", async () => {
  await makeSample(dir);
  const { project, revision } = await store.read();
  project.shots = project.shots.slice(1);
  await store.write(project, revision);
  await rm(join(dir, "city", "tileset.json"));
  expect(await makeSample(dir)).toBe(false);
  expect((await store.read()).project).toEqual(project);
  expect(existsSync(join(dir, "city", "tileset.json"))).toBe(true);
});

it("does not change a different project or a different city", async () => {
  await store.create(emptyProject("Film"));
  await expect(makeSample(dir)).rejects.toThrow("it is not a sample");
  expect((await store.read()).project.name).toBe("Film");
  expect(await readdir(dir)).toEqual(["project.json"]);
  expect(sampleCity(dir)).toBeUndefined();

  const other = join(dir, "..", "other");
  await mkdir(join(other, "city"), { recursive: true });
  await writeFile(join(other, "city", "tileset.json"), "{}");
  await expect(makeSample(other)).rejects.toThrow("it is not a sample");
  expect(await readFile(join(other, "city", "tileset.json"), "utf8")).toBe("{}");
  expect(await readdir(other)).toEqual(["city"]);
});

it("does not mix the fictional city with the open city", async () => {
  await makeSample(dir);
  const before = (await readdir(join(dir, "city"))).sort();
  const at = ["--at", "40.7,-74", "--radius", "300"];
  const failure = (...args: string[]) =>
    promisify(execFile)(process.execPath, [cli, ...args]).then(
      () => "no error",
      (reason: { stderr: string }) => reason.stderr,
    );
  const refused = await failure("city", dir, ...at);
  expect(refused).toContain("is the fictional city of the sample. I did not change it");
  expect(refused).toContain("remove this folder");
  expect((await readdir(join(dir, "city"))).sort()).toEqual(before);
  expect(await failure("render", dir, "--open-city")).toContain("not an open city");
  // With the file of an open city, --open-city uses it. Here it then looks for its tileset.
  await writeFile(join(dir, "city", "city.json"), "{}");
  await rm(join(dir, "city", "tileset.json"));
  expect(await failure("render", dir, "--open-city")).toContain("has no open city");
});

it("refuses a different project on the command line", async () => {
  await store.create(emptyProject("Film"));
  const error = await promisify(execFile)(process.execPath, [cli, "sample", dir]).then(
    () => undefined,
    (reason: { stderr: string }) => reason.stderr,
  );
  expect(error).toContain("npm run geoprevis -- sample <folder>");
});
