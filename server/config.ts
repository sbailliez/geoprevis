import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const Config = z.strictObject({
  /** Google Maps Platform key. Without it, the server uses the gcloud login. */
  googleApiKey: z.string().min(1).optional(),
  /** Google Cloud project that pays for the tiles. The gcloud login needs it. */
  googleCloudProject: z.string().min(1).optional(),
  /** Puts the Google city in the exported images. The README tells you about the rules of Google. */
  exportCityImage: z.boolean().optional(),
  /** Overpass server for the map data of the open city. */
  overpassUrl: z.url({ protocol: /^https?$/ }).optional(),
  /** Photon server of the place search. `false` switches the search off. */
  searchUrl: z
    .union([z.literal(false), z.url({ protocol: /^https?$/ })], "Write a web address or false")
    .optional(),
});
export type Config = z.infer<typeof Config>;

export const CONFIG_FILE = join(homedir(), ".config", "geoprevis", "config.json");

export async function loadConfig(file = CONFIG_FILE, env = process.env): Promise<Config> {
  let stored: unknown = {};
  try {
    stored = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error(`I cannot read ${file}: ${(error as Error).message}`);
    }
  }
  const result = Config.safeParse(stored);
  if (!result.success) throw new Error(`${file} is not correct:\n${z.prettifyError(result.error)}`);
  const config = result.data;
  if (env.GEOPREVIS_GOOGLE_API_KEY) config.googleApiKey = env.GEOPREVIS_GOOGLE_API_KEY;
  if (env.GEOPREVIS_GOOGLE_PROJECT) config.googleCloudProject = env.GEOPREVIS_GOOGLE_PROJECT;
  return config;
}
