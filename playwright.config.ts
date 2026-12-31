import { defineConfig } from "@playwright/test";

/** GitHub has no graphics card. Set SOFTWARE_GL=1 to draw in the same way on your machine. */
const software = Boolean(process.env.CI || process.env.SOFTWARE_GL);

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  timeout: software ? 120_000 : 45_000,
  expect: { timeout: software ? 40_000 : 5_000 },
  forbidOnly: !!process.env.CI,
  use: {
    viewport: software ? { width: 900, height: 620 } : { width: 1400, height: 800 },
    ...(process.env.CI ? {} : { channel: "chrome" }),
    launchOptions: { args: software ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] },
    screenshot: "only-on-failure",
  },
});
