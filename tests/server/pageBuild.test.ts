import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { preparePage, SOURCE_FILE } from "../../server/pageBuild.ts";

it("builds the page if it is missing or old, and not a second time", { timeout: 60_000 }, async () => {
  const say = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const parent = await mkdtemp(join(tmpdir(), "geoprevis-page-"));
  const page = join(parent, "dist");
  await preparePage(page);
  expect(await readFile(join(page, "index.html"), "utf8")).toContain("/assets/index-");
  expect(say).toHaveBeenCalledTimes(1);
  await preparePage(page);
  expect(say).toHaveBeenCalledTimes(1);

  await writeFile(join(page, SOURCE_FILE), "old");
  await writeFile(join(page, "old.js"), "");
  await preparePage(page);
  expect(say).toHaveBeenLastCalledWith("The page is older than its source. I build it again.");
  expect(await readdir(page)).not.toContain("old.js");
  expect(await readdir(parent)).toEqual(["dist"]);
});
