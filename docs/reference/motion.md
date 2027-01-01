---
title: "Motion and Sources"
---

# Motion and Sources

This page gives the formulas and the sources behind the [movement checks](../features/movement-and-gravity.md).

People and animals are in `src/core/catalogLiving.ts`. The first vehicles are in `src/core/catalog.ts`. Trucks,
buses, trains, aircraft, boats and ships are in `src/core/catalogVehicles.ts`. The formulas are in `src/core/motion.ts`.

## Gravity

- Gravity is 9.80665 m/s².
- **fall** starts at rest at A. With air resistance, the speed is `vt · tanh(g·t / vt)` and the distance is
  `vt² / g · ln cosh(g·t / vt)`, where `vt` is the terminal speed. Without a terminal speed, the distance is `g·t² / 2`.
  The object stops at the height of B. If the clip is too short, it stays in the air and the tool shows a warning.
- **arc** has no air resistance. The clip length sets the vertical launch speed: `rise / t + g·t / 2`.
- **steady** shows a warning when an object with a terminal speed goes down steeply and more slowly than it can fall.
  With points, it examines each leg of the path.
- A ground object shows its distance to the highest city surface at its position. Below a roof, a bridge or a tree, the
  highest surface is not the ground.

## Path With Points

- The path is a centripetal Catmull-Rom curve through A, each point and B, in meters to the east and to the north. Points on
  a line give a straight line.
- The height never goes above or below the 2 ends of a leg, because its slope at a point is the harmonic mean of the slopes
  before and after it. At a highest or a lowest point, the slope is 0.
- At a point between a steep leg and a level leg, the level part of the tangent is at most 2 times the level slope of the
  slower leg. Thus a vertical takeoff or landing stays vertical, and the path has a corner at its point. The tangent also
  has no part opposite to the level direction of a leg, so the object does not go past a steep point and back. These 2 rules
  do not change a path with no height difference.
- The object moves by the true length of the curve, from 32 samples for each leg. Without a slow start or stop, its speed is
  constant.
- The direction is the direction of travel plus an angle. The angle at A is `yaw` of A minus the direction of travel at A, and
  B is the same. Between them, the angle changes with the distance. On a part steeper than approximately
  78°, the object turns evenly from the direction before it to the direction after it. At A and B, a steep part has the
  nearest direction of the path.
- The force to the side is `v² / r`, where `r` is the radius of the curve from above.

## Slow Start and Stop

- A ramp takes one third of the clip. Its speed is `v · (3x² − 2x³)`, where `x` goes from 0 to 1 during the ramp and `v` is
  the highest speed. The acceleration thus starts at 0 and ends at 0.
- In a ramp, the object goes half as far as at full speed. The highest speed is thus `L / (T · 5/6)` with one ramp and
  `L / (T · 2/3)` with two, where `L` is the length of the path and `T` is the length of the clip.
- The highest acceleration is `1.5 · v / (T / 3)`, in the middle of the ramp.

This project has no source for the highest acceleration or the tightest turn of a type. Thus the editor gives these numbers
as facts and not as warnings.

## Speeds

An estimate is a value for which this project has no source. Correct it when you find one.

| Object                | Values from a source                                                                                          | Estimates                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Person                | Usual walk 1.3 m/s and jog 4 to 8 mph ([1], [2]). Highest sprint 12.42 m/s ([3]). Terminal speed 55 m/s ([4]) | Limits between the ranges            |
| Dog                   | Walk 0.9 to 1.2 m/s, trot 1.8 to 2.6 m/s, tests up to 10 m/s ([5], [6])                                       | Limits between the ranges, size      |
| Cat                   | Change from walk to trot at 1 m/s ([7]). Short run 30 mph ([8], a pet website)                                | Trot, width                          |
| Horse                 | Walk 3.5 to 5 mph, canter 10 to 17 mph, gallop 25 to 30 mph, race 55 mph ([9])                                | Limit between trot and canter, size  |
| Pigeon                | Flight 40 to 60 mph, record 94.3 mph ([10], [11])                                                             | Height                               |
| Bicycle               | Adults 8 to 12 mph ([12]), mean on a separate path 15.4 mph, class 3 e-bike 28 mph ([13])                     | Size with rider                      |
| Car, taxi, motorcycle | Midtown traffic 4.6 to 6.8 mph ([14]). City limit 25 mph ([15]). Sizes of the Camry and the NV200             | 75 mph limit, size of the motorcycle |
| Bus                   | City average 4 to 10 mph ([16]). Size of a 40 ft Xcelsior                                                     | 65 mph limit                         |
| AW139                 | Cruise 165 kt ([18]), limit 167 kt ([19]), climb 10.9 m/s                                                     | 60 kt limit of an approach           |
| Canopy                | Forward 20 to 25 mph, descent 13 to 17 ft/s, small canopy 46 mph and 29 ft/s ([21], [22], skydiver forums)    | None                                 |

## People and animals

Each type in `src/core/catalogLiving.ts` has its `source` and its `estimates`, except the first person type, which the
table above describes.

- The length of an animal is without its tail. The width of a bird is its wingspan. The width of a sea animal is with
  its fins.
- The height of a 4-leg animal is the height of its shoulder. For the small dog, the deer and the giraffe, it is the
  height of the head. For the police horse, it is the height of the rider.
- The terminal speed is 55 m/s for an adult, 60 mph for a cat and 30 mph for a squirrel ([4], [23]). For the other
  4-leg animals, the catalog calculates it from the mass: `√(2·m·g / (ρ·A))`, where `A` is length × width and `ρ` is
  1.225 kg/m³. The masses are typical values.
- Birds, sea animals and the group of people have no terminal speed.
- Speeds from other sources than the size: wheelchair ([24], [25]), rat and squirrel ([26], [27]), gull ([28]), deer
  ([29], [30]), cow ([31], [32]).

## Trucks, buses, trains, aircraft, boats and ships

Each type in `src/core/catalogVehicles.ts` has a `source` for its size and an `estimates` text for the values with no
source. The page shows both when the pointer is on the type.

- The length of a helicopter is with turning rotors. The mast is in front of the center of that length.
- The length of a train is with all its cars. A train is one straight object.
- The height of a boat or a ship is above the water, and its origin is on the waterline. Most sources do not give this
  height, so it is an estimate.
- The limits between slow, cruise and maximum speed of a boat or a ship are estimates when the source gives only the
  maximum speed. For a warship, the source often says "more than" its maximum speed.
- The maximum Mach number of a jet is for high altitude. The catalog uses 295 m/s for Mach 1.
- The shapes have the true length, width and height. Their details are approximate, and an animal is made of boxes.

The AW139 is 16.65 m long with turning rotors. The drawn fuselage is approximately 13.3 m long, and the real one is
13.53 m ([19]).

[1]: https://getfitcraft.com/blog/how-fast-can-a-human-run
[2]: https://scienceinsights.org/how-fast-is-the-average-human-walking-running-speeds/
[3]: https://en.wikipedia.org/wiki/Footspeed
[4]: https://en.wikipedia.org/wiki/Terminal_velocity
[5]: https://pmc.ncbi.nlm.nih.gov/articles/PMC4517757
[6]: https://typeset.io/pdf/steady-locomotion-in-dogs-temporal-and-associated-spatial-2bfnqa7w5q.pdf
[7]: https://pmc.ncbi.nlm.nih.gov/articles/PMC2583958
[8]: https://cats.com/how-fast-can-a-cat-run
[9]: https://en.wikipedia.org/wiki/Horse_gait
[10]: https://scienceinsights.org/how-fast-do-pigeons-fly-average-top-speeds/
[11]: https://tpwd.texas.gov/publications/nonpwdpubs/young_naturalist/animals/animal_speeds/
[12]: https://www.txdot.gov/manuals/des/rdw/chapter-18-bicycle-facilities-/18-3-elements-of-design/18-3-4-bicyclist-operating-speeds.html
[13]: https://www.ncsl.org/transportation/state-electric-bicycle-laws-a-legislative-primer
[14]: https://nyc.streetsblog.org/2024/07/08/midtown-traffic-slower-than-ever-after-hochuls-congestion-pricing-betrayal
[15]: https://www.nyc.gov/office-of-the-mayor/news/493-14/mayor-de-blasio-signs-new-law-lowering-new-york-city-s-default-speed-limit-25-mph
[16]: https://www.nyc.gov/html/dot/downloads/pdf/mobility-report-2018-print.pdf
[18]: https://helicopters.leonardo.com/products/aw139
[19]: https://www.easa.europa.eu/en/downloads/7949/en
[21]: https://www.dropzone.com/articles/general/the-skydiving-handbook-chapter-6-canopy-performance-r24/
[22]: https://www.dropzone.com/forums/topic/272288-glide-ratio-and-airspeed-information/
[23]: https://popsci.com/science/can-squirrels-survive-any-fall
[24]: https://scireproject.com/evidence/wheeled-mobility-and-seating-equipment/manual-wheelchairs/wheelchair-use/wheelchair-usage/
[25]: https://quantumrehab.com/resources/consumer-article-how-fast-do-motorized-wheelchairs-go.asp
[26]: https://privateexterminator.com/rats/running-speed
[27]: https://a-z-animals.com/blog/how-fast-are-squirrels-top-speed-and-how-it-compares-to-other-rodents/
[28]: https://pmc.ncbi.nlm.nih.gov/articles/PMC3730693
[29]: https://deer.psu.edu/run-forest-run
[30]: https://www.fieldandstream.com/stories/how-fast-can-a-deer-run
[31]: https://mro.massey.ac.nz/bitstream/handle/10179/5490/02_whole.pdf
[32]: https://www.countryfile.com/farm-animals/how-fast-does-a-cow-run
