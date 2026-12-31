import { define, fromMph, range } from "./catalogVehicles.ts";
import type { ObjectDefinition, Size } from "./model.ts";
import { bird, box, quadruped, size, swimmer } from "./shapes.ts";

const wiki = (page: string): string => `https://en.wikipedia.org/wiki/${page}`;
const inch = (inches: number): number => inches * 0.0254;
const fromKmh = (kmh: number): number => kmh / 3.6;

const ADULT_TERMINAL_MPS = 55;
/** Speed at which the air stops the acceleration: drag coefficient 1, area = length × width, air at sea level. */
const terminal = (massKg: number, { length, width }: Size): number =>
  Math.sqrt((2 * massKg * 9.80665) / (1.225 * length * width));

// People

export const PERSON = size(0.35, 0.55, 1.83);
const MAN = size(0.3, inch(20.04), inch(68.9));
const WOMAN = size(0.28, inch(17.72), inch(63.5));
const TEENAGER = size(0.26, 0.42, 1.68);
const CHILD = size(0.2, 0.3, 1.15);
const SEATED = size(inch(24.29), inch(20.04), inch(36.14 + 16.93));
const WHEELCHAIR = size(inch(48), inch(26), 1.33);
const STROLLER = size(inch(35.4), inch(25.8), inch(43.9));
const GROUP = size(2.3, 4, 1.83);

const CDC = "https://www.cdc.gov/nchs/fastats/body-measurements.htm";
const NCSU =
  "https://ergocenter.ncsu.edu/wp-content/uploads/sites/358/2026/02/01-Anthropometry-Summary-Tables.pdf";
const ADULT_SPEEDS = [
  range("walk", 0.8, 1.8),
  range("jog", 1.8, fromMph(8)),
  range("fast run", fromMph(8), 8),
  range("sprint of a top athlete", 8, 12.42),
];

type Living = Omit<Parameters<typeof define>[0], "category" | "placement">;
const person = (entry: Living): ObjectDefinition =>
  define({ terminalMps: ADULT_TERMINAL_MPS, ...entry, category: "people", placement: "ground" });

const PEOPLE: ObjectDefinition[] = [
  person({
    id: "human",
    name: "Person, 6 ft",
    tags: ["human", "actor"],
    sizeM: PERSON,
    speeds: ADULT_SPEEDS,
    parts: [box(PERSON, "#00ffff")],
  }),
  person({
    id: "man",
    name: "Man, average 5 ft 9 in",
    tags: ["human", "adult"],
    sizeM: MAN,
    speeds: ADULT_SPEEDS,
    source: `${CDC} (height), ${NCSU} (width)`,
    estimates: "depth of the body",
    parts: [box(MAN, "#38bdf8")],
  }),
  person({
    id: "woman",
    name: "Woman, average 5 ft 3.5 in",
    tags: ["human", "adult"],
    sizeM: WOMAN,
    speeds: [...ADULT_SPEEDS.slice(0, 3), range("sprint of a top athlete", 8, 11)],
    source: `${CDC} (height), ${NCSU} (width)`,
    estimates: "depth of the body, sprint speed",
    parts: [box(WOMAN, "#f0abfc")],
  }),
  person({
    id: "teenager",
    name: "Teenager, 15 years",
    tags: ["human", "boy", "girl"],
    sizeM: TEENAGER,
    speeds: [
      range("walk", 0.8, 1.8),
      range("jog", 1.8, fromMph(8)),
      range("fast run", fromMph(8), 7),
      range("sprint of an athlete", 7, 9.5),
    ],
    source: "https://cdc.gov/nchs/pressroom/04news/americans.htm",
    estimates: "width, depth, run and sprint speeds, terminal speed",
    parts: [box(TEENAGER, "#a78bfa")],
  }),
  person({
    id: "child",
    name: "Child, 6 years",
    tags: ["human", "kid", "boy", "girl"],
    sizeM: CHILD,
    terminalMps: 44,
    speeds: [range("walk", 0.5, 1.5), range("run", 1.5, 4), range("sprint", 4, 5.5)],
    source: "https://scienceinsights.org/how-tall-is-a-six-year-old-boys-girls-and-norms/",
    estimates: "width, depth, run and sprint speeds, terminal speed",
    parts: [box(CHILD, "#fde047")],
  }),
  person({
    id: "person-seated",
    name: "Seated person",
    tags: ["human", "sitting", "chair", "bench"],
    sizeM: SEATED,
    speeds: [range("walk", 0.8, 1.8)],
    source: NCSU,
    estimates: "the speed is for a person who walks",
    parts: [
      box(size(0.3, SEATED.width, inch(36.14)), "#38bdf8", {
        y: -SEATED.length / 2 + 0.15,
        bottom: inch(16.93),
      }),
      box(size(SEATED.length, SEATED.width * 0.8, 0.15), "#38bdf8", { bottom: inch(16.93) }),
      box(size(0.15, SEATED.width * 0.8, inch(16.93)), "#38bdf8", { y: SEATED.length / 2 - 0.075 }),
    ],
  }),
  person({
    id: "wheelchair",
    name: "Person in a wheelchair",
    tags: ["human", "disabled"],
    sizeM: WHEELCHAIR,
    speeds: [
      range("usual push", 0, 1.04),
      range("fast push", 1.04, 1.9),
      range("power wheelchair", 1.9, fromMph(8)),
    ],
    source: "https://archive.ada.gov/descript/reg3a/figA3ds.htm",
    estimates: "height, terminal speed",
    parts: [
      box(size(WHEELCHAIR.length * 0.75, WHEELCHAIR.width, inch(30)), "#64748b", {
        y: -WHEELCHAIR.length * 0.125,
      }),
      box(size(0.3, 0.5, WHEELCHAIR.height - inch(19)), "#38bdf8", { y: -0.2, bottom: inch(19) }),
      box(size(WHEELCHAIR.length * 0.3, 0.4, 0.3), "#38bdf8", { y: WHEELCHAIR.length * 0.35, bottom: 0.1 }),
    ],
  }),
  person({
    id: "person-stroller",
    name: "Person with a stroller",
    tags: ["human", "baby", "parent"],
    sizeM: size(1.5, STROLLER.width, WOMAN.height),
    speeds: [range("walk", 0.5, 1.8), range("jog", 1.8, fromMph(8))],
    source:
      "https://buybuybaby.bedbathandbeyond.com/Baby/Oxford-Aluminum-Stroller-with-Bassinet-and-Adjustable-Canopy-35.4-L-x-25.8-W-x-43.9-H/42844322/product.html",
    estimates: "distance between the person and the stroller, terminal speed",
    parts: [
      box(WOMAN, "#f0abfc", { y: -0.75 + WOMAN.length / 2 }),
      box(STROLLER, "#64748b", { y: 0.75 - STROLLER.length / 2 }),
    ],
  }),
  person({
    id: "people-group",
    name: "Group of 10 people",
    tags: ["human", "crowd", "extras"],
    sizeM: GROUP,
    speeds: ADULT_SPEEDS.slice(0, 2),
    terminalMps: undefined,
    estimates: "size of the group: 5 persons wide, 2 rows",
    parts: Array.from({ length: 10 }, (_, i) => {
      const row = i % 2;
      const body = [PERSON, MAN, WOMAN][i % 3] ?? PERSON;
      const y = row ? GROUP.length / 2 - PERSON.length / 2 : -GROUP.length / 2 + PERSON.length / 2;
      return box(body, row ? "#38bdf8" : "#00ffff", { x: (Math.floor(i / 2) - 2) * 0.86, y });
    }),
  }),
];

// Animals. The length is without the tail.

interface Beast extends Omit<Living, "parts" | "sizeM"> {
  dims: [length: number, width: number, height: number];
  color: string;
  massKg: number;
  /** Height of the shoulder, when the head is higher. */
  back?: number;
}
/** The mass gives the terminal speed. */
function beast({ dims, color, massKg, back, ...rest }: Beast): ObjectDefinition {
  const sizeM = size(...dims);
  return define({
    terminalMps: terminal(massKg, sizeM),
    ...rest,
    category: "animals",
    placement: "ground",
    sizeM,
    parts: quadruped(sizeM, color, back),
  });
}

const HORSE_SPEEDS = [
  range("walk", 0.8, fromMph(5)),
  range("trot", fromMph(5), fromMph(10)),
  range("canter", fromMph(10), fromMph(17)),
  range("gallop", fromMph(17), fromMph(30)),
  range("race sprint", fromMph(30), fromMph(55)),
];
const POLICE_HORSE = size(2.4, 0.6, 2.6);
const PIGEON = size(0.33, 0.65, 0.12);
const GULL = size(0.6, 1.38, 0.15);
const HAWK = size(0.55, 1.28, 0.16);

const ANIMALS: ObjectDefinition[] = [
  beast({
    id: "dog",
    name: "Dog, large",
    dims: [0.9, 0.3, 0.65],
    color: "#d6a15c",
    massKg: 30,
    speeds: [range("walk", 0.4, 1.8), range("trot", 1.8, 3), range("run", 3, 10)],
    estimates: "size, terminal speed",
  }),
  beast({
    id: "dog-small",
    name: "Dog, small terrier",
    dims: [0.5, 0.18, 0.42],
    back: 0.32,
    color: "#fde68a",
    massKg: 7,
    speeds: [range("walk", 0.3, 1.3), range("trot", 1.3, 2.5), range("run", 2.5, 8)],
    source: wiki("Jack_Russell_Terrier"),
    estimates: "length, width, height of the head, all speeds",
  }),
  beast({
    id: "cat",
    name: "Cat",
    dims: [0.46, 0.15, 0.25],
    color: "#c08457",
    massKg: 4,
    terminalMps: fromMph(60),
    speeds: [range("walk", 0.2, 1), range("trot", 1, 3), range("run", 3, fromMph(30))],
    source: wiki("Cat"),
    estimates: "width",
  }),
  beast({
    id: "rat",
    name: "Rat",
    dims: [0.22, 0.07, 0.08],
    color: "#78716c",
    massKg: 0.3,
    speeds: [range("walk", 0.1, 1), range("run", 1, fromMph(8))],
    source: wiki("Brown_rat"),
    estimates: "width, height, walk, terminal speed",
  }),
  beast({
    id: "squirrel",
    name: "Gray squirrel",
    dims: [0.265, 0.08, 0.12],
    color: "#a8a29e",
    massKg: 0.5,
    terminalMps: fromMph(30),
    speeds: [range("walk", 0.1, 1.5), range("run", 1.5, fromMph(20))],
    source: wiki("Eastern_gray_squirrel"),
    estimates: "width, height, walk",
  }),
  define({
    id: "pigeon",
    name: "Pigeon",
    category: "animals",
    tags: ["bird"],
    sizeM: PIGEON,
    placement: "any",
    speeds: [
      range("walk, start or landing", 0, fromMph(40)),
      range("usual flight", fromMph(40), fromMph(60)),
      range("racing pigeon", fromMph(60), fromMph(94.3)),
    ],
    source: wiki("Rock_dove"),
    estimates: "height",
    parts: bird(PIGEON, "#94a3b8"),
  }),
  define({
    id: "gull",
    name: "Herring gull",
    category: "animals",
    tags: ["bird", "seagull"],
    sizeM: GULL,
    placement: "any",
    speeds: [
      range("start, landing or glide in wind", 0, 10),
      range("usual flight", 10, 17),
      range("fast flight", 17, 22),
    ],
    source: wiki("American_herring_gull"),
    estimates: "height, limits around the mean speed of 13.4 m/s",
    parts: bird(GULL, "#f8fafc"),
  }),
  define({
    id: "hawk",
    name: "Red-tailed hawk",
    category: "animals",
    tags: ["bird"],
    sizeM: HAWK,
    placement: "any",
    speeds: [
      range("start, landing or glide in wind", 0, fromKmh(32)),
      range("usual flight", fromKmh(32), fromKmh(64)),
      range("dive", fromKmh(64), fromKmh(190)),
    ],
    source: wiki("Red-tailed_hawk"),
    estimates: "height",
    parts: bird(HAWK, "#b45309"),
  }),
  beast({
    id: "horse",
    name: "Horse",
    dims: [2.4, 0.6, 1.65],
    color: "#8b5e3c",
    massKg: 500,
    speeds: HORSE_SPEEDS,
    estimates: "size, terminal speed",
  }),
  define({
    id: "horse-police",
    name: "Police horse with rider",
    category: "animals",
    tags: ["mounted", "nypd"],
    sizeM: POLICE_HORSE,
    placement: "ground",
    speeds: HORSE_SPEEDS.slice(0, 4),
    terminalMps: terminal(600, POLICE_HORSE),
    source:
      "https://gothamgazette.com/government/5109-horses-new-york-city-central-park-carriage-horses-nypd-mounted",
    estimates: "length, width, height of the rider, terminal speed",
    parts: [
      ...quadruped(size(2.4, 0.6, 2.1), "#8b5e3c", 1.6),
      box(size(0.35, 0.51, 1), "#1d4ed8", { y: -0.1, bottom: 1.6 }),
    ],
  }),
  beast({
    id: "cow",
    name: "Cow, Holstein",
    dims: [2.4, 0.63, 1.5],
    color: "#f8fafc",
    massKg: 720,
    tags: ["cattle"],
    speeds: [
      range("walk", 0.3, 1.5),
      range("trot", 1.5, 4),
      range("run", 4, fromMph(17)),
      range("maximum speed", fromMph(17), fromMph(25)),
    ],
    source: `${wiki("Holstein_Friesian")} (height), https://dimensions.com/element/dairy-cows (length, width)`,
    estimates: "trot, terminal speed",
  }),
  beast({
    id: "deer",
    name: "White-tailed deer",
    dims: [1.7, 0.4, 1.5],
    back: 1,
    color: "#b45309",
    massKg: 70,
    speeds: [
      range("walk", 0.3, 1.8),
      range("trot", 1.8, 5),
      range("run", 5, fromMph(30)),
      range("maximum speed", fromMph(30), fromMph(40)),
    ],
    source: wiki("White-tailed_deer"),
    estimates: "width, height of the head, walk, trot, terminal speed",
  }),
  beast({
    id: "bear-black",
    name: "Black bear",
    dims: [1.55, 0.6, 0.85],
    color: "#292524",
    massKg: 120,
    speeds: [
      range("walk", 0.3, 2),
      range("run", 2, fromMph(25)),
      range("maximum speed", fromMph(25), fromMph(30)),
    ],
    source: wiki("American_black_bear"),
    estimates: "width, walk, terminal speed",
  }),
  beast({
    id: "wolf",
    name: "Wolf",
    dims: [1.3, 0.35, 0.82],
    color: "#94a3b8",
    massKg: 40,
    speeds: [
      range("walk", 0.4, 1.8),
      range("trot", 1.8, 4.5),
      range("run", 4.5, fromKmh(56)),
      range("maximum speed", fromKmh(56), fromKmh(64)),
    ],
    source: wiki("Wolf"),
    estimates: "width, walk, trot, terminal speed",
  }),
  beast({
    id: "lion",
    name: "Lion, male",
    dims: [1.96, 0.5, 1.23],
    color: "#d97706",
    massKg: 190,
    speeds: [
      range("walk", 0.4, 1.8),
      range("trot", 1.8, 5),
      range("run", 5, fromKmh(59)),
      range("maximum speed", fromKmh(59), fromKmh(74.1)),
    ],
    source: `${wiki("Lion")} (length), https://ielc.libguides.com/sdzg/factsheets/lions/characteristics (height)`,
    estimates: "width, walk, trot, terminal speed",
  }),
  beast({
    id: "elephant",
    name: "African elephant, male",
    dims: [6, 1.9, 3.2],
    color: "#78716c",
    massKg: 6000,
    speeds: [
      range("walk", 0.4, 2),
      range("fast walk", 2, fromKmh(12.6)),
      range("maximum speed", fromKmh(12.6), 6.8),
    ],
    source: `${wiki("African_bush_elephant")} (height), https://cob.silverchair.com/jeb/article/209/19/3812/16362/The-locomotor-kinematics-of-Asian-and-African (speed)`,
    estimates: "length, width, walk, terminal speed, maximum speed is of an Asian elephant",
  }),
  beast({
    id: "giraffe",
    name: "Giraffe",
    dims: [4.3, 0.82, 5],
    back: 3,
    color: "#fbbf24",
    massKg: 1000,
    speeds: [range("walk", 0.4, 2), range("run", 2, fromKmh(50)), range("sprint", fromKmh(50), fromKmh(60))],
    source: `${wiki("Giraffe")} (height, speed), https://dimensions.com/element/giraffes (length, width)`,
    estimates: "height of the shoulder, walk, terminal speed",
  }),
];

// Sea animals. The width is with the fins.

interface Sea extends Omit<Living, "parts" | "sizeM"> {
  dims: [length: number, width: number, height: number];
  color: string;
  bodyM: number;
}
function sea({ dims, color, bodyM, ...rest }: Sea): ObjectDefinition {
  const sizeM = size(...dims);
  return define({
    ...rest,
    category: "sea animals",
    placement: "any",
    sizeM,
    parts: swimmer(sizeM, color, bodyM),
  });
}

const SEA_ANIMALS: ObjectDefinition[] = [
  sea({
    id: "dolphin",
    name: "Bottlenose dolphin",
    dims: [3, 0.9, 0.75],
    bodyM: 0.5,
    color: "#94a3b8",
    speeds: [
      range("usual swim", 0, fromKmh(11)),
      range("fast swim", fromKmh(11), fromKmh(20)),
      range("short burst", fromKmh(20), fromKmh(35)),
    ],
    source: `${wiki("Common_bottlenose_dolphin")} (length), https://seaworld.org/animals/all-about/bottlenose-dolphin/adaptations/ (speed)`,
    estimates: "width, height",
  }),
  sea({
    id: "shark-white",
    name: "Great white shark",
    dims: [4.6, 1.8, 1.5],
    bodyM: 0.95,
    color: "#64748b",
    speeds: [range("usual swim", 0, fromKmh(4.86)), range("sprint", fromKmh(4.86), fromKmh(24.12))],
    source:
      "https://ocean.si.edu/node/108412 (length), https://en.wikipedia.org/wiki/Great_white_shark (speed)",
    estimates: "width, height",
  }),
  sea({
    id: "whale-humpback",
    name: "Humpback whale",
    dims: [14.5, 10, 3.4],
    bodyM: 3.2,
    color: "#334155",
    speeds: [range("usual swim", 0, fromKmh(15.1)), range("fast swim", fromKmh(15.1), fromKmh(27))],
    source: wiki("Humpback_whale"),
    estimates: "width with the flippers open, height",
  }),
];

export const LIVING: ObjectDefinition[] = [...PEOPLE, ...ANIMALS, ...SEA_ANIMALS];
