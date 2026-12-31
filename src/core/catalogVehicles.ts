import type { ObjectDefinition } from "./model.ts";
import { airplane, block, flyingWing, helicopter, type ShipLayout, ship, size, truck } from "./shapes.ts";

export const fromMph = (mph: number): number => mph * 0.44704;
export const fromKnots = (knots: number): number => (knots * 1852) / 3600;
export const range = (name: string, minMps: number, maxMps: number) => ({ name, minMps, maxMps });
const ft = (feet: number, inches = 0): number => (feet + inches / 12) * 0.3048;
const inch = (inches: number): number => inches * 0.0254;
const wiki = (page: string): string => `https://en.wikipedia.org/wiki/${page}`;

/** Speed of sound at 11 km. The highest Mach number of a jet is for this height. */
const MACH_MPS = 295;

type Entry = Omit<ObjectDefinition, "shape" | "tags"> & {
  tags?: string[];
  parts: ObjectDefinition["shape"]["parts"];
};
export const define = ({ parts, tags = [], ...rest }: Entry): ObjectDefinition => ({
  ...rest,
  tags,
  shape: { kind: "parts", parts },
});

type Dimensions = [length: number, width: number, height: number];

// Road vehicles

export const CAR_SPEEDS = [
  range("heavy city traffic", 0, fromMph(7)),
  range("city street", fromMph(7), fromMph(25)),
  range("fast road", fromMph(25), fromMph(75)),
];
const HEAVY_SPEEDS = [
  range("heavy city traffic", 0, fromMph(7)),
  range("city street", fromMph(7), fromMph(25)),
  range("fast road", fromMph(25), fromMph(65)),
];

interface Road {
  id: string;
  name: string;
  category: "cars" | "trucks" | "buses" | "military vehicles";
  dims: Dimensions;
  color: string;
  source?: string;
  estimates?: string;
  tags?: string[];
  cabM?: number;
  topMph?: number;
}
function road({ dims, color, cabM, topMph, ...rest }: Road): ObjectDefinition {
  const sizeM = size(...dims);
  const speeds = rest.category === "cars" ? CAR_SPEEDS : HEAVY_SPEEDS;
  return define({
    ...rest,
    sizeM,
    placement: "ground",
    speeds: topMph ? [...speeds.slice(0, 2), range("fast road", fromMph(25), fromMph(topMph))] : speeds,
    parts: cabM ? truck(sizeM, color, cabM) : block(sizeM, color),
  });
}

const ROAD: ObjectDefinition[] = [
  road({
    id: "pickup",
    name: "Pickup, Ford F-150 crew cab",
    category: "cars",
    dims: [inch(231.7), inch(79.9), inch(77)],
    color: "#64748b",
    source: wiki("Ford_F-Series_(fourteenth_generation)"),
    tags: ["truck"],
  }),
  road({
    id: "van-sprinter",
    name: "Delivery van, Sprinter",
    category: "cars",
    dims: [6.945, 2.02, 2.8],
    color: "#cbd5e1",
    source: wiki("Mercedes-Benz_Sprinter"),
    estimates: "width",
  }),
  road({
    id: "box-truck",
    name: "Moving truck, 26 ft box",
    category: "trucks",
    dims: [10.2, 2.59, ft(12)],
    color: "#fb923c",
    cabM: 2,
    source: "https://www.uhaul.com/Trucks/26ft-Moving-Truck/FN",
    estimates: "length and width",
  }),
  road({
    id: "semi-trailer",
    name: "Semi truck with 53 ft trailer",
    category: "trucks",
    dims: [ft(72), ft(8.5), ft(13.5)],
    color: "#f1f5f9",
    cabM: 5,
    source: "https://haletrailer.com/blog/dimensions-53-trailer",
    tags: ["18-wheeler", "lorry"],
  }),
  road({
    id: "garbage-truck",
    name: "Garbage truck, rear loader",
    category: "trucks",
    dims: [ft(23.5), 2.6, ft(11, 7)],
    color: "#a3e635",
    cabM: 2,
    source:
      "https://www.seattle.gov/documents/Departments/SPU/Services/Garbage/Solid-Waste-Truck-Specifications_2019-2029.pdf",
    estimates: "width",
  }),
  road({
    id: "fire-engine",
    name: "Fire engine, pumper",
    category: "trucks",
    dims: [ft(33), inch(100), ft(10.5)],
    color: "#ef4444",
    cabM: 3,
    source: "https://www.jdpower.com/cars/shopping-guides/what-are-the-dimensions-of-firetrucks",
  }),
  road({
    id: "ladder-truck",
    name: "Fire truck with ladder",
    category: "trucks",
    dims: [ft(40), inch(100), ft(11.5)],
    color: "#dc2626",
    cabM: 3,
    source: "https://www.jdpower.com/cars/shopping-guides/what-are-the-dimensions-of-firetrucks",
    estimates: "height",
  }),
  road({
    id: "concrete-mixer",
    name: "Concrete mixer truck",
    category: "trucks",
    dims: [9, 2.6, 3.9],
    color: "#f59e0b",
    cabM: 2.2,
    estimates: "all sizes",
  }),
  road({
    id: "dump-truck",
    name: "Dump truck",
    category: "trucks",
    dims: [8.5, 2.6, 3.4],
    color: "#eab308",
    cabM: 2.4,
    estimates: "all sizes",
  }),
  road({
    id: "bus-articulated",
    name: "Articulated bus, 60 ft",
    category: "buses",
    dims: [ft(60, 10), inch(102), ft(11, 1)],
    color: "#2563eb",
    source: wiki("New_Flyer_Xcelsior"),
  }),
  road({
    id: "coach",
    name: "Coach, Prevost H3-45",
    category: "buses",
    dims: [ft(45), inch(101.5), inch(133.875)],
    color: "#94a3b8",
    source: wiki("Prevost_H3-45"),
    tags: ["motorcoach"],
  }),
  road({
    id: "school-bus",
    name: "School bus",
    category: "buses",
    dims: [inch(476), inch(96), inch(122)],
    color: "#fbbf24",
    source: "https://californiahvip.org/wp-content/uploads/2020/09/AL-MY23-LIONC-Spec-Sheet-240116.pdf",
  }),
  road({
    id: "bus-double-decker",
    name: "Double-decker bus, London",
    category: "buses",
    dims: [11.23, 2.52, 4.39],
    color: "#dc2626",
    source: wiki("New_Routemaster"),
  }),
  road({
    id: "minibus",
    name: "Minibus, Ford Transit",
    category: "buses",
    dims: [inch(263.9), inch(81.3), inch(108)],
    color: "#e2e8f0",
    source: wiki("Ford_Transit"),
    estimates: "exact version",
  }),
  road({
    id: "humvee",
    name: "Humvee",
    category: "military vehicles",
    dims: [ft(15), ft(7, 1), ft(6)],
    color: "#78716c",
    topMph: 70,
    source: wiki("Humvee"),
  }),
  road({
    id: "tank-m1",
    name: "Tank, M1 Abrams",
    category: "military vehicles",
    dims: [ft(32.04), ft(12), ft(8)],
    color: "#a8a29e",
    topMph: 45,
    source: wiki("M1_Abrams"),
  }),
];

// Aircraft with wings

interface Plane {
  id: string;
  name: string;
  category?: "civil aircraft" | "military aircraft";
  dims: Dimensions;
  bodyM: number;
  slowKt: number;
  cruiseKt: number;
  maxKt?: number;
  mach?: number;
  source: string;
  estimates?: string;
  color?: string;
  tags?: string[];
  wing?: "tail-less";
}
function plane(entry: Plane): ObjectDefinition {
  const {
    dims,
    bodyM,
    slowKt,
    cruiseKt,
    maxKt,
    mach,
    wing,
    color,
    estimates,
    category = "civil aircraft",
    ...rest
  } = entry;
  const sizeM = size(...dims);
  const paint = color ?? (category === "civil aircraft" ? "#f1f5f9" : "#94a3b8");
  const speeds = [
    range("approach", fromKnots(slowKt), fromKnots(slowKt * 1.4)),
    range("flight", fromKnots(slowKt * 1.4), fromKnots(cruiseKt)),
  ];
  const top = mach ? mach * MACH_MPS : fromKnots(maxKt ?? cruiseKt);
  if (top > fromKnots(cruiseKt))
    speeds.push(range(mach ? "maximum speed at high altitude" : "maximum speed", fromKnots(cruiseKt), top));
  return define({
    ...rest,
    category,
    sizeM,
    placement: "any",
    slowestMps: fromKnots(slowKt),
    speeds,
    estimates: estimates ?? "approach and slowest speed",
    parts: wing ? flyingWing(sizeM, paint) : airplane(sizeM, paint, bodyM),
  });
}
const military = "military aircraft";

const PLANES: ObjectDefinition[] = [
  plane({
    id: "cessna-172",
    name: "Cessna 172",
    dims: [ft(27, 2), ft(36, 1), ft(8, 11)],
    bodyM: 1.2,
    slowKt: 40,
    cruiseKt: 124,
    maxKt: 126,
    source: "https://www.aopa.org/go-fly/aircraft-and-ownership/aircraft-guide/aircraft/cessna-172",
    estimates: "approach speed",
    tags: ["small airplane"],
  }),
  plane({
    id: "piper-pa28",
    name: "Piper PA-28 Cherokee",
    dims: [ft(23, 3.6), ft(30), ft(7, 3.6)],
    bodyM: 1.2,
    slowKt: 47,
    cruiseKt: 108,
    maxKt: 123,
    source: wiki("Piper_PA-28_Cherokee"),
    estimates: "approach speed",
    tags: ["small airplane"],
  }),
  plane({
    id: "cirrus-sr22",
    name: "Cirrus SR22",
    dims: [ft(26), ft(38, 4), ft(8, 11)],
    bodyM: 1.3,
    slowKt: 60,
    cruiseKt: 183,
    source: wiki("Cirrus_SR22"),
    estimates: "approach speed",
    tags: ["small airplane"],
  }),
  plane({
    id: "king-air-350",
    name: "Beechcraft King Air 350",
    dims: [14.22, 17.65, 4.37],
    bodyM: 1.6,
    slowKt: 85,
    cruiseKt: 300,
    source: wiki("Beechcraft_Super_King_Air"),
    estimates: "all speeds",
  }),
  plane({
    id: "gulfstream-g650",
    name: "Gulfstream G650 business jet",
    dims: [ft(99, 9), ft(99, 7), ft(25, 8)],
    bodyM: 2.7,
    slowKt: 105,
    cruiseKt: 488,
    source: wiki("Gulfstream_G650/G700/G800"),
    estimates: "all speeds",
    tags: ["private jet"],
  }),
  plane({
    id: "atr-72",
    name: "ATR 72",
    dims: [27.17, 27.05, 7.65],
    bodyM: 2.8,
    slowKt: 95,
    cruiseKt: 275,
    source: wiki("ATR_72"),
    estimates: "all speeds",
    tags: ["turboprop"],
  }),
  plane({
    id: "crj-900",
    name: "Bombardier CRJ900",
    dims: [36.2, 24.9, 7.5],
    bodyM: 2.7,
    slowKt: 115,
    cruiseKt: 447,
    maxKt: 470,
    source: wiki("Bombardier_CRJ700_series"),
  }),
  plane({
    id: "embraer-175",
    name: "Embraer E175",
    dims: [31.67, 26, 9.86],
    bodyM: 3,
    slowKt: 110,
    cruiseKt: 447,
    source: wiki("Embraer_E-Jet_family"),
    estimates: "all speeds",
  }),
  plane({
    id: "boeing-737-800",
    name: "Boeing 737-800",
    dims: [39.5, 34.3, 12.5],
    bodyM: 3.8,
    slowKt: 110,
    cruiseKt: 453,
    maxKt: 470,
    source: "https://www.boeing.com/commercial/737ng",
    estimates: "all speeds",
    tags: ["airliner"],
  }),
  plane({
    id: "airbus-a320neo",
    name: "Airbus A320neo",
    dims: [37.57, 35.8, 11.76],
    bodyM: 3.95,
    slowKt: 110,
    cruiseKt: 447,
    maxKt: 470,
    source: wiki("Airbus_A320neo_family"),
    estimates: "all speeds",
    tags: ["airliner"],
  }),
  plane({
    id: "boeing-787-9",
    name: "Boeing 787-9",
    dims: [62.81, 60.12, 17.09],
    bodyM: 5.77,
    slowKt: 120,
    cruiseKt: 488,
    maxKt: 516,
    source: wiki("Boeing_787_Dreamliner"),
    estimates: "all speeds",
    tags: ["airliner", "wide body"],
  }),
  plane({
    id: "airbus-a350-900",
    name: "Airbus A350-900",
    dims: [66.8, 64.75, 17.05],
    bodyM: 5.96,
    slowKt: 120,
    cruiseKt: 488,
    maxKt: 513,
    source: wiki("Airbus_A350"),
    estimates: "height, approach and slowest speed",
    tags: ["airliner", "wide body"],
  }),
  plane({
    id: "boeing-777-300er",
    name: "Boeing 777-300ER",
    dims: [73.86, 64.8, 18.85],
    bodyM: 6.2,
    slowKt: 125,
    cruiseKt: 482,
    maxKt: 510,
    source: wiki("Boeing_777"),
    estimates: "all speeds",
    tags: ["airliner", "wide body"],
  }),
  plane({
    id: "boeing-747-8",
    name: "Boeing 747-8",
    dims: [ft(250, 2), ft(224, 5), ft(64)],
    bodyM: 6.5,
    slowKt: 130,
    cruiseKt: 490,
    maxKt: 516,
    source: wiki("Boeing_747-8"),
    estimates: "all speeds",
    tags: ["airliner", "jumbo"],
  }),
  plane({
    id: "airbus-a380",
    name: "Airbus A380",
    dims: [72.72, 79.75, 24.09],
    bodyM: 7.14,
    slowKt: 120,
    cruiseKt: 488,
    maxKt: 511,
    source: wiki("Airbus_A380"),
    estimates: "all speeds",
    tags: ["airliner", "double deck"],
  }),

  plane({
    id: "f-16",
    name: "F-16 Fighting Falcon",
    category: military,
    dims: [ft(49, 5), ft(32, 8), ft(16)],
    bodyM: 1.6,
    slowKt: 120,
    cruiseKt: 504,
    mach: 2.05,
    source: wiki("General_Dynamics_F-16_Fighting_Falcon"),
    tags: ["fighter"],
  }),
  plane({
    id: "f-15",
    name: "F-15 Eagle",
    category: military,
    dims: [ft(63, 9), ft(42, 10), ft(18, 6)],
    bodyM: 2.4,
    slowKt: 120,
    cruiseKt: 496,
    mach: 2.5,
    source: wiki("McDonnell_Douglas_F-15_Eagle"),
    tags: ["fighter"],
  }),
  plane({
    id: "f-18e",
    name: "F/A-18E Super Hornet",
    category: military,
    dims: [18.31, 13.62, 4.88],
    bodyM: 2.2,
    slowKt: 129,
    cruiseKt: 482,
    mach: 1.6,
    source: wiki("Boeing_F/A-18E/F_Super_Hornet"),
    estimates: "approach and maximum speed",
    tags: ["fighter", "navy"],
  }),
  plane({
    id: "f-22",
    name: "F-22 Raptor",
    category: military,
    dims: [18.92, 13.56, 5.08],
    bodyM: 2.6,
    slowKt: 120,
    cruiseKt: 500,
    mach: 2.25,
    source: wiki("Lockheed_Martin_F-22_Raptor"),
    estimates: "approach, slowest and cruise speed",
    tags: ["fighter", "stealth"],
  }),
  plane({
    id: "f-35a",
    name: "F-35A Lightning II",
    category: military,
    dims: [ft(51.4), ft(35), ft(14.4)],
    bodyM: 2.4,
    slowKt: 125,
    cruiseKt: 500,
    mach: 1.6,
    source: wiki("Lockheed_Martin_F-35_Lightning_II"),
    estimates: "approach, slowest and cruise speed",
    tags: ["fighter", "stealth"],
  }),
  plane({
    id: "a-10",
    name: "A-10 Thunderbolt II",
    category: military,
    dims: [16.26, 17.53, 4.47],
    bodyM: 1.5,
    slowKt: 120,
    cruiseKt: 300,
    maxKt: 381,
    source: wiki("Fairchild_Republic_A-10_Thunderbolt_II"),
    estimates: "approach speed",
    tags: ["warthog"],
  }),
  plane({
    id: "eurofighter",
    name: "Eurofighter Typhoon",
    category: military,
    dims: [15.96, 10.95, 5.28],
    bodyM: 1.8,
    slowKt: 115,
    cruiseKt: 500,
    mach: 2.35,
    source: wiki("Eurofighter_Typhoon"),
    estimates: "approach, slowest and cruise speed",
    tags: ["fighter"],
  }),
  plane({
    id: "rafale",
    name: "Dassault Rafale",
    category: military,
    dims: [15.27, 10.9, 5.34],
    bodyM: 1.8,
    slowKt: 115,
    cruiseKt: 500,
    mach: 1.8,
    source: wiki("Dassault_Rafale"),
    estimates: "all speeds",
    tags: ["fighter"],
  }),
  plane({
    id: "mig-29",
    name: "MiG-29",
    category: military,
    dims: [17.32, 11.36, 4.73],
    bodyM: 2,
    slowKt: 125,
    cruiseKt: 500,
    mach: 2.3,
    source: wiki("Mikoyan_MiG-29"),
    estimates: "approach, slowest and cruise speed",
    tags: ["fighter"],
  }),
  plane({
    id: "su-27",
    name: "Sukhoi Su-27",
    category: military,
    dims: [21.9, 14.7, 5.92],
    bodyM: 2.4,
    slowKt: 125,
    cruiseKt: 500,
    mach: 2.35,
    source: wiki("Sukhoi_Su-27"),
    estimates: "approach, slowest and cruise speed",
    tags: ["fighter"],
  }),
  plane({
    id: "b-2",
    name: "B-2 Spirit",
    category: military,
    dims: [21, 52.4, 5.18],
    bodyM: 4,
    slowKt: 120,
    cruiseKt: 487,
    maxKt: 550,
    wing: "tail-less",
    color: "#475569",
    source: wiki("Northrop_B-2_Spirit"),
    tags: ["bomber", "stealth"],
  }),
  plane({
    id: "b-52",
    name: "B-52 Stratofortress",
    category: military,
    dims: [48.5, 56.4, 12.4],
    bodyM: 3.2,
    slowKt: 125,
    cruiseKt: 442,
    maxKt: 565,
    source: wiki("Boeing_B-52_Stratofortress"),
    tags: ["bomber"],
  }),
  plane({
    id: "b-1b",
    name: "B-1B Lancer, wings forward",
    category: military,
    dims: [ft(146), ft(137), ft(34)],
    bodyM: 3.5,
    slowKt: 140,
    cruiseKt: 500,
    maxKt: 721,
    source: wiki("Rockwell_B-1_Lancer"),
    estimates: "approach, slowest and cruise speed",
    tags: ["bomber"],
  }),
  plane({
    id: "c-130j",
    name: "C-130J Hercules",
    category: military,
    dims: [ft(97, 9), ft(132, 7), ft(38, 10)],
    bodyM: 4.3,
    slowKt: 100,
    cruiseKt: 348,
    maxKt: 362,
    source: wiki("Lockheed_Martin_C-130J_Super_Hercules"),
    tags: ["cargo"],
  }),
  plane({
    id: "c-17",
    name: "C-17 Globemaster III",
    category: military,
    dims: [ft(174), ft(169, 9.6), ft(55, 1)],
    bodyM: 6.8,
    slowKt: 110,
    cruiseKt: 450,
    source: wiki("Boeing_C-17_Globemaster_III"),
    tags: ["cargo"],
  }),
  plane({
    id: "kc-135",
    name: "KC-135 Stratotanker",
    category: military,
    dims: [ft(136, 3), ft(130, 10), ft(41, 8)],
    bodyM: 3.7,
    slowKt: 120,
    cruiseKt: 461,
    maxKt: 504,
    source: wiki("Boeing_KC-135_Stratotanker"),
    tags: ["tanker"],
  }),
  plane({
    id: "mq-9",
    name: "MQ-9 Reaper drone",
    category: military,
    dims: [11, 20, 3.81],
    bodyM: 1.1,
    slowKt: 70,
    cruiseKt: 169,
    maxKt: 260,
    source: wiki("General_Atomics_MQ-9_Reaper"),
    tags: ["drone", "uav"],
  }),
];

// Helicopters

interface Heli {
  id: string;
  name: string;
  category?: "civil aircraft" | "military aircraft";
  /** Length with turning rotors. */
  lengthM: number;
  rotorM: number;
  heightM: number;
  bodyM: number;
  cruiseKt: number;
  maxKt: number;
  climbMps?: number;
  source: string;
  estimates?: string;
  rotors?: number[];
  widthM?: number;
}
function heli(entry: Heli): ObjectDefinition {
  const {
    lengthM,
    rotorM,
    heightM,
    bodyM,
    cruiseKt,
    maxKt,
    rotors,
    widthM,
    category = "civil aircraft",
    ...rest
  } = entry;
  const sizeM = size(lengthM, widthM ?? rotorM, heightM);
  return define({
    ...rest,
    category,
    tags: ["helicopter"],
    sizeM,
    placement: "any",
    speeds: [
      range("hover or approach", 0, fromKnots(60)),
      range("cruise", fromKnots(60), fromKnots(cruiseKt)),
      range("maximum speed", fromKnots(cruiseKt), fromKnots(maxKt)),
    ],
    parts: helicopter(sizeM, category === "civil aircraft" ? "#38bdf8" : "#78716c", rotorM, bodyM, rotors),
  });
}

const HELICOPTERS: ObjectDefinition[] = [
  heli({
    id: "robinson-r44",
    name: "Robinson R44",
    lengthM: ft(38, 3),
    rotorM: ft(33),
    heightM: ft(10, 9),
    bodyM: 1.3,
    cruiseKt: 109,
    maxKt: 130,
    source: wiki("Robinson_R44"),
  }),
  heli({
    id: "bell-206",
    name: "Bell 206 JetRanger",
    lengthM: ft(38, 9.5),
    rotorM: ft(33, 4),
    heightM: ft(9, 6.5),
    bodyM: 1.4,
    cruiseKt: 120,
    maxKt: 122,
    climbMps: 6.9,
    source: wiki("Bell_206"),
  }),
  heli({
    id: "h125",
    name: "Airbus H125, AStar",
    lengthM: 12.94,
    rotorM: 10.7,
    heightM: 3.145,
    bodyM: 1.8,
    cruiseKt: 132,
    maxKt: 155,
    climbMps: 8.5,
    source: wiki("Eurocopter_AS350_Écureuil"),
    estimates: "length with turning rotors, maximum speed",
  }),
  heli({
    id: "h135",
    name: "Airbus H135",
    lengthM: 12.16,
    rotorM: 10.2,
    heightM: 3.51,
    bodyM: 1.6,
    cruiseKt: 137,
    maxKt: 155,
    climbMps: 7.62,
    source: wiki("Eurocopter_EC135"),
    estimates: "length with turning rotors, maximum speed",
  }),
  heli({
    id: "uh-60",
    name: "UH-60 Black Hawk",
    category: military,
    lengthM: ft(64, 10),
    rotorM: ft(53, 8),
    heightM: ft(16, 10),
    bodyM: ft(7, 9),
    cruiseKt: 152,
    maxKt: 159,
    climbMps: 8.4,
    source: wiki("Sikorsky_UH-60_Black_Hawk"),
  }),
  heli({
    id: "ah-64",
    name: "AH-64 Apache",
    category: military,
    lengthM: 17.73,
    rotorM: 14.63,
    heightM: 3.87,
    bodyM: 1.6,
    cruiseKt: 143,
    maxKt: 158,
    source: wiki("Boeing_AH-64_Apache"),
  }),
  heli({
    id: "ch-47",
    name: "CH-47 Chinook",
    category: military,
    lengthM: ft(98, 10.7),
    rotorM: ft(60),
    heightM: ft(18, 7.8),
    bodyM: ft(12, 5),
    cruiseKt: 157,
    maxKt: 170,
    climbMps: 7.7,
    rotors: [5.9, -5.9],
    source: wiki("Boeing_CH-47_Chinook"),
  }),
  define({
    id: "v-22",
    name: "V-22 Osprey",
    category: military,
    tags: ["tiltrotor"],
    sizeM: size(ft(57, 4), ft(84, 6.8), ft(22, 1)),
    placement: "any",
    speeds: [
      range("hover or change to flight", 0, fromKnots(110)),
      range("flight", fromKnots(110), fromKnots(275)),
    ],
    source: wiki("Bell_Boeing_V-22_Osprey"),
    parts: [
      ...airplane(size(ft(57, 4), ft(45, 10), ft(17, 7)), "#78716c", 2.6),
      ...[-1, 1].map((side) => ({
        kind: "cylinder" as const,
        radius: ft(38, 1) / 2,
        height: 0.15,
        center: [side * ft(23.2), 0, ft(22, 1) - 0.1] as [number, number, number],
        color: "#ffff00",
        opacity: 0.28,
      })),
    ],
  }),
];

// Boats and ships. The height is above the water.

interface Vessel {
  id: string;
  name: string;
  category: "boats" | "ships" | "warships";
  dims: Dimensions;
  color: string;
  cruiseKt: number;
  maxKt: number;
  source: string;
  estimates?: string;
  tags?: string[];
  layout: ShipLayout;
}
function vessel({ dims, color, cruiseKt, maxKt, layout, estimates, ...rest }: Vessel): ObjectDefinition {
  const sizeM = size(...dims);
  return define({
    ...rest,
    sizeM,
    placement: "any",
    speeds: [
      range("slow or cruise speed", 0, fromKnots(cruiseKt)),
      range("maximum speed", fromKnots(cruiseKt), fromKnots(maxKt)),
    ],
    estimates: estimates ?? "height above the water, cruise speed",
    parts: ship(sizeM, color, layout),
  });
}

const cabin = (at: number, length: number, height: number, width = 0.7) => ({ at, length, width, height });
const WARSHIP_GREY = "#94a3b8";
/** Bridge in front, hangar behind, and a mast. */
const escort = (deck: number, bridge: number): ShipLayout => ({
  deck,
  blocks: [cabin(0.14, 0.14, bridge, 0.8), cabin(-0.12, 0.22, bridge * 0.6, 0.75)],
});
/** A flat deck that is wider than the hull, and an island on the right side. */
const carrier = (deck: number, hullWidth: number, island: number): ShipLayout => ({
  deck,
  hullWidth,
  blocks: [{ at: -0.12, length: 0.09, width: 0.12, height: island, x: 0.42 }],
});

const VESSELS: ObjectDefinition[] = [
  vessel({
    id: "jet-ski",
    name: "Jet ski, Yamaha VXR",
    category: "boats",
    dims: [3.35, 1.22, 1.2],
    color: "#22d3ee",
    cruiseKt: 25,
    maxKt: 46,
    source: "https://cdn2.yamaha-motor.eu/prod/product-assets/2019/VXR/Factsheets/2019-VXR_en-GB.pdf",
    layout: { deck: 0.6, blocks: [cabin(0.05, 0.2, 0.5, 0.4)] },
    tags: ["waverunner"],
  }),
  vessel({
    id: "motorboat",
    name: "Motorboat, 17 ft",
    category: "boats",
    dims: [5.28, 2.21, 1.8],
    color: "#e0f2fe",
    cruiseKt: 22,
    maxKt: 39,
    source: "https://www.bostonwhaler.com/boat-models/montauk/170-montauk.html",
    layout: { deck: 0.7, blocks: [cabin(-0.05, 0.15, 0.9, 0.4)] },
    tags: ["speedboat", "boston whaler"],
  }),
  vessel({
    id: "sailboat",
    name: "Sailing yacht, 42 ft",
    category: "boats",
    dims: [12.87, 4.18, 18.33],
    color: "#f8fafc",
    cruiseKt: 8,
    maxKt: 10,
    source: "https://www.beneteau.com/en/oceanis/oceanis-401",
    estimates: "maximum speed",
    layout: { deck: 1.4, blocks: [cabin(0.05, 0.35, 0.5, 0.5)] },
    tags: ["sailing"],
  }),
  vessel({
    id: "rib-coast-guard",
    name: "Coast Guard small boat, 29 ft",
    category: "boats",
    dims: [8.9, 2.6, 3.4],
    color: "#f97316",
    cruiseKt: 35,
    maxKt: 46,
    source: wiki("Defender-class_boat"),
    estimates: "height above the water",
    layout: { deck: 0.8, blocks: [cabin(0, 0.3, 1.9)] },
    tags: ["patrol", "police"],
  }),
  vessel({
    id: "lifeboat-47",
    name: "Coast Guard motor lifeboat, 47 ft",
    category: "boats",
    dims: [14.6, 4.27, 6],
    color: "#f1f5f9",
    cruiseKt: 22,
    maxKt: 25,
    source: wiki("47-foot_Motor_Lifeboat"),
    estimates: "height above the water",
    layout: { deck: 1.8, blocks: [cabin(0, 0.35, 2.4)] },
  }),
  vessel({
    id: "fishing-boat",
    name: "Fishing boat, trawler 84 ft",
    category: "boats",
    dims: [25.7, 7.5, 13],
    color: "#0ea5e9",
    cruiseKt: 8,
    maxKt: 9.5,
    source:
      "https://www.damen.com/vessels/fishing-vessels/wet-fish-trawlers/seafisher-2608-multipurpose-trawler",
    layout: { deck: 3, blocks: [cabin(0.18, 0.25, 5)] },
    tags: ["trawler"],
  }),
  vessel({
    id: "tugboat",
    name: "Harbor tug, 78 ft",
    category: "boats",
    dims: [ft(78), ft(37), 14],
    color: "#b91c1c",
    cruiseKt: 10,
    maxKt: 12,
    source:
      "https://crowley.com/wp-content/uploads/sites/7/2025/01/24-05830-78x37-Ship-Assist-Tug-THS-07837-V4-12-18-24.pdf",
    layout: { deck: 2.5, blocks: [cabin(0.1, 0.4, 7, 0.6)] },
  }),
  vessel({
    id: "nyc-ferry",
    name: "NYC Ferry, 86 ft",
    category: "boats",
    dims: [ft(86), ft(26, 3), 9.5],
    color: "#e2e8f0",
    cruiseKt: 25,
    maxKt: 27,
    source:
      "https://www.workboat.com/news/passenger-vessels/first-350-passenger-boat-arrives-for-nyc-ferry-fleet/",
    estimates: "height above the water",
    layout: { deck: 2, blocks: [cabin(0, 0.75, 5, 0.9)] },
  }),
  vessel({
    id: "ferry",
    name: "Staten Island Ferry",
    category: "boats",
    dims: [97.5, 21.4, 26],
    color: "#f97316",
    cruiseKt: 16.3,
    maxKt: 17,
    source:
      "https://www.bairdmaritime.com/commercial-mariner/passenger-vessels/vessel-review-ssg-michael-h-ollis-first-of-three-new-4500-pax-ferries-for-staten-island-new-york",
    estimates: "height above the water",
    layout: { deck: 5, blocks: [{ at: 0, length: 0.85, width: 0.95, height: 11, color: "#fb923c" }] },
  }),

  vessel({
    id: "container-ship",
    name: "Container ship, Ever Given",
    category: "ships",
    dims: [399.94, 58.8, 60],
    color: "#15803d",
    cruiseKt: 18,
    maxKt: 22.8,
    source: wiki("Ever_Given"),
    layout: {
      deck: 17,
      blocks: [
        { at: -0.05, length: 0.78, width: 0.98, height: 24, color: "#f97316" },
        cabin(0.17, 0.04, 36, 0.95),
      ],
    },
    tags: ["cargo"],
  }),
  vessel({
    id: "container-ship-panamax",
    name: "Container ship, Panamax",
    category: "ships",
    dims: [ft(950), ft(106), 46],
    color: "#1d4ed8",
    cruiseKt: 18,
    maxKt: 24,
    source: wiki("Panamax"),
    estimates: "height above the water, all speeds",
    layout: {
      deck: 12,
      blocks: [
        { at: 0.05, length: 0.72, width: 0.98, height: 15, color: "#dc2626" },
        cabin(-0.36, 0.05, 28, 0.9),
      ],
    },
    tags: ["cargo"],
  }),
  vessel({
    id: "tanker-ulcc",
    name: "Oil tanker, TI class supertanker",
    category: "ships",
    dims: [380, 68, 50],
    color: "#991b1b",
    cruiseKt: 14,
    maxKt: 16.5,
    source: wiki("TI-class_supertanker"),
    layout: { deck: 10, blocks: [cabin(-0.41, 0.05, 32, 0.7)] },
    tags: ["supertanker", "ulcc"],
  }),
  vessel({
    id: "tanker",
    name: "Oil tanker, Exxon Valdez size",
    category: "ships",
    dims: [ft(987), ft(166), 45],
    color: "#7f1d1d",
    cruiseKt: 14,
    maxKt: 16.25,
    source: wiki("Exxon_Valdez"),
    layout: { deck: 9, blocks: [cabin(-0.4, 0.06, 28, 0.7)] },
  }),
  vessel({
    id: "bulk-carrier",
    name: "Bulk carrier, Panamax",
    category: "ships",
    dims: [225, 32.2, 38],
    color: "#9a3412",
    cruiseKt: 12,
    maxKt: 14.5,
    source: "https://transportgeography.org/contents/chapter5/maritime-transportation/vessel-size-groups/",
    estimates: "length, height above the water, all speeds",
    layout: { deck: 7, blocks: [cabin(-0.42, 0.07, 22, 0.8)] },
  }),
  vessel({
    id: "cruise-ship",
    name: "Cruise ship, Icon of the Seas",
    category: "ships",
    dims: [364.75, 48.47, 68],
    color: "#f8fafc",
    cruiseKt: 20,
    maxKt: 22,
    source: wiki("Icon_of_the_Seas"),
    layout: { deck: 14, blocks: [{ at: -0.05, length: 0.8, width: 1, height: 42, color: "#e0f2fe" }] },
  }),
  vessel({
    id: "ocean-liner",
    name: "Ocean liner, Queen Mary 2",
    category: "ships",
    dims: [345.03, 41, 62],
    color: "#1e293b",
    cruiseKt: 26,
    maxKt: 30,
    source: wiki("Queen_Mary_2"),
    estimates: "height above the water",
    layout: { deck: 16, blocks: [cabin(-0.03, 0.72, 27, 0.95)] },
  }),

  vessel({
    id: "carrier-nimitz",
    name: "Aircraft carrier, Nimitz class",
    category: "warships",
    dims: [ft(1092), ft(252), 63],
    color: WARSHIP_GREY,
    cruiseKt: 20,
    maxKt: 30,
    source: wiki("Nimitz-class_aircraft_carrier"),
    layout: carrier(18, 134 / 252, 26),
  }),
  vessel({
    id: "carrier-ford",
    name: "Aircraft carrier, Ford class",
    category: "warships",
    dims: [ft(1106), ft(256), 64],
    color: WARSHIP_GREY,
    cruiseKt: 20,
    maxKt: 30,
    source: wiki("Gerald_R._Ford-class_aircraft_carrier"),
    layout: carrier(18, 134 / 256, 27),
  }),
  vessel({
    id: "carrier-queen-elizabeth",
    name: "Aircraft carrier, Queen Elizabeth class",
    category: "warships",
    dims: [284, 73, 56],
    color: WARSHIP_GREY,
    cruiseKt: 25,
    maxKt: 32,
    source: wiki("Queen_Elizabeth-class_aircraft_carrier"),
    layout: carrier(17, 39 / 73, 22),
  }),
  vessel({
    id: "carrier-charles-de-gaulle",
    name: "Aircraft carrier, Charles de Gaulle",
    category: "warships",
    dims: [261.5, 64.36, 57],
    color: WARSHIP_GREY,
    cruiseKt: 20,
    maxKt: 27,
    source: wiki("French_aircraft_carrier_Charles_de_Gaulle"),
    layout: carrier(16, 31.5 / 64.36, 24),
  }),
  vessel({
    id: "assault-ship-wasp",
    name: "Amphibious assault ship, Wasp class",
    category: "warships",
    dims: [257, 31.8, 48],
    color: WARSHIP_GREY,
    cruiseKt: 18,
    maxKt: 22,
    source: wiki("Wasp-class_amphibious_assault_ship"),
    layout: { deck: 18, blocks: [{ at: 0, length: 0.22, width: 0.25, height: 17, x: 0.36 }] },
  }),
  vessel({
    id: "destroyer",
    name: "Destroyer, Arleigh Burke class",
    category: "warships",
    dims: [ft(509.5), ft(66), 44],
    color: WARSHIP_GREY,
    cruiseKt: 20,
    maxKt: 31,
    source: wiki("Arleigh_Burke-class_destroyer"),
    layout: escort(8, 17),
  }),
  vessel({
    id: "destroyer-zumwalt",
    name: "Destroyer, Zumwalt class",
    category: "warships",
    dims: [ft(610), ft(80.7), 31],
    color: "#64748b",
    cruiseKt: 20,
    maxKt: 30,
    source: wiki("Zumwalt-class_destroyer"),
    layout: { deck: 9, blocks: [cabin(-0.05, 0.3, 22, 0.7)] },
  }),
  vessel({
    id: "cruiser",
    name: "Cruiser, Ticonderoga class",
    category: "warships",
    dims: [ft(567), ft(55), 44],
    color: WARSHIP_GREY,
    cruiseKt: 20,
    maxKt: 32.5,
    source: wiki("Ticonderoga-class_cruiser"),
    layout: escort(8, 19),
  }),
  vessel({
    id: "frigate",
    name: "Frigate, Oliver Hazard Perry class",
    category: "warships",
    dims: [ft(445), ft(45), 34],
    color: WARSHIP_GREY,
    cruiseKt: 18,
    maxKt: 30,
    source: wiki("Oliver_Hazard_Perry-class_frigate"),
    layout: escort(6, 11),
  }),
  vessel({
    id: "frigate-fremm",
    name: "Frigate, FREMM class",
    category: "warships",
    dims: [144.6, 19.7, 38],
    color: WARSHIP_GREY,
    cruiseKt: 18,
    maxKt: 30,
    source: wiki("FREMM_multipurpose_frigate"),
    layout: escort(7, 14),
  }),
  vessel({
    id: "frigate-type-23",
    name: "Frigate, Type 23",
    category: "warships",
    dims: [133, 16.1, 34],
    color: WARSHIP_GREY,
    cruiseKt: 15,
    maxKt: 28,
    source: wiki("Type_23_frigate"),
    layout: escort(6.5, 11),
  }),
  vessel({
    id: "littoral-combat-ship",
    name: "Littoral combat ship, Independence class",
    category: "warships",
    dims: [ft(418), ft(104), 32],
    color: WARSHIP_GREY,
    cruiseKt: 18,
    maxKt: 44,
    source: wiki("Independence-class_littoral_combat_ship"),
    layout: { deck: 9, blocks: [cabin(0.1, 0.35, 9, 0.5)] },
  }),
  vessel({
    id: "cutter-legend",
    name: "Coast Guard cutter, Legend class",
    category: "warships",
    dims: [ft(418), ft(54), 36],
    color: "#f8fafc",
    cruiseKt: 15,
    maxKt: 28,
    source: wiki("Legend-class_cutter"),
    layout: escort(7, 13),
  }),
  vessel({
    id: "cutter-sentinel",
    name: "Coast Guard cutter, Sentinel class",
    category: "warships",
    dims: [46.8, 8.11, 17],
    color: "#f8fafc",
    cruiseKt: 15,
    maxKt: 28,
    source: wiki("Sentinel-class_cutter"),
    layout: { deck: 3.2, blocks: [cabin(0.08, 0.3, 6)] },
  }),
  vessel({
    id: "submarine-virginia",
    name: "Submarine on the surface, Virginia class",
    category: "warships",
    dims: [ft(377), ft(34), 9],
    color: "#1f2937",
    cruiseKt: 12,
    maxKt: 25,
    source: wiki("Virginia-class_submarine"),
    estimates: "height above the water, speed on the surface",
    layout: { deck: 2, blocks: [{ at: 0.18, length: 0.06, width: 0.25, height: 5.5, color: "#111827" }] },
  }),
  vessel({
    id: "submarine-ohio",
    name: "Submarine on the surface, Ohio class",
    category: "warships",
    dims: [ft(560), ft(42), 11],
    color: "#1f2937",
    cruiseKt: 10,
    maxKt: 12,
    source: wiki("Ohio-class_submarine"),
    layout: { deck: 2.5, blocks: [{ at: 0.27, length: 0.05, width: 0.25, height: 7, color: "#111827" }] },
  }),
];

export const VEHICLES: ObjectDefinition[] = [...ROAD, ...PLANES, ...HELICOPTERS, ...VESSELS];
