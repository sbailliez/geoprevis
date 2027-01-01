import type { Project } from "./core/model.ts";

export type SaveStatus = "saved" | "saving" | "waiting" | "failed" | "conflict";
const WAIT_MS = 400;
const RETRY_MS = 5000;

/** Sends the complete project after each change. One request is active at a time, and the last change wins. */
export class Saver {
  status: SaveStatus = "saved";
  message = "";
  private pending: Project | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private active = false;
  /** The revision of the file that the page shows. */
  revision: string;
  private readonly onStatus: () => void;
  private readonly fetcher: typeof fetch;

  constructor(revision: string, onStatus: () => void, fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.revision = revision;
    this.onStatus = onStatus;
    this.fetcher = fetcher;
  }

  save(project: Project): void {
    this.pending = project;
    if (this.status === "conflict") return;
    this.setStatus("waiting");
    this.schedule(WAIT_MS);
  }

  /** Sends a change that waits, now. The page calls it when it closes. */
  flush(): void {
    if (this.pending && this.status !== "conflict") void this.send(true);
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(false), delay);
  }

  private async send(closing: boolean): Promise<void> {
    if (this.active || !this.pending) return;
    clearTimeout(this.timer);
    const project = this.pending;
    this.pending = undefined;
    this.active = true;
    this.setStatus("saving");
    try {
      const body = JSON.stringify(project);
      const response = await this.fetcher("/api/project", {
        method: "PUT",
        headers: { "content-type": "application/json", "if-match": this.revision },
        body,
        // A browser refuses keepalive for a body of more than 64 KiB.
        keepalive: closing && body.length < 60_000,
      });
      const result = (await response.json()) as { revision?: string; error?: string };
      if (!response.ok || !result.revision) {
        this.pending ??= project;
        this.setStatus(
          response.status === 409 ? "conflict" : "failed",
          result.error ?? `Error ${response.status}`,
        );
      } else {
        this.revision = result.revision;
        this.setStatus(this.pending ? "waiting" : "saved");
      }
    } catch {
      this.pending ??= project;
      this.setStatus("failed", "The server does not answer");
    } finally {
      this.active = false;
    }
    if (this.pending && this.status !== "conflict")
      this.schedule(this.status === "failed" ? RETRY_MS : WAIT_MS);
  }

  private setStatus(status: SaveStatus, message = ""): void {
    this.status = status;
    this.message = message;
    this.onStatus();
  }
}
