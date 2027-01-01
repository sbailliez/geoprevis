import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, open, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { type Project, parseProject } from "../src/core/model.ts";

export const PROJECT_FILE = "project.json";
const HISTORY_DIR = ".history";
const HISTORY_LIMIT = 10;
const HISTORY_INTERVAL_MS = 5 * 60 * 1000;

export class RevisionConflict extends Error {}

export interface StoredProject {
  project: Project;
  revision: string;
}

const revisionOf = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 16);

/** Reads and writes the project file of one folder. The writes run one after the other. */
export class ProjectStore {
  readonly dir: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  private get file(): string {
    return join(this.dir, PROJECT_FILE);
  }

  async read(): Promise<StoredProject> {
    const text = await readFile(this.file, "utf8");
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      throw new Error(`${this.file} is not correct JSON: ${(error as Error).message}`);
    }
    return { project: parseProject(value), revision: revisionOf(text) };
  }

  /** The revision of the file, without a check of its content. */
  async revision(): Promise<string> {
    return revisionOf(await readFile(this.file, "utf8"));
  }

  /** Makes a new project. It never replaces a project that exists. */
  async create(project: Project): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const handle = await open(this.file, "wx");
    try {
      await handle.writeFile(this.format(project));
    } finally {
      await handle.close();
    }
  }

  /** Writes the project only if the file still has the revision that the caller read. */
  write(project: Project, expectedRevision: string): Promise<string> {
    const result = this.queue.then(() => this.writeNow(project, expectedRevision));
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async writeNow(project: Project, expectedRevision: string): Promise<string> {
    const current = revisionOf(await readFile(this.file, "utf8"));
    if (current !== expectedRevision) {
      throw new RevisionConflict("Another window or program changed the project. Reload the page.");
    }
    const text = this.format(project);
    if (revisionOf(text) === current) return current;
    await this.keepCopy();
    const temporary = join(this.dir, `.${PROJECT_FILE}.${randomUUID()}.tmp`);
    try {
      const handle = await open(temporary, "wx");
      try {
        await handle.writeFile(text);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temporary, this.file);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
    return revisionOf(text);
  }

  private async keepCopy(): Promise<void> {
    const dir = join(this.dir, HISTORY_DIR);
    await mkdir(dir, { recursive: true });
    const copies = (await readdir(dir)).filter((name) => name.endsWith(".json")).sort();
    const newest = copies.at(-1);
    if (newest && Date.now() - (await stat(join(dir, newest))).mtimeMs < HISTORY_INTERVAL_MS) return;
    const name = `${new Date().toISOString().replaceAll(":", "-")}.json`;
    await copyFile(this.file, join(dir, name));
    for (const old of copies.slice(0, Math.max(0, copies.length + 1 - HISTORY_LIMIT))) {
      await rm(join(dir, old));
    }
  }

  private format(project: Project): string {
    return `${JSON.stringify(project, null, 2)}\n`;
  }
}
