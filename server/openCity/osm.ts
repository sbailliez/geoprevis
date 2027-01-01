import { z } from "zod";
import type { Area, Plane } from "./area.ts";
import { BusyError, cached, download, type Net } from "./download.ts";
import { cleanRing, inRing, type Point, type Polygon, type Ring } from "./polygon.ts";
import type { Tags } from "./tags.ts";

export const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
/**
 * The requests use fixed parts of the map. Thus a second area near the first one uses the same files of the cache.
 * A part is 2.8 km from south to north.
 */
const PART_DEGREES = 0.025;
const PAUSE_MS = 2000;
const MAX_ANSWER_BYTES = 150e6;
const MAX_POINTS = 50_000;

const ROADS = "motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street";
const QUERY = `(
way[building];relation[building][type=multipolygon];
way["building:part"];relation["building:part"][type=multipolygon];
way["bridge:support"];
way[natural~"^(water|coastline)$"];relation[natural=water][type=multipolygon];
way[waterway=riverbank];relation[waterway=riverbank][type=multipolygon];
way[leisure~"^(park|garden|pitch|golf_course)$"];relation[leisure~"^(park|garden|golf_course)$"][type=multipolygon];
way[landuse~"^(grass|cemetery|recreation_ground|forest|meadow)$"];relation[landuse~"^(cemetery|forest)$"][type=multipolygon];
way[natural=wood];
way[man_made~"^(bridge|pier)$"];relation[man_made~"^(bridge|pier)$"][type=multipolygon];
way[highway~"^(${ROADS})(_link)?$"];
);
out body geom;`;

const Place = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
const Geometry = z.array(Place).max(MAX_POINTS);
const Element = z.object({
  type: z.enum(["way", "relation"]),
  id: z.int().positive(),
  tags: z.record(z.string(), z.string()).default({}),
  nodes: z.array(z.int()).max(MAX_POINTS).optional(),
  geometry: Geometry.optional(),
  members: z
    .array(z.object({ type: z.string(), role: z.string().default(""), geometry: Geometry.optional() }))
    .max(10_000)
    .optional(),
});
type Element = z.infer<typeof Element>;
const Answer = z.object({ elements: z.array(z.unknown()), remark: z.string().optional() });

/** An area on the map. A multipolygon can have more than one polygon. */
export interface Shape {
  id: number;
  tags: Tags;
  polygons: Polygon[];
}

/** A road or a coastline. */
export interface Line {
  id: number;
  tags: Tags;
  nodes: number[];
  points: Point[];
}

export interface MapData {
  buildings: Shape[];
  parts: Shape[];
  water: Shape[];
  parks: Shape[];
  piers: Shape[];
  bridges: Shape[];
  roads: Line[];
  coast: Line[];
  /** The elements that are not correct. */
  skipped: { buildings: number; others: number };
}

export function mapParts(area: Area): Area[] {
  // The meridians come together in the north and in the south.
  const widest = Math.max(Math.abs(area.south), Math.abs(area.north));
  const width = PART_DEGREES * 2 ** Math.round(Math.log2(0.75 / Math.cos((widest * Math.PI) / 180)));
  const parts: Area[] = [];
  for (let row = Math.floor(area.south / PART_DEGREES); row * PART_DEGREES < area.north; row++)
    for (let column = Math.floor(area.west / width); column * width < area.east; column++)
      parts.push({
        south: row * PART_DEGREES,
        west: column * width,
        north: (row + 1) * PART_DEGREES,
        east: (column + 1) * width,
      });
  return parts;
}

/** Downloads the map, one request at a time. The public servers are for occasional use. */
export async function loadMap(
  net: Net,
  area: Area,
  cacheDir: string,
  url: string,
): Promise<{ elements: unknown[]; requests: number }> {
  const parts = mapParts(area);
  const elements: unknown[] = [];
  let requests = 0;
  for (const [i, { south, west, north, east }] of parts.entries()) {
    const box = [south, west, north, east].map((value) => value.toFixed(5));
    const query = `[out:json][timeout:150][maxsize:536870912][bbox:${box.join(",")}];\n${QUERY}`;
    const body = new URLSearchParams({ data: query });
    const { value, downloaded } = await cached(
      cacheDir,
      `map-${box.join("_")}.json`,
      readAnswer,
      async () => {
        if (requests) await net.wait(PAUSE_MS);
        net.log(`Map data: part ${i + 1} of ${parts.length}`);
        requests += 1;
        // The server can send the code 200 and then stop with an error in the text.
        return download(net, url, MAX_ANSWER_BYTES, { method: "POST", body }, readAnswer);
      },
      // A server with the map of one country gives an empty answer for a different country.
      (found) => found.length > 0,
    );
    if (downloaded) net.log(`  ${value.length} elements`);
    for (const element of value) elements.push(element);
  }
  return { elements, requests };
}

function readAnswer(bytes: Buffer): unknown[] {
  let json: unknown;
  try {
    json = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new BusyError("the answer of the map server is not correct JSON");
  }
  const answer = Answer.safeParse(json);
  if (!answer.success) throw new BusyError("the answer of the map server has an unknown format");
  // The server writes a remark when it stops before the end.
  if (/error|timed out|memory/i.test(answer.data.remark ?? ""))
    throw new BusyError("the map server stopped before the end");
  return answer.data.elements;
}

/** Sorts the elements. An element that is not correct is counted and not used. */
export function readMap(elements: unknown[], plane: Plane): MapData {
  const data: MapData = {
    buildings: [],
    parts: [],
    water: [],
    parks: [],
    piers: [],
    bridges: [],
    roads: [],
    coast: [],
    skipped: { buildings: 0, others: 0 },
  };
  const seen = new Set<string>();
  for (const value of elements) {
    const parsed = Element.safeParse(value);
    if (!parsed.success) {
      const tags = (value as { tags?: Tags } | null)?.tags;
      data.skipped[tags?.building || tags?.["building:part"] ? "buildings" : "others"] += 1;
      continue;
    }
    const element = parsed.data;
    const key = `${element.type}${element.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    addElement(element, plane, data);
  }
  return data;
}

const isSet = (value: string | undefined): boolean => value !== undefined && value !== "no";

function addElement(element: Element, plane: Plane, data: MapData): void {
  const { id, tags } = element;
  const isBuilding = isSet(tags.building) || isSet(tags["building:part"]) || isSet(tags["bridge:support"]);
  if (!isBuilding && (isSet(tags.highway) || tags.natural === "coastline")) {
    const { nodes, geometry } = element;
    if (element.type !== "way" || !nodes || !geometry || nodes.length !== geometry.length || nodes.length < 2)
      data.skipped.others += 1;
    else {
      const points = geometry.map((place) => plane.toPlane(place));
      (isSet(tags.highway) ? data.roads : data.coast).push({ id, tags, nodes, points });
    }
    return;
  }
  // A river below a bridge frequently has a negative layer. It is open water.
  if (tags.location === "underground" || isSet(tags.tunnel) || (isBuilding && Number(tags.layer) < 0)) return;
  const target = isSet(tags["building:part"])
    ? data.parts
    : isBuilding
      ? data.buildings
      : tags.man_made === "bridge"
        ? data.bridges
        : tags.man_made === "pier"
          ? data.piers
          : tags.natural === "water" || tags.waterway === "riverbank"
            ? data.water
            : data.parks;
  const polygons = element.type === "way" ? wayPolygon(element, plane) : relationPolygons(element, plane);
  if (polygons.length) target.push({ id, tags, polygons });
  // A pier can be a line. It is not an error.
  else if (isBuilding) data.skipped.buildings += 1;
  else if (tags.man_made !== "pier") data.skipped.others += 1;
}

type Places = z.infer<typeof Geometry>;
const same = (a: Places[number] | undefined, b: Places[number] | undefined): boolean =>
  a !== undefined && b !== undefined && a.lat === b.lat && a.lon === b.lon;

const closedRing = (places: Places, plane: Plane): Ring | undefined =>
  places.length > 3 && same(places[0], places.at(-1))
    ? cleanRing(places.map((place) => plane.toPlane(place)))
    : undefined;

function wayPolygon({ geometry = [] }: Element, plane: Plane): Polygon[] {
  const outer = closedRing(geometry, plane);
  return outer ? [{ outer, holes: [] }] : [];
}

function relationPolygons({ members = [] }: Element, plane: Plane): Polygon[] {
  const ways = members.filter((member) => member.type === "way");
  const rings = (isHole: boolean): Ring[] | undefined => {
    const lines = ways.filter((way) => (way.role === "inner") === isHole).map((way) => way.geometry ?? []);
    const joined = joinPlaces(lines);
    const found = joined.map((places) => closedRing(places, plane));
    return found.every((ring) => ring !== undefined) ? found : undefined;
  };
  const outers = rings(false);
  // A hole that is not closed changes less than a building that is not there.
  const holes = rings(true) ?? [];
  if (!outers) return [];
  return outers.map((outer) => ({
    outer,
    holes: holes.filter((hole) => inRing(hole[0] as Point, outer) && hole !== outer),
  }));
}

/** Joins lines with common ends into rings. The direction of a line has no meaning in a multipolygon. */
function joinPlaces(lines: Places[]): Places[] {
  const open = lines.filter((line) => line.length > 1).map((line) => [...line]);
  const joined: Places[] = [];
  while (open.length) {
    const line = open.pop() as Places;
    while (!same(line[0], line.at(-1))) {
      const end = line.at(-1);
      const index = open.findIndex((other) => same(other[0], end) || same(other.at(-1), end));
      const next = open[index];
      if (!next) break;
      open.splice(index, 1);
      if (!same(next[0], end)) next.reverse();
      for (const place of next.slice(1)) line.push(place);
    }
    joined.push(line);
  }
  return joined;
}
