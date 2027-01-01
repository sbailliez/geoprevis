import { z } from "zod";
import type { GeoPoint } from "../src/core/geo.ts";
import type { Place } from "../src/core/places.ts";

export const DEFAULT_SEARCH_URL = "https://photon.komoot.io/api";
const TIME_LIMIT_MS = 10_000;
const MAX_ANSWER_BYTES = 1024 * 1024;
const RESULTS = 5;
const KEPT_SEARCHES = 100;
const MAX_NAME = 200;

const Text = z.string().optional().catch(undefined);
const Feature = z.object({
  properties: z.object({
    name: Text,
    housenumber: Text,
    street: Text,
    district: Text,
    city: Text,
    state: Text,
    country: Text,
    type: Text,
  }),
  geometry: z.object({
    type: z.literal("Point"),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
});
const Answer = z.object({ features: z.array(z.unknown()) });

/** An error with a message for the person, and the status for the page. */
export class SearchError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Finds places by name or address with a Photon server. It sends only the text and a rounded position. */
export class PlaceSearch {
  private readonly url: URL | null;
  private readonly fetcher: typeof fetch;
  private readonly found = new Map<string, Place[]>();
  private active = false;

  /** `false` switches the search off. */
  constructor(url: string | false = DEFAULT_SEARCH_URL, fetcher: typeof fetch = fetch) {
    this.url = url === false ? null : new URL(url);
    this.fetcher = fetcher;
  }

  /** The server that gets the text, or null when the search is off. */
  get host(): string | null {
    return this.url?.host ?? null;
  }

  async search(text: string, near?: Pick<GeoPoint, "lat" | "lon">): Promise<Place[]> {
    if (!this.url) throw new SearchError(403, "The place search is off in the configuration (searchUrl)");
    const target = new URL(this.url);
    target.searchParams.set("q", text.trim());
    target.searchParams.set("limit", `${RESULTS}`);
    if (near) {
      // One decimal is approximately 11 km. The position of a shot stays on this computer.
      target.searchParams.set("lat", near.lat.toFixed(1));
      target.searchParams.set("lon", near.lon.toFixed(1));
    }
    const known = this.found.get(target.href);
    if (known) return known;
    if (this.active) throw new SearchError(429, "A search is active now. Wait for its result.");
    this.active = true;
    try {
      const places = readPlaces(await this.request(target));
      if (this.found.size >= KEPT_SEARCHES) this.found.delete(this.found.keys().next().value ?? "");
      this.found.set(target.href, places);
      return places;
    } finally {
      this.active = false;
    }
  }

  private async request(target: URL): Promise<unknown> {
    try {
      const response = await this.fetcher(target, {
        headers: { accept: "application/json", "accept-language": "en", "user-agent": "geoprevis" },
        redirect: "manual",
        signal: AbortSignal.timeout(TIME_LIMIT_MS),
      });
      if (response.status === 429) {
        await response.body?.cancel();
        throw new SearchError(
          429,
          "The search service refuses more searches now. Wait some minutes, then try again.",
        );
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new SearchError(502, `The search service gave the error ${response.status}`);
      }
      return parse(await readLimited(response));
    } catch (error) {
      if (error instanceof SearchError) throw error;
      if ((error as Error).name === "TimeoutError")
        throw new SearchError(504, "The search service did not answer in 10 seconds");
      throw new SearchError(502, "The search service does not answer. Look at the network connection.");
    }
  }
}

const strange = (): SearchError =>
  new SearchError(502, "The answer of the search service is not correct. Look at searchUrl.");

async function readLimited(response: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // A break or an error in this loop also stops the download.
  for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_ANSWER_BYTES) throw strange();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw strange();
  }
}

function readPlaces(answer: unknown): Place[] {
  const list = Answer.safeParse(answer);
  if (!list.success) throw strange();
  const places = list.data.features.slice(0, RESULTS).flatMap((feature) => {
    const { success, data } = Feature.safeParse(feature);
    if (!success) return [];
    const { name, housenumber, street, district, city, state, country, type } = data.properties;
    const address = [housenumber, street].filter(Boolean).join(" ");
    const parts = [name, address, district, city, state, country].map((part) => clean(part ?? ""));
    const [lon, lat] = data.geometry.coordinates;
    const title = [...new Set(parts.filter(Boolean))].join(", ").slice(0, MAX_NAME);
    return [{ name: title || `${lat}, ${lon}`, kind: clean(type ?? "").slice(0, 40), lat, lon }];
  });
  if (list.data.features.length && !places.length) throw strange();
  return places;
}

/** Removes the characters that control a terminal or change the direction of the text. */
const clean = (text: string): string =>
  text
    .replaceAll(/[\p{C}\p{Zl}\p{Zp}]+/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
