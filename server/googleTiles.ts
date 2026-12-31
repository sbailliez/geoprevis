import { execFile } from "node:child_process";
import type { ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { Config } from "./config.ts";

const ORIGIN = "https://tile.googleapis.com";
export const GOOGLE_TILES_PATH = "/v1/3dtiles/";
const TOKEN_LIFETIME_MS = 10 * 60 * 1000;
const FORWARDED_HEADERS = ["content-type", "cache-control", "expires", "etag", "last-modified"];

export type TokenSource = () => Promise<string>;

const run = promisify(execFile);
const gcloudToken: TokenSource = async () => {
  const { stdout } = await run("gcloud", ["auth", "print-access-token"], { timeout: 15_000 });
  const token = stdout.trim();
  if (!token) throw new Error("gcloud gave an empty token");
  return token;
};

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

  async handle(url: URL, res: ServerResponse): Promise<void> {
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    try {
      const upstream = await this.request(url, abort.signal);
      const headers: Record<string, string> = {};
      for (const name of FORWARDED_HEADERS) {
        const value = upstream.headers.get(name);
        if (value) headers[name] = value;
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

  private async request(url: URL, signal: AbortSignal): Promise<Response> {
    if (url.pathname === `${GOOGLE_TILES_PATH}root.json`) this.rootRequests += 1;
    for (let attempt = 0; ; attempt += 1) {
      const last = attempt === 2;
      const { target, headers, token } = await this.authorize(url);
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
      throw new CredentialError(
        "No Google credential. Set googleApiKey, or set googleCloudProject and run: gcloud auth login",
      );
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
