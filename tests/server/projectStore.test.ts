import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, it } from "vitest";
import { ProjectStore, RevisionConflict } from "../../server/projectStore.ts";
import { emptyProject } from "../../src/core/model.ts";

let dir: string;
let store: ProjectStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "geoprevis-"));
  store = new ProjectStore(dir);
  await store.create(emptyProject("One"));
});

it("never replaces a project with a new one", async () => {
  await expect(store.create(emptyProject("Two"))).rejects.toThrow("EEXIST");
  expect((await store.read()).project.name).toBe("One");
});

it("keeps a copy before a write and leaves no temporary file", async () => {
  const { revision } = await store.read();
  await store.write(emptyProject("Two"), revision);
  expect((await store.read()).project.name).toBe("Two");
  const copies = await readdir(join(dir, ".history"));
  expect(copies).toHaveLength(1);
  expect(await readFile(join(dir, ".history", copies[0] ?? ""), "utf8")).toContain('"One"');
  expect((await readdir(dir)).sort()).toEqual([".history", "project.json"]);
});

it("accepts only one of two writes that start from the same revision", async () => {
  const { revision } = await store.read();
  const results = await Promise.allSettled([
    store.write(emptyProject("A"), revision),
    store.write(emptyProject("B"), revision),
  ]);
  expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
  expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(RevisionConflict);
  expect((await store.read()).project.name).toBe("A");
});

it("reports damaged and newer files and does not change them", async () => {
  const file = join(dir, "project.json");
  await writeFile(file, '{"schemaVersion": 1, "na');
  await expect(store.read()).rejects.toThrow("not correct JSON");
  await writeFile(file, '{"schemaVersion": 99}');
  await expect(store.read()).rejects.toThrow("Update geoprevis");
  expect(await readFile(file, "utf8")).toBe('{"schemaVersion": 99}');
});
