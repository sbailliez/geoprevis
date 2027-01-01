---
title: "Known Limits"
---

# Known Limits

This page tells you what geoprevis does not do, or does only in part.

## City

| Limit                                    | Result                                                            | What you can do                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The city is a scan of the past           | New buildings, cars and trees can be different today              | Compare important places with a recent photo                                        |
| Google city images are off by default    | The export shows only the objects                                 | Use a local tileset, or read [the rules](features/export.md#the-city-in-the-images) |
| The light does not change                | There is no night, rain or sun position                           | Write the light in the notes of the shot                                            |
| The highest surface counts as the ground | Below a bridge, a roof or a tree, **Put on surface** uses the top | Set the height by hand                                                              |

## Objects

| Limit                                            | Result                                                               | What you can do                                               |
| ------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| The shapes are simple                            | The size and the silhouette are correct, but details are approximate | Use the guide for scale and position, not for the look        |
| Airplanes with a retractable gear have no wheels | A parked airliner looks wrong                                        | Use it in flight                                              |
| Animals are boxes                                | They show the size, not the form                                     | See [Object types](customize/object-types.md) to make a shape |
| A train is one straight object                   | It cannot follow a curve                                             | Use the single subway car more than one time                  |
| Nothing moves its parts                          | People do not walk, and wheels do not turn                           | Describe the action in the notes                              |
| Your own types need a text editor                | The editor has no form for a type                                    | See [Object types](customize/object-types.md)                 |
| A drag does not turn an object                   | The front keeps its compass direction                                | Use the field **Faces**                                       |
| A drag uses the city on the screen               | With the detail **Draft**, the surface is approximate                | Select more detail, then press **Put on surface**             |

## Movement

| Limit                          | Result                                               |
| ------------------------------ | ---------------------------------------------------- |
| A path is straight from A to B | There are no curves and no points between them       |
| The speed is constant          | There is no acceleration, except in a fall or a jump |
| A jump has no air resistance   | A long throw goes too far                            |
| Nothing stops at a wall        | An object can go through a building                  |

## Editor

| Limit                                                        | Result                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| The frame is 16:9                                            | There is no setting for a different format                         |
| You cannot rename, copy, sort or remove a shot in the editor | Edit `project.json`. The command `shot --remove` removes a shot    |
| `check` and the warnings do not know the buildings. An object can be in the frame and behind a building | Look at the shot in the editor |
| Undo starts again after a reload                             | Use a copy from [the history](reference/project-format.md#history) |
| The place search uses OpenStreetMap | Some house numbers are missing. Type the coordinates, or the name of a place near it |
| The place search looks at the highest surface | A building can hide a street. Move the camera after the flight |
