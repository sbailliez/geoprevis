---
title: "Object Catalog"
---

# Object Catalog

This page lists the 129 built-in object types. `npm run docs:catalog` writes it from the code, so do not edit it by hand. The sizes are length × width × height in meters. The speeds are in mph.

In the editor, hold the pointer on a type to see its source and the values that are estimates. [Motion and sources](motion.md) explains how each size is measured.

## People

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Person, 6 ft | `human` | 0.35 × 0.55 × 1.83 | walk 2–4, jog 4–8, fast run 8–18, sprint of a top athlete 18–28 |
| Man, average 5 ft 9 in | `man` | 0.30 × 0.51 × 1.75 | walk 2–4, jog 4–8, fast run 8–18, sprint of a top athlete 18–28 |
| Woman, average 5 ft 3.5 in | `woman` | 0.28 × 0.45 × 1.61 | walk 2–4, jog 4–8, fast run 8–18, sprint of a top athlete 18–25 |
| Teenager, 15 years | `teenager` | 0.26 × 0.42 × 1.68 | walk 2–4, jog 4–8, fast run 8–16, sprint of an athlete 16–21 |
| Child, 6 years | `child` | 0.20 × 0.30 × 1.15 | walk 1–3, run 3–9, sprint 9–12 |
| Seated person | `person-seated` | 0.62 × 0.51 × 1.35 | walk 2–4 |
| Person in a wheelchair | `wheelchair` | 1.22 × 0.66 × 1.33 | usual push 0–2, fast push 2–4, power wheelchair 4–8 |
| Person with a stroller | `person-stroller` | 1.50 × 0.66 × 1.61 | walk 1–4, jog 4–8 |
| Group of 10 people | `people-group` | 2.30 × 4.00 × 1.83 | walk 2–4, jog 4–8 |

## Animals

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Dog, large | `dog` | 0.90 × 0.30 × 0.65 | walk 1–4, trot 4–7, run 7–22 |
| Dog, small terrier | `dog-small` | 0.50 × 0.18 × 0.42 | walk 1–3, trot 3–6, run 6–18 |
| Cat | `cat` | 0.46 × 0.15 × 0.25 | walk 0–2, trot 2–7, run 7–30 |
| Rat | `rat` | 0.22 × 0.07 × 0.08 | walk 0–2, run 2–8 |
| Gray squirrel | `squirrel` | 0.27 × 0.08 × 0.12 | walk 0–3, run 3–20 |
| Pigeon | `pigeon` | 0.33 × 0.65 × 0.12 | walk, start or landing 0–40, usual flight 40–60, racing pigeon 60–94 |
| Herring gull | `gull` | 0.60 × 1.38 × 0.15 | start, landing or glide in wind 0–22, usual flight 22–38, fast flight 38–49 |
| Red-tailed hawk | `hawk` | 0.55 × 1.28 × 0.16 | start, landing or glide in wind 0–20, usual flight 20–40, dive 40–118 |
| Horse | `horse` | 2.40 × 0.60 × 1.65 | walk 2–5, trot 5–10, canter 10–17, gallop 17–30, race sprint 30–55 |
| Police horse with rider | `horse-police` | 2.40 × 0.60 × 2.60 | walk 2–5, trot 5–10, canter 10–17, gallop 17–30 |
| Cow, Holstein | `cow` | 2.40 × 0.63 × 1.50 | walk 1–3, trot 3–9, run 9–17, maximum speed 17–25 |
| White-tailed deer | `deer` | 1.70 × 0.40 × 1.50 | walk 1–4, trot 4–11, run 11–30, maximum speed 30–40 |
| Black bear | `bear-black` | 1.55 × 0.60 × 0.85 | walk 1–4, run 4–25, maximum speed 25–30 |
| Wolf | `wolf` | 1.30 × 0.35 × 0.82 | walk 1–4, trot 4–10, run 10–35, maximum speed 35–40 |
| Lion, male | `lion` | 1.96 × 0.50 × 1.23 | walk 1–4, trot 4–11, run 11–37, maximum speed 37–46 |
| African elephant, male | `elephant` | 6.00 × 1.90 × 3.20 | walk 1–4, fast walk 4–8, maximum speed 8–15 |
| Giraffe | `giraffe` | 4.30 × 0.82 × 5.00 | walk 1–4, run 4–31, sprint 31–37 |

## Sea animals

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Bottlenose dolphin | `dolphin` | 3.00 × 0.90 × 0.75 | usual swim 0–7, fast swim 7–12, short burst 12–22 |
| Great white shark | `shark-white` | 4.60 × 1.80 × 1.50 | usual swim 0–3, sprint 3–15 |
| Humpback whale | `whale-humpback` | 14.5 × 10.0 × 3.40 | usual swim 0–9, fast swim 9–17 |

## Cars

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Bicycle with rider | `bicycle` | 1.75 × 0.60 × 1.75 | slow ride 0–8, usual ride 8–15, fast ride or e-bike 15–28 |
| Motorcycle with rider | `motorcycle` | 2.20 × 0.80 × 1.60 | heavy city traffic 0–7, city street 7–25, fast road 25–75 |
| Car, sedan | `sedan` | 4.92 × 1.84 × 1.45 | heavy city traffic 0–7, city street 7–25, fast road 25–75 |
| New York taxi, NV200 | `taxi` | 4.73 × 1.73 × 1.89 | heavy city traffic 0–7, city street 7–25, fast road 25–75 |
| Pickup, Ford F-150 crew cab | `pickup` | 5.89 × 2.03 × 1.96 | heavy city traffic 0–7, city street 7–25, fast road 25–75 |
| Delivery van, Sprinter | `van-sprinter` | 6.95 × 2.02 × 2.80 | heavy city traffic 0–7, city street 7–25, fast road 25–75 |

## Buses

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| City bus, 40 ft | `bus` | 12.5 × 2.59 × 3.20 | average with stops 0–10, city street 10–25, fast road 25–65 |
| Articulated bus, 60 ft | `bus-articulated` | 18.5 × 2.59 × 3.38 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Coach, Prevost H3-45 | `coach` | 13.7 × 2.58 × 3.40 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| School bus | `school-bus` | 12.1 × 2.44 × 3.10 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Double-decker bus, London | `bus-double-decker` | 11.2 × 2.52 × 4.39 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Minibus, Ford Transit | `minibus` | 6.70 × 2.07 × 2.74 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |

## Civil aircraft

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| AW139 helicopter | `aw139` | 16.6 × 13.8 × 4.98 | hover or approach 0–69, cruise 69–190, maximum speed 190–192 |
| Parachute canopy, 26 ft | `canopy` | 2.80 × 7.92 × 7.15 | slow flight with brakes 0–20, usual flight 20–30, small fast canopy 30–46 |
| Cessna 172 | `cessna-172` | 8.28 × 11.0 × 2.72 | approach 46–64, flight 64–143, maximum speed 143–145 |
| Piper PA-28 Cherokee | `piper-pa28` | 7.10 × 9.14 × 2.23 | approach 54–76, flight 76–124, maximum speed 124–142 |
| Cirrus SR22 | `cirrus-sr22` | 7.92 × 11.7 × 2.72 | approach 69–97, flight 97–211 |
| Beechcraft King Air 350 | `king-air-350` | 14.2 × 17.6 × 4.37 | approach 98–137, flight 137–345 |
| Gulfstream G650 business jet | `gulfstream-g650` | 30.4 × 30.4 × 7.82 | approach 121–169, flight 169–562 |
| ATR 72 | `atr-72` | 27.2 × 27.1 × 7.65 | approach 109–153, flight 153–316 |
| Bombardier CRJ900 | `crj-900` | 36.2 × 24.9 × 7.50 | approach 132–185, flight 185–514, maximum speed 514–541 |
| Embraer E175 | `embraer-175` | 31.7 × 26.0 × 9.86 | approach 127–177, flight 177–514 |
| Boeing 737-800 | `boeing-737-800` | 39.5 × 34.3 × 12.5 | approach 127–177, flight 177–521, maximum speed 521–541 |
| Airbus A320neo | `airbus-a320neo` | 37.6 × 35.8 × 11.8 | approach 127–177, flight 177–514, maximum speed 514–541 |
| Boeing 787-9 | `boeing-787-9` | 62.8 × 60.1 × 17.1 | approach 138–193, flight 193–562, maximum speed 562–594 |
| Airbus A350-900 | `airbus-a350-900` | 66.8 × 64.8 × 17.1 | approach 138–193, flight 193–562, maximum speed 562–590 |
| Boeing 777-300ER | `boeing-777-300er` | 73.9 × 64.8 × 18.9 | approach 144–201, flight 201–555, maximum speed 555–587 |
| Boeing 747-8 | `boeing-747-8` | 76.3 × 68.4 × 19.5 | approach 150–209, flight 209–564, maximum speed 564–594 |
| Airbus A380 | `airbus-a380` | 72.7 × 79.8 × 24.1 | approach 138–193, flight 193–562, maximum speed 562–588 |
| Robinson R44 | `robinson-r44` | 11.7 × 10.1 × 3.28 | hover or approach 0–69, cruise 69–125, maximum speed 125–150 |
| Bell 206 JetRanger | `bell-206` | 11.8 × 10.2 × 2.91 | hover or approach 0–69, cruise 69–138, maximum speed 138–140 |
| Airbus H125, AStar | `h125` | 12.9 × 10.7 × 3.15 | hover or approach 0–69, cruise 69–152, maximum speed 152–178 |
| Airbus H135 | `h135` | 12.2 × 10.2 × 3.51 | hover or approach 0–69, cruise 69–158, maximum speed 158–178 |

## Trucks

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Moving truck, 26 ft box | `box-truck` | 10.2 × 2.59 × 3.66 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Semi truck with 53 ft trailer | `semi-trailer` | 21.9 × 2.59 × 4.11 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Garbage truck, rear loader | `garbage-truck` | 7.16 × 2.60 × 3.53 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Fire engine, pumper | `fire-engine` | 10.1 × 2.54 × 3.20 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Fire truck with ladder | `ladder-truck` | 12.2 × 2.54 × 3.51 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Concrete mixer truck | `concrete-mixer` | 9.00 × 2.60 × 3.90 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |
| Dump truck | `dump-truck` | 8.50 × 2.60 × 3.40 | heavy city traffic 0–7, city street 7–25, fast road 25–65 |

## Military vehicles

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Humvee | `humvee` | 4.57 × 2.16 × 1.83 | heavy city traffic 0–7, city street 7–25, fast road 25–70 |
| Tank, M1 Abrams | `tank-m1` | 9.77 × 3.66 × 2.44 | heavy city traffic 0–7, city street 7–25, fast road 25–45 |

## Trains

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Subway car, New York R160 | `subway-car` | 18.4 × 2.98 × 3.66 | station or yard 0–15, usual line 15–40, express track 40–55 |
| Subway train, New York R160, 10 cars | `subway-train` | 183.5 × 2.98 × 3.66 | station or yard 0–15, usual line 15–40, express track 40–55 |
| Commuter train, Metro-North M8, 8 cars | `commuter-train` | 207.3 × 3.17 × 4.46 | station or yard 0–15, usual line 15–60, fast track 60–80 |
| High-speed train, Acela Express | `acela` | 202.3 × 3.17 × 4.32 | station or yard 0–15, usual line 15–110, fast track 110–150 |
| Freight locomotive, GE ES44AC | `locomotive` | 22.3 × 3.02 × 4.70 | station or yard 0–15, usual line 15–50, fast track 50–70 |

## Military aircraft

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| F-16 Fighting Falcon | `f-16` | 15.1 × 9.96 × 4.88 | approach 138–193, flight 193–580, maximum speed at high altitude 580–1353 |
| F-15 Eagle | `f-15` | 19.4 × 13.1 × 5.64 | approach 138–193, flight 193–571, maximum speed at high altitude 571–1650 |
| F/A-18E Super Hornet | `f-18e` | 18.3 × 13.6 × 4.88 | approach 148–208, flight 208–555, maximum speed at high altitude 555–1056 |
| F-22 Raptor | `f-22` | 18.9 × 13.6 × 5.08 | approach 138–193, flight 193–575, maximum speed at high altitude 575–1485 |
| F-35A Lightning II | `f-35a` | 15.7 × 10.7 × 4.39 | approach 144–201, flight 201–575, maximum speed at high altitude 575–1056 |
| A-10 Thunderbolt II | `a-10` | 16.3 × 17.5 × 4.47 | approach 138–193, flight 193–345, maximum speed 345–438 |
| Eurofighter Typhoon | `eurofighter` | 16.0 × 10.9 × 5.28 | approach 132–185, flight 185–575, maximum speed at high altitude 575–1551 |
| Dassault Rafale | `rafale` | 15.3 × 10.9 × 5.34 | approach 132–185, flight 185–575, maximum speed at high altitude 575–1188 |
| MiG-29 | `mig-29` | 17.3 × 11.4 × 4.73 | approach 144–201, flight 201–575, maximum speed at high altitude 575–1518 |
| Sukhoi Su-27 | `su-27` | 21.9 × 14.7 × 5.92 | approach 144–201, flight 201–575, maximum speed at high altitude 575–1551 |
| B-2 Spirit | `b-2` | 21.0 × 52.4 × 5.18 | approach 138–193, flight 193–560, maximum speed 560–633 |
| B-52 Stratofortress | `b-52` | 48.5 × 56.4 × 12.4 | approach 144–201, flight 201–509, maximum speed 509–650 |
| B-1B Lancer, wings forward | `b-1b` | 44.5 × 41.8 × 10.4 | approach 161–226, flight 226–575, maximum speed 575–830 |
| C-130J Hercules | `c-130j` | 29.8 × 40.4 × 11.8 | approach 115–161, flight 161–400, maximum speed 400–417 |
| C-17 Globemaster III | `c-17` | 53.0 × 51.8 × 16.8 | approach 127–177, flight 177–518 |
| KC-135 Stratotanker | `kc-135` | 41.5 × 39.9 × 12.7 | approach 138–193, flight 193–531, maximum speed 531–580 |
| MQ-9 Reaper drone | `mq-9` | 11.0 × 20.0 × 3.81 | approach 81–113, flight 113–194, maximum speed 194–299 |
| UH-60 Black Hawk | `uh-60` | 19.8 × 16.4 × 5.13 | hover or approach 0–69, cruise 69–175, maximum speed 175–183 |
| AH-64 Apache | `ah-64` | 17.7 × 14.6 × 3.87 | hover or approach 0–69, cruise 69–165, maximum speed 165–182 |
| CH-47 Chinook | `ch-47` | 30.1 × 18.3 × 5.68 | hover or approach 0–69, cruise 69–181, maximum speed 181–196 |
| V-22 Osprey | `v-22` | 17.5 × 25.8 × 6.73 | hover or change to flight 0–127, flight 127–316 |

## Boats

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Jet ski, Yamaha VXR | `jet-ski` | 3.35 × 1.22 × 1.20 | slow or cruise speed 0–29, maximum speed 29–53 |
| Motorboat, 17 ft | `motorboat` | 5.28 × 2.21 × 1.80 | slow or cruise speed 0–25, maximum speed 25–45 |
| Sailing yacht, 42 ft | `sailboat` | 12.9 × 4.18 × 18.3 | slow or cruise speed 0–9, maximum speed 9–12 |
| Coast Guard small boat, 29 ft | `rib-coast-guard` | 8.90 × 2.60 × 3.40 | slow or cruise speed 0–40, maximum speed 40–53 |
| Coast Guard motor lifeboat, 47 ft | `lifeboat-47` | 14.6 × 4.27 × 6.00 | slow or cruise speed 0–25, maximum speed 25–29 |
| Fishing boat, trawler 84 ft | `fishing-boat` | 25.7 × 7.50 × 13.0 | slow or cruise speed 0–9, maximum speed 9–11 |
| Harbor tug, 78 ft | `tugboat` | 23.8 × 11.3 × 14.0 | slow or cruise speed 0–12, maximum speed 12–14 |
| NYC Ferry, 86 ft | `nyc-ferry` | 26.2 × 8.00 × 9.50 | slow or cruise speed 0–29, maximum speed 29–31 |
| Staten Island Ferry | `ferry` | 97.5 × 21.4 × 26.0 | slow or cruise speed 0–19, maximum speed 19–20 |

## Ships

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Container ship, Ever Given | `container-ship` | 399.9 × 58.8 × 60.0 | slow or cruise speed 0–21, maximum speed 21–26 |
| Container ship, Panamax | `container-ship-panamax` | 289.6 × 32.3 × 46.0 | slow or cruise speed 0–21, maximum speed 21–28 |
| Oil tanker, TI class supertanker | `tanker-ulcc` | 380.0 × 68.0 × 50.0 | slow or cruise speed 0–16, maximum speed 16–19 |
| Oil tanker, Exxon Valdez size | `tanker` | 300.8 × 50.6 × 45.0 | slow or cruise speed 0–16, maximum speed 16–19 |
| Bulk carrier, Panamax | `bulk-carrier` | 225.0 × 32.2 × 38.0 | slow or cruise speed 0–14, maximum speed 14–17 |
| Cruise ship, Icon of the Seas | `cruise-ship` | 364.8 × 48.5 × 68.0 | slow or cruise speed 0–23, maximum speed 23–25 |
| Ocean liner, Queen Mary 2 | `ocean-liner` | 345.0 × 41.0 × 62.0 | slow or cruise speed 0–30, maximum speed 30–35 |

## Warships

| Type | ID | Size, m | Usual speeds, mph |
| --- | --- | --- | --- |
| Aircraft carrier, Nimitz class | `carrier-nimitz` | 332.8 × 76.8 × 63.0 | slow or cruise speed 0–23, maximum speed 23–35 |
| Aircraft carrier, Ford class | `carrier-ford` | 337.1 × 78.0 × 64.0 | slow or cruise speed 0–23, maximum speed 23–35 |
| Aircraft carrier, Queen Elizabeth class | `carrier-queen-elizabeth` | 284.0 × 73.0 × 56.0 | slow or cruise speed 0–29, maximum speed 29–37 |
| Aircraft carrier, Charles de Gaulle | `carrier-charles-de-gaulle` | 261.5 × 64.4 × 57.0 | slow or cruise speed 0–23, maximum speed 23–31 |
| Amphibious assault ship, Wasp class | `assault-ship-wasp` | 257.0 × 31.8 × 48.0 | slow or cruise speed 0–21, maximum speed 21–25 |
| Destroyer, Arleigh Burke class | `destroyer` | 155.3 × 20.1 × 44.0 | slow or cruise speed 0–23, maximum speed 23–36 |
| Destroyer, Zumwalt class | `destroyer-zumwalt` | 185.9 × 24.6 × 31.0 | slow or cruise speed 0–23, maximum speed 23–35 |
| Cruiser, Ticonderoga class | `cruiser` | 172.8 × 16.8 × 44.0 | slow or cruise speed 0–23, maximum speed 23–37 |
| Frigate, Oliver Hazard Perry class | `frigate` | 135.6 × 13.7 × 34.0 | slow or cruise speed 0–21, maximum speed 21–35 |
| Frigate, FREMM class | `frigate-fremm` | 144.6 × 19.7 × 38.0 | slow or cruise speed 0–21, maximum speed 21–35 |
| Frigate, Type 23 | `frigate-type-23` | 133.0 × 16.1 × 34.0 | slow or cruise speed 0–17, maximum speed 17–32 |
| Littoral combat ship, Independence class | `littoral-combat-ship` | 127.4 × 31.7 × 32.0 | slow or cruise speed 0–21, maximum speed 21–51 |
| Coast Guard cutter, Legend class | `cutter-legend` | 127.4 × 16.5 × 36.0 | slow or cruise speed 0–17, maximum speed 17–32 |
| Coast Guard cutter, Sentinel class | `cutter-sentinel` | 46.8 × 8.11 × 17.0 | slow or cruise speed 0–17, maximum speed 17–32 |
| Submarine on the surface, Virginia class | `submarine-virginia` | 114.9 × 10.4 × 9.00 | slow or cruise speed 0–14, maximum speed 14–29 |
| Submarine on the surface, Ohio class | `submarine-ohio` | 170.7 × 12.8 × 11.0 | slow or cruise speed 0–12, maximum speed 12–14 |
