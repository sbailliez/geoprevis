---
title: "Movement and Gravity"
---

# Movement and Gravity

geoprevis tells you if a movement is possible. It calculates gravity, and it compares each speed with the usual speeds of the type.

![A person falls from a roof, and the panel shows the time and the speed of the impact](../assets/gravity.png)

## The Four Motions

| Button    | Path                                              | In the file |
| --------- | ------------------------------------------------- | ----------- |
| **Stays** | The object stays at A                             | no `end`    |
| **Moves** | Constant speed from A to B                        | `steady`    |
| **Falls** | Fall from rest at A to the height of B            | `fall`      |
| **Jumps** | Jump or throw from A to B in the time of the clip | `arc`       |

When you select a motion for an object that stays, geoprevis makes position B and shows it. Then move the object to its end.

If you select **Falls** and B is not below A, geoprevis puts B on the surface of the city.

A fall has air resistance when the type has a terminal speed. A person, for example, does not fall faster than 55 m/s (123 mph). A jump has no air resistance.

## Read the Panel on the Picture

Each object has some lines of text:

- **Speed:** `72 m at 40.1 mph`.
- **Comparison:** `walk`, `jog`, `cruise` or `hover or approach`, from the usual speeds of the type.
- **Fall:** `falls 88 ft in 2.4 s, impact at 49.2 mph`.
- **Jump:** the launch speed and the highest point.
- **Support:** `on the surface`, or the distance to it.
- **Frame:** the position and the size of the object in percent of the picture, and its distance from the camera.

## Warnings

A line with ⚠ tells you that the movement is not possible or not natural.

| Warning                           | What to change                                           |
| --------------------------------- | -------------------------------------------------------- |
| `too fast for …`                  | Make the path shorter or the clip longer                 |
| `too slow to fly`                 | An airplane falls below this speed. Make the path longer |
| `climbs at …` or `sinks at …`     | Make the height difference smaller                       |
| `the clip ends before the impact` | Make the clip longer, or start lower                     |
| `goes down at a constant speed`   | Use **Falls** in place of **Moves**                      |
| `B must be below A for a fall`    | Lower B, or use **Jumps**                                |
| `… ft above the surface`          | Press **Put on surface**                                 |

geoprevis does not stop you. A film can break the rules on purpose, but then you know it.

[Motion and sources](../reference/motion.md) gives the formulas, the speeds and where they come from.
