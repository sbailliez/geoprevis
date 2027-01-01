/** Writes the page with all object types from the catalog. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { catalogPage } from "./catalogPage.ts";

await writeFile(join(import.meta.dirname, "..", "docs", "reference", "catalog.md"), catalogPage());
