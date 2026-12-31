import type { LegacyRecord } from "../../src/core/importLegacy.ts";

/** Invented shots in the old format. They have each case that the import must handle. */
export const LEGACY_HTML = `<script>
    const DEFAULT_SHOTS = [
      // Comment with { braces? no }
      { id: "1A", name: "Roof (Tower Right)", lat: 40.75, lon: -73.98, alt_ft: 660, heading: 228, pitch: -6, lens_mm: 24 },
      { id: "1B",  name: "Only in the page",     lat: 40.751, lon: -73.981, alt_ft: -90, heading: 0, pitch: 8, lens_mm: 35 },
      { id: "2A", name: "Old name", lat: 40.752, lon: -73.982, alt_ft: 100, heading: 10, pitch: 0, lens_mm: 24 }
    ];
    let viewer = null;
</script>`;

const camera = { lat: 40.76, lon: -73.99, alt_ft: 200, heading: 278, pitch: 4, lens_mm: 24 };
const end = { lat: 40.761, lon: -73.991, alt_ft: 61, heading: 263, pitch: 6, lens_mm: 24 };
const path = (yaw: number) => ({
  start: { lat: 40.762, lon: -73.99, alt_ft: 149, yaw },
  end: { lat: 40.7625, lon: -73.99, alt_ft: 90, yaw },
});

export const LEGACY_CAMERAS: Record<string, LegacyRecord & { scale_notes?: string[] }> = {
  "1A": { ...camera, scale_notes: ["AW139: 2% H (1392m away)"] },
  "2A": {
    ...camera,
    name: "New name",
    duration_sec: 8,
    cam_end: end,
    subject: { type: "aw139", ...path(270) },
  },
  "2A_end": { ...end, name: "The end view" },
  "3A": { ...camera, name: "Canopy", subject: { type: "canopy", ...path(0) } },
  "4A_end": { ...end, name: "No first shot" },
  "5A": { ...camera, cam_end: end },
  "5A_end": { ...end, heading: 100 },
  "6A": { ...camera, subject: { type: "human", start: path(316).start } },
};
