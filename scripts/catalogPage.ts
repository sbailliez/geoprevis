import { BUILT_IN_OBJECTS } from "../src/core/catalog.ts";
import type { ObjectDefinition } from "../src/core/model.ts";
import { metersPerSecondToMph } from "../src/core/units.ts";

const mph = (speed: number): string => metersPerSecondToMph(speed).toFixed(0);
const meters = (value: number): string => value.toFixed(value < 10 ? 2 : 1);

function row({ id, name, sizeM, speeds }: ObjectDefinition): string {
  const size = [sizeM.length, sizeM.width, sizeM.height].map(meters).join(" × ");
  const ranges = speeds.map((s) => `${s.name} ${mph(s.minMps)}–${mph(s.maxMps)}`).join(", ");
  return `| ${name} | \`${id}\` | ${size} | ${ranges || "—"} |`;
}

/** The text of docs/reference/catalog.md. A test compares the file with this text. */
export function catalogPage(): string {
  const groups = new Map<string, ObjectDefinition[]>();
  for (const d of BUILT_IN_OBJECTS) groups.set(d.category, [...(groups.get(d.category) ?? []), d]);
  const title = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
  return `${[
    '---\ntitle: "Object Catalog"\n---',
    "# Object Catalog",
    `This page lists the ${BUILT_IN_OBJECTS.length} built-in object types. \`npm run docs:catalog\` writes it from the code, so do not edit it by hand. The sizes are length × width × height in meters. The speeds are in mph.`,
    "In the editor, hold the pointer on a type to see its source and the values that are estimates. [Motion and sources](motion.md) explains how each size is measured.",
    ...[...groups].flatMap(([category, types]) => [
      `## ${title(category)}`,
      ["| Type | ID | Size, m | Usual speeds, mph |", "| --- | --- | --- | --- |", ...types.map(row)].join(
        "\n",
      ),
    ]),
  ].join("\n\n")}\n`;
}
