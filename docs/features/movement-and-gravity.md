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
| **Moves** | Move from A to B, straight or through points      | `steady`    |
| **Falls** | Fall from rest at A to the height of B            | `fall`      |
| **Jumps** | Jump or throw from A to B in the time of the clip | `arc`       |

When you select a motion for an object that stays, geoprevis makes position B and shows it. Then move the object to its end.

If you select **Falls** and B is not below A, geoprevis puts B on the surface of the city.

A fall has air resistance when the type has a terminal speed. A person, for example, does not fall faster than 55 m/s (123 mph). A jump has no air resistance.

## Points on the Path

![A taxi goes around a corner through 2 points, and the panel shows its speed, acceleration and turn](../assets/path.png)

An object that **Moves** goes straight from A to B. To make a curve, add points between them:

1. Move the time of the timeline to the place where you want the point.
2. Press **+ Add point**. At A or B, the point goes to the middle of the path.
3. Drag the object in the picture, or move the point with the compass and the height buttons, as you move A and B. **Put on surface** also works.

The object goes exactly through each point, and the line in the picture shows the curve with the number of each point. Press a number to change that point, or to remove it with **Remove point**. If you move A or B, the points stay. The maximum is 20 points.

The object turns with the curve. **Faces** sets its direction at A and at B, and between them the object keeps its angle to the path. When a point moves, A and B turn with the path, so this angle stays the same. Thus a helicopter can fly to its side, and a person can walk backward. **Face the path** turns the front to where the object goes.

## Start and Stop Slowly

**Speed** has four values: **Constant**, **Starts slowly**, **Stops slowly**, and **Starts and stops slowly**. An object that starts slowly is at rest at A. It accelerates during the first third of the clip. An object that stops slowly brakes during the last third and is at rest at B.

The object goes the same distance in the same time, so its highest speed is above the average. It is 1.2 times the average with one ramp, and 1.5 times with two. The warnings use the highest and the lowest speed.

A fall and a jump have no points and no slow start, because gravity sets their movement. If you select **Falls** or **Jumps**, geoprevis removes the points. **Undo** takes them back.

## Read the Panel on the Picture

Each object has some lines of text:

- **Speed:** `72 m at 40.1 mph`, or `72 m at up to 48.1 mph, average 40.1 mph` with a slow start. The distance is the length of the curve.
- **Comparison:** `walk`, `jog`, `cruise` or `hover or approach`, from the usual speeds of the type.
- **Acceleration:** `accelerates with 2.47 g at most`. 1 g is the acceleration of a fall.
- **Turn:** `tightest turn has a radius of 24 m, 1.97 g to the side at most`. There is no limit for these 2 facts, so they are never a warning.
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
| `too slow to fly at its lowest speed` | An airplane in the air cannot start from rest or stop. Use **Constant** |
| `climbs at …` or `sinks at …`     | Make the height difference smaller                       |
| `the clip ends before the impact` | Make the clip longer, or start lower                     |
| `goes down at a constant speed` or `goes down more slowly than a fall` | Use **Falls** in place of **Moves** |
| `B must be below A for a fall`    | Lower B, or use **Jumps**                                |
| `… ft above the surface`          | Press **Put on surface**                                 |

geoprevis does not stop you. A film can break the rules on purpose, but then you know it.

[Motion and sources](../reference/motion.md) gives the formulas, the speeds and where they come from.
