import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** The connections to the outside. A test replaces them. */
export interface Net {
  fetch(url: string, init: RequestInit): Promise<Response>;
  wait(ms: number): Promise<void>;
  log(text: string): void;
}

/** The services see no name of a project and no name of a person. */
const HEADERS = { "user-agent": "open-city-builder/1.0" };
const ATTEMPTS = 5;
const FIRST_WAIT_S = 10;
const LONGEST_WAIT_S = 120;
const TIME_LIMIT_MS = 180_000;
const BUSY = new Set([429, 500, 502, 503, 504]);

/** An answer that can be correct after a wait. */
export class BusyError extends Error {}

/**
 * Gives a file of the cache, or downloads it. `read` checks the content: a file that is not correct does not go in
 * the cache. `keep` refuses a correct file that can have a better answer later.
 */
export async function cached<T>(
  dir: string,
  name: string,
  read: (bytes: Buffer) => T,
  load: () => Promise<Buffer>,
  keep: (value: T) => boolean = () => true,
): Promise<{ value: T; downloaded: boolean }> {
  const file = join(dir, name);
  let stored: Buffer | undefined;
  try {
    stored = await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (stored) {
    try {
      const value = read(stored);
      if (keep(value)) return { value, downloaded: false };
    } catch {
      // The file is damaged. The download below replaces it.
    }
  }
  const bytes = await load();
  const value = read(bytes);
  if (!keep(value)) return { value, downloaded: true };
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, file);
  return { value, downloaded: true };
}

/** Downloads one file. It waits and tries again when the server is busy. */
export async function download(
  net: Net,
  url: string,
  limitBytes: number,
  init: RequestInit = {},
  check: (bytes: Buffer) => void = () => undefined,
): Promise<Buffer> {
  const { host } = new URL(url);
  for (let attempt = 1; ; attempt++) {
    let problem: string;
    let pause = Math.min(LONGEST_WAIT_S, FIRST_WAIT_S * 2 ** (attempt - 1));
    try {
      const signal = AbortSignal.timeout(TIME_LIMIT_MS);
      const response = await net.fetch(url, { ...init, headers: HEADERS, signal });
      if (response.ok) {
        const bytes = await readLimited(response, limitBytes, host);
        check(bytes);
        return bytes;
      }
      await response.body?.cancel();
      problem = `error ${response.status}`;
      if (!BUSY.has(response.status)) throw new Error(`${host} gave ${problem}`);
      const asked = Number(response.headers.get("retry-after"));
      if (asked > 0) pause = Math.min(LONGEST_WAIT_S, asked);
    } catch (error) {
      if (!isTemporary(error)) throw error;
      // fetch gives the reason of a network problem in `cause`.
      const { message, cause } = error as Error & { cause?: { message?: string; code?: string } };
      const reason = cause?.message || cause?.code;
      problem = reason ? `${message} (${reason})` : message;
    }
    if (attempt === ATTEMPTS)
      throw new Error(`${host} did not answer after ${ATTEMPTS} attempts: ${problem}`);
    net.log(`${host}: ${problem}. I try again in ${pause} s`);
    await net.wait(pause * 1000);
  }
}

/** fetch gives a TypeError for a network problem. */
const isTemporary = (error: unknown): boolean =>
  error instanceof BusyError || error instanceof TypeError || (error as Error).name === "TimeoutError";

async function readLimited(response: Response, limit: number, host: string): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > limit)
      throw new Error(
        `The answer of ${host} is larger than ${Math.round(limit / 1e6)} MB. Use a smaller area.`,
      );
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
