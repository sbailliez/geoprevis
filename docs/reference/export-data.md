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
| `visible`                       | `true` if a part of this box is in the image. A building can still hide the object |

`frame` is `null` when a part of the object is behind the camera.

To convert to pixels, multiply `xPercent` by `widthPx` / 100 and `yPercent` by `heightPx` / 100.

## `objects`

| Field                             | Meaning                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `id`, `label`, `type`, `category` | Which object it is                                                                        |
| `sizeM`                           | True size in meters                                                                       |
| `motion`                          | `none`, `steady`, `fall` or `arc`                                                         |
| `averageSpeedMps`                 | Distance from A to B divided by the length of the clip                                    |
| `motionNotes`                     | The lines about the movement that the editor shows. `warning` is `true` for a line with ⚠ |
