import type { AddressInfo } from "node:net";
import type { Browser } from "playwright-core";
import type { Automation } from "../src/automation.ts";
import type { GeoPoint } from "../src/core/geo.ts";
import { loadConfig } from "./config.ts";
import { createProjectServer, type ServerFolders } from "./projectServer.ts";
import type { ProjectStore } from "./projectStore.ts";

/** A computer without a graphics card draws with the processor. */
const SOFTWARE_GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const PAGE_LIMIT_MS = 120_000;

type HiddenPage = Omit<Automation, "cityError">;
declare const window: { geoprevisAutomation?: Automation };

async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  const software = process.env.CI || process.env.SOFTWARE_GL;
  const options = { headless: true, args: software ? SOFTWARE_GL : [] };
  try {
    return await chromium.launch({ ...options, channel: "chrome" });
  } catch (chromeError) {
    try {
      return await chromium.launch(options);
    } catch {
      const reason = (chromeError as Error).message.split("\n")[0];
      throw new Error(
        `I cannot start Chrome: ${reason}\nInstall Google Chrome. In the sandbox of an agent, permit this command.`,
      );
    }
  }
}

/** Opens the project in a browser without a window, runs the work, then closes the browser and the server. */
export async function withHiddenBrowser<T>(
  store: ProjectStore,
  folders: ServerFolders,
  loadCity: boolean,
  work: (page: HiddenPage) => Promise<T>,
): Promise<T> {
  const server = await createProjectServer(store, folders);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  let browser: Browser | undefined;
  try {
    browser = await launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const { port } = server.address() as AddressInfo;
    await page.goto(`http://127.0.0.1:${port}/?automation${loadCity ? "" : "&city=none"}`);
    await page.waitForFunction(() => window.geoprevisAutomation || document.querySelector(".fatal"), null, {
      timeout: PAGE_LIMIT_MS,
    });
    const problem = await page.evaluate(
      () => document.querySelector(".fatal")?.textContent || window.geoprevisAutomation?.cityError(),
    );
    if (problem) throw new Error(problem);
    return await work({
      render: (ids, withCity) =>
        page.evaluate(([shots, city]) => (window.geoprevisAutomation as Automation).render(shots, city), [
          ids,
          withCity,
        ] as const) as ReturnType<Automation["render"]>,
      surfaceHeights: (points: Pick<GeoPoint, "lat" | "lon">[]) =>
        page.evaluate((list) => (window.geoprevisAutomation as Automation).surfaceHeights(list), points),
    });
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

/** The exported images contain the city only when the city is local or the configuration permits it. */
export async function cityPermitted(folders: ServerFolders): Promise<boolean> {
  return Boolean(folders.localTilesDir || (await loadConfig()).exportCityImage);
}
