import { defineConfig } from "vite";

export default defineConfig({
  define: { CESIUM_BASE_URL: JSON.stringify("/cesium/") },
  build: { target: "es2024", chunkSizeWarningLimit: 6000 },
  test: { include: ["tests/unit/**/*.test.ts", "tests/server/**/*.test.ts"] },
} as Parameters<typeof defineConfig>[0]);
