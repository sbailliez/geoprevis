import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { createApp } from "../../server/app.ts";
import { GoogleTiles } from "../../server/googleTiles.ts";
import { ProjectStore } from "../../server/projectStore.ts";
import { sampleProject } from "../../server/sampleProject.ts";

const root = join(import.meta.dirname, "..", "..");

test("the command sample shows a city and a shot that plays", async ({ page }) => {
  const dir = join(await mkdtemp(join(tmpdir(), "geoprevis-sample-")), "sample");
  const command = spawn(process.execPath, [join(root, "server", "cli.ts"), "sample", dir, "--port", "0"]);
  try {
    let output = "";
    command.stdout.on("data", (chunk) => {
      output += chunk;
    });
    await expect.poll(() => output, { timeout: 30_000 }).toContain(`-- open ${dir}`);
    await page.goto(/http:\/\/127\.0\.0\.1:\d+/.exec(output)?.[0] ?? "");
    await expect(page.locator(".tiles")).toHaveText("City loaded");
    await expect(page.locator(".current")).toContainText("Helicopter over the park");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.locator(".timeline output")).toHaveText("4.0 / 4.0 s", { timeout: 20_000 });
    await expect(page.locator(".readout")).not.toContainText("⚠");

    await page.getByRole("button", { name: "Next shot" }).click();
    await page.getByRole("button", { name: "Next shot" }).click();
    await expect(page.locator(".readout")).toContainText("impact at");
    await page.getByRole("button", { name: "Moves", exact: true }).click();
    await expect(page.locator(".readout")).toContainText("⚠ Person, 6 ft: goes down at a constant speed");
  } finally {
    command.kill();
  }
});

test("without access to Google, the page tells the 3 ways to see a city", async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), "geoprevis-access-"));
  const store = new ProjectStore(dir);
  await store.create(sampleProject());
  const noRequest = () => Promise.reject(new Error("This test sends no request"));
  const app = createApp({
    store,
    google: new GoogleTiles({}, noRequest, noRequest),
    pageDir: join(root, "dist"),
    cesiumDir: join(root, "node_modules/cesium/Build/Cesium"),
    exportDir: join(dir, "exports"),
  });
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  try {
    await page.goto(`http://127.0.0.1:${(app.address() as AddressInfo).port}`);
    await expect(page.locator(".tiles")).toContainText("GEOPREVIS_GOOGLE_API_KEY");
    await expect(page.locator(".tiles")).toContainText("npm run geoprevis -- city");
    await expect(page.locator(".tiles")).toContainText("npm run geoprevis -- sample");
  } finally {
    app.closeAllConnections();
    app.close();
  }
});
