import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The build writes the hash of its source in this file. */
export const SOURCE_FILE = "source.txt";

/** A hash of each file that changes the built page. npm writes the last one for each change of a package. */
export function sourceHash(): string {
  const source = readdirSync(join(ROOT, "src"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  const settings = ["index.html", "vite.config.ts", "tsconfig.json", "node_modules/.package-lock.json"];
  const hash = createHash("sha256");
  for (const file of [...source, ...settings.map((name) => join(ROOT, name))]) {
    if (existsSync(file)) hash.update(file.slice(ROOT.length)).update("\0").update(readFileSync(file));
  }
  return hash.digest("hex");
}

/** Gives the folder of the built page. It builds the page if there is none, or if its source changed. */
export async function preparePage(pageDir = join(ROOT, "dist")): Promise<string> {
  const source = sourceHash();
  const mark = join(pageDir, SOURCE_FILE);
  const ready = (): boolean => existsSync(mark) && readFileSync(mark, "utf8") === source;
  if (ready()) return pageDir;
  const old = existsSync(join(pageDir, "index.html"));
  // The answer of a command can be JSON, so this text goes to the error output.
  console.error(old ? "The page is older than its source. I build it again." : "I build the page one time.");
  const next = `${pageDir}-${process.pid}`;
  try {
    const { build } = await import("vite");
    await build({
      root: ROOT,
      configFile: join(ROOT, "vite.config.ts"),
      logLevel: "silent",
      build: { outDir: next, emptyOutDir: true },
    });
    // A second command can build the page at the same time. Then its page is as good as this one.
    if (!ready()) {
      await rm(pageDir, { recursive: true, force: true });
      await rename(next, pageDir).catch((error: Error) => {
        if (!ready()) throw error;
      });
    }
  } catch (error) {
    const reason = (error as Error).message;
    if (!existsSync(join(pageDir, "index.html"))) throw new Error(`I cannot build the page: ${reason}`);
    console.error(`I cannot build the page, so I use the old one: ${reason}`);
  } finally {
    await rm(next, { recursive: true, force: true });
  }
  return pageDir;
}
