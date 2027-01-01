---
title: "Export Data"
---

# Export Data

The file `<shot>_shot.json` gives the facts about a shot. Use it to write a prompt, to place an element in a compositing program, or to check the final picture. geoprevis writes it after the images, so a new data file always has all its images.

See a [complete example](../assets/example-shot.json) from the demo project.

## Top Level

| Field                                  | Meaning                                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `schemaVersion`                        | `1`                                                                                            |
| `exportedAt`                           | Time of the export, in UTC                                                                     |
| `shot`, `name`, `notes`, `clipSeconds` | The same values as in the project                                                              |
| `image`                                | `widthPx`, `heightPx` and `sensorWidthMm`, from [the frame](../features/shots-and-cameras.md#select-the-frame) |
| `city`                                 | `source` (`google` or `local`), `inImages`, `credits`, and `failedTiles` since the page opened |
| `visibilityNote`                       | Why there is no `visiblePercent`. It is absent when geoprevis measured it                      |
| `cameraSpeedMps`                       | Average speed of the camera, if it has an end                                                  |
| `moments`                              | One entry for A, and one for B if something moves                                              |
| `objects`                              | The facts about each object that do not change during the shot                                 |

## `moments`

Each moment has its `name` (`A` or `B`), its time in `seconds`, and the names of its images in `cityFile` and `guideFile`.

- **`camera`** has the values of the project, plus `aboveSeaLevelM` and `horizontalFovDegrees`. This angle is for the width of the image, also when the height is larger.
- **`objects`** has the `id`, the `place` and the `frame` of each object.

The `frame` tells you where the object is in the image:

| Field                           | Meaning                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `xPercent`, `yPercent`          | Center of the object, from the top left of the image                               |
| `widthPercent`, `heightPercent` | Size of the box around the object, in percent of the image                         |
| `distanceM`                     | Distance from the camera                                                           |
| `visible`                       | `true` if a part of this box is in the frame. A building can still hide the object |

`frame` is `null` when a part of the object is behind the camera.

`visiblePercent` is next to `frame`. It tells you how much of the object the image shows:

- It is the number of pixels that show the object, in percent of the pixels of the same object with nothing in front of it.
- Only the part in the frame counts. An object that is half outside the frame, with nothing in front of it, has 100.
- The city and the other objects can hide the object. The ground is part of the city, so a part below the surface is hidden.
- A transparent part, such as a turning rotor, counts as a part of its object. It does not hide a different object.
- It is `null` when geoprevis finds no pixel of the object. The object is then outside the frame, or so small that it is less than approximately 1 pixel wide. Such a small object can still be a faint mark in the image.
- It is absent when geoprevis did not measure. `visibilityNote` then gives the reason.

To convert to pixels, multiply `xPercent` by `widthPx` / 100 and `yPercent` by `heightPx` / 100.

## `objects`

| Field                             | Meaning                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `id`, `label`, `type`, `category` | Which object it is                                                                        |
| `sizeM`                           | True size in meters                                                                       |
| `motion`                          | `none`, `steady`, `fall` or `arc`                                                         |
| `averageSpeedMps`                 | Length of the path divided by the length of the clip. For a fall or an arc, it is the distance from A to B |
| `highestSpeedMps`, `pathLengthM`  | The highest speed and the length of the curve. Only for `steady`                          |
| `via`                             | The points between A and B, each with `aboveSeaLevelM` and the time in `seconds` at which the object is there |
| `easing`                          | `start`, `stop` or `both` for a slow start or stop. Without it, the speed is constant     |
| `positions`                       | The `place` and the center in the `frame` at 25 equal times from A to B. Only for an object with `via` or `easing`. All other `steady` objects go straight at a constant speed |
| `motionNotes`                     | The lines about the movement that the editor shows. `warning` is `true` for a line with ⚠ |
