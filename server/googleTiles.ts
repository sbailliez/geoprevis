import { execFile } from "node:child_process";
import type { ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { Config } from "./config.ts";

const ORIGIN = "https://tile.googleapis.com";
export const GOOGLE_TILES_PATH = "/v1/3dtiles/";
const ROOT_PATH = `${GOOGLE_TILES_PATH}root.json`;
/** Google accepts tile requests for at least 3 hours after a root request. A page then has at least 1 hour. */
const ROOT_REUSE_MS = 2 * 60 * 60 * 1000;
const TOKEN_LIFETIME_MS = 10 * 60 * 1000;
const FORWARDED_HEADERS = ["content-type", "cache-control", "expires", "etag", "last-modified"];

/** The page and the terminal show this text to a person who did not give access to the city. */
export const NO_GOOGLE_ACCESS = `No Google credential, so the city cannot load. You have 3 ways:
1. Give access to the Google city: set GEOPREVIS_GOOGLE_API_KEY, or see docs/installation.md for your gcloud login.
2. Make a simple city of the real place, with no account: npm run geoprevis -- city <folder>. Then add --open-city.
3. See the editor with a fictional city and no account: npm run geoprevis -- sample`;

export const hasGoogleAccess = (config: Config): boolean =>
  Boolean(config.googleApiKey || config.googleCloudProject);

export type TokenSource = () => Promise<string>;

const run = promisify(execFile);
const gcloudToken: TokenSource = async () => {
  const { stdout } = await run("gcloud", ["auth", "print-access-token"], { timeout: 15_000 });
  const token = stdout.trim();
  if (!token) throw new Error("gcloud gave an empty token");
  return token;
};

/**
 * The root file contains a session, and each tile address contains that session. If the browser keeps the root file,
 * its cache also finds the tiles after a reload. The tag that the browser gets is the tag of Google plus the time of
 * the root file, so a file with an old session is not used again.
 */
const rootTag = (tag: string, issuedAt: number): string =>
  `"${issuedAt}:${Buffer.from(tag).toString("hex")}"`;

function readRootTag(value: string | undefined): { tag: string; issuedAt: number } | null {
  const match = /^(?:W\/)?"(\d+):([0-9a-f]+)"$/.exec(value ?? "");
  if (!match?.[1] || !match[2]) return null;
  const issuedAt = Number(match[1]);
  const age = Date.now() - issuedAt;
  if (age < 0 || age > ROOT_REUSE_MS) return null;
  return { tag: Buffer.from(match[2], "hex").toString(), issuedAt };
}

export class CredentialError extends Error {}

/** Sends tile requests to Google and adds the credential. The browser never gets the credential. */
export class GoogleTiles {
  /** Google bills each root request. */
  rootRequests = 0;
  private token: { value: Promise<string>; expiresAt: number } | undefined;
  private readonly config: Config;
  private readonly tokenSource: TokenSource;
  private readonly fetcher: typeof fetch;

  constructor(config: Config, tokenSource: TokenSource = gcloudToken, fetcher: typeof fetch = fetch) {
    this.config = config;
    this.tokenSource = tokenSource;
    this.fetcher = fetcher;
  }

  async handle(url: URL, res: ServerResponse, ifNoneMatch?: string): Promise<void> {
    const isRoot = url.pathname === ROOT_PATH;
    const known = isRoot ? readRootTag(ifNoneMatch) : null;
    const tag = isRoot ? known?.tag : ifNoneMatch;
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    try {
      const upstream = await this.request(url, abort.signal, tag);
      const headers: Record<string, string> = {};
      for (const name of FORWARDED_HEADERS) {
        const value = upstream.headers.get(name);
        if (value) headers[name] = value;
      }
      if (isRoot && headers.etag) {
        const issuedAt = upstream.status === 304 && known ? known.issuedAt : Date.now();
        headers.etag = rootTag(headers.etag, issuedAt);
      }
      res.writeHead(upstream.status, headers);
      if (!upstream.body) res.end();
      else await pipeline(Readable.fromWeb(upstream.body as never), res);
    } catch (error) {
      if (abort.signal.aborted) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const credential = error instanceof CredentialError;
      const message = credential
        ? error.message
        : "The request to Google failed. Look at the network connection.";
      res.writeHead(credential ? 401 : 502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: message }));
    }
  }

  private async request(url: URL, signal: AbortSignal, tag: string | undefined): Promise<Response> {
    if (url.pathname === ROOT_PATH) this.rootRequests += 1;
    for (let attempt = 0; ; attempt += 1) {
      const last = attempt === 2;
      const { target, headers, token } = await this.authorize(url);
      if (tag) headers["if-none-match"] = tag;
      let response: Response;
      try {
        response = await this.fetcher(target, {
          headers,
          signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
          redirect: "error",
        });
      } catch (error) {
        if (last || signal.aborted) throw error;
        await pause(250 * (attempt + 1));
        continue;
      }
      if (last) return response;
      if (response.status === 401 && token && attempt === 0) {
        if (this.token?.value === token) this.token = undefined;
      } else if (response.status >= 500) {
        await pause(250 * (attempt + 1));
      } else {
        return response;
      }
      await response.body?.cancel();
    }
  }

  private async authorize(
    url: URL,
  ): Promise<{ target: URL; headers: Record<string, string>; token?: Promise<string> }> {
    const target = new URL(url.pathname + url.search, ORIGIN);
    if (this.config.googleApiKey) {
      target.searchParams.set("key", this.config.googleApiKey);
      return { target, headers: {} };
    }
    if (!this.config.googleCloudProject) {
      throw new CredentialError(NO_GOOGLE_ACCESS);
    }
    if (!this.token || Date.now() > this.token.expiresAt) {
      this.token = { value: this.tokenSource(), expiresAt: Date.now() + TOKEN_LIFETIME_MS };
    }
    const token = this.token.value;
    try {
      return {
        target,
        token,
        headers: {
          authorization: `Bearer ${await token}`,
          "x-goog-user-project": this.config.googleCloudProject,
        },
      };
    } catch {
      if (this.token?.value === token) this.token = undefined;
      throw new CredentialError(
        "The gcloud login is not valid. Run: gcloud auth login. Then reload the page.",
      );
    }
  }
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
