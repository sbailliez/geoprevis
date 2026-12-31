import { defineConfig, type Plugin } from "vite";

/**
 * Repairs a fault of Cesium with the Google tiles. A tile replaces its parent only when each piece below it is
 * loaded. Cesium also waits for an empty tile, which has nothing to load. Then a large area stays coarse at each
 * detail setting, for example around the Brooklyn Bridge. The repair lets an empty tile pass the work to its
 * children, and does not wait for an empty tile without children.
 */
const EMPTY_TILE_REPAIRS: Record<string, [from: string, to: string]> = {
  "Cesium3DTilesetTraversal.js": [
    "if (tile.hasTilesetContent || tile.hasImplicitContent) {",
    "if (tile.hasEmptyContent) return true;\n  if (tile.hasTilesetContent || tile.hasImplicitContent) {",
  ],
  "Cesium3DTilesetBaseTraversal.js": [": !traverse;", ": !traverse && !tile.hasEmptyContent;"],
};

function repairEmptyTiles(): Plugin {
  const open = new Set(Object.keys(EMPTY_TILE_REPAIRS));
  return {
    name: "repair-empty-tiles",
    enforce: "pre",
    transform(code, id) {
      const name = id.split("?")[0]?.split("/").at(-1) ?? "";
      const repair = id.includes("@cesium/engine") ? EMPTY_TILE_REPAIRS[name] : undefined;
      if (!repair) return null;
      const [from, to] = repair;
      if (code.split(from).length !== 2)
        this.error(`Cesium changed ${name}. Examine the repair of empty tiles.`);
      open.delete(name);
      return { code: code.replace(from, to), map: null };
    },
    buildEnd(error) {
      if (!error && open.size) this.error(`The repair of empty tiles did not find ${[...open].join(", ")}`);
    },
  };
}

export default defineConfig({
  plugins: [repairEmptyTiles()],
  define: { CESIUM_BASE_URL: JSON.stringify("/cesium/") },
  build: { target: "es2024", chunkSizeWarningLimit: 6000 },
  test: { include: ["tests/unit/**/*.test.ts", "tests/server/**/*.test.ts"] },
} as Parameters<typeof defineConfig>[0]);
