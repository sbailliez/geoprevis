# Movement and gravity

People, animals and the first vehicles are in `src/core/catalog.ts`. Trucks, buses, aircraft, boats and ships are in
`src/core/catalogVehicles.ts`. The formulas are in `src/core/motion.ts`.

## Gravity

- Gravity is 9.80665 m/s².
- **fall** starts at rest at A. With air resistance, the speed is `vt · tanh(g·t / vt)` and the distance is
  `vt² / g · ln cosh(g·t / vt)`, where `vt` is the terminal speed. Without a terminal speed, the distance is `g·t² / 2`.
  The object stops at the height of B. If the clip is too short, it stays in the air and the tool shows a warning.
- **arc** has no air resistance. The clip length sets the vertical launch speed: `rise / t + g·t / 2`.
- **steady** shows a warning when an object with a terminal speed goes down steeply and more slowly than it can fall.
- A ground object shows its distance to the highest city surface at its position. Below a roof, a bridge or a tree, the
  highest surface is not the ground.

## Speeds

An estimate is a value for which this project has no source. Correct it when you find one.

| Object                | Values from a source                                                                                          | Estimates                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Person                | Usual walk 1.3 m/s and jog 4 to 8 mph ([1], [2]). Highest sprint 12.42 m/s ([3]). Terminal speed 55 m/s ([4]) | Limits between the ranges            |
| Dog                   | Walk 0.9 to 1.2 m/s, trot 1.8 to 2.6 m/s, tests up to 10 m/s ([5], [6])                                       | Limits between the ranges, size      |
| Cat                   | Change from walk to trot at 1 m/s ([7]). Short run 30 mph ([8], a pet website)                                | Trot, size                           |
| Horse                 | Walk 3.5 to 5 mph, canter 10 to 17 mph, gallop 25 to 30 mph, race 55 mph ([9])                                | Limit between trot and canter, size  |
| Pigeon                | Flight 40 to 60 mph, record 94.3 mph ([10], [11])                                                             | Size                                 |
| Bicycle               | Adults 8 to 12 mph ([12]), mean on a separate path 15.4 mph, class 3 e-bike 28 mph ([13])                     | Size with rider                      |
| Car, taxi, motorcycle | Midtown traffic 4.6 to 6.8 mph ([14]). City limit 25 mph ([15]). Sizes of the Camry and the NV200             | 75 mph limit, size of the motorcycle |
| Bus                   | City average 4 to 10 mph ([16]). Size of a 40 ft Xcelsior                                                     | 65 mph limit                         |
| Ferry                 | Cruise 16.3 kt, maximum 17 kt, length 97.5 m ([17])                                                           | Height                               |
| AW139                 | Cruise 165 kt ([18]), limit 167 kt ([19]), climb 10.9 m/s                                                     | 60 kt limit of an approach           |
| Cessna 172            | Stall 40 kt, cruise 124 kt, maximum 126 kt ([20])                                                             | 75 kt limit of an approach           |
| Boeing 737-800        | Approach 142 to 146 kt, size                                                                                  | All other speeds                     |
| Canopy                | Forward 20 to 25 mph, descent 13 to 17 ft/s, small canopy 46 mph and 29 ft/s ([21], [22], skydiver forums)    | None                                 |

## Trucks, buses, aircraft, boats and ships

Each type in `src/core/catalogVehicles.ts` has a `source` for its size and an `estimates` text for the values with no
source. The page shows both when the pointer is on the type.

- The length of a helicopter is with turning rotors.
- The height of a boat or a ship is above the water, and its origin is on the waterline. Most sources do not give this
  height, so it is an estimate.
- The limits between slow, cruise and maximum speed of a boat or a ship are estimates when the source gives only the
  maximum speed. For a warship, the source often says "more than" its maximum speed.
- The maximum Mach number of a jet is for high altitude. The catalog uses 295 m/s for Mach 1.
- The shapes are boxes at the true size. They are not models of the real form.

The AW139 body is 16.65 m long, the length with turning rotors. The fuselage is 13.53 m long ([19]). The value stays,
because the imported shots use it.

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
