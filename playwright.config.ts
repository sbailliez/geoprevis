import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  use: {
    viewport: { width: 1400, height: 800 },
    ...(process.env.CI ? {} : { channel: "chrome" }),
    launchOptions: { args: process.env.CI ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] },
    screenshot: "only-on-failure",
  },
});
