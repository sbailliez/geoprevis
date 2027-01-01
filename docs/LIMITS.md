---
title: "Known Limits"
---

# Known Limits

This page tells you what geoprevis does not do, or does only in part.

## City

| Limit                                    | Result                                                            | What you can do                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The Google city is a scan of the past    | New buildings, cars and trees can be different today              | Compare important places with a recent photo                                        |
| Google city images are off by default    | The export shows only the objects                                 | Use [the open city](features/open-city.md), or read [the rules](features/export.md#the-city-in-the-images) |
| The open city is simple | It has blocks without windows, trees or bridge cables, and some heights are estimates | Read [its limits](features/open-city.md#limits), and give the model a photo of the place |
| The light does not change                | There is no night, rain or sun position                           | Write the light in the notes of the shot                                            |
| The highest surface counts as the ground | Below a bridge, a roof or a tree, **Put on surface** uses the top | Set the height by hand                                                              |

## Visible Part of an Object

| Limit | Result | What you can do |
| --- | --- | --- |
| geoprevis does not measure in the Google city | The data and the report have no `visiblePercent`. Google permits its tiles only for a picture | Look at the shot in the editor, or use [the open city](features/open-city.md) |
| geoprevis measures only at A and B | No warning tells you that a building hides an object between A and B. Each more position waits until the city is complete again | Play the shot in the editor |
| One pixel of the image is the smallest part | The value of an object with few pixels is approximate. An object less than 1 pixel wide can have no value | Use a longer lens, or move the camera |
| A transparent part of the city counts as solid | An object behind glass counts as hidden | Look at the image |

## Objects

| Limit                                            | Result                                                               | What you can do                                               |
| ------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| The shapes are simple                            | The size and the silhouette are correct, but details are approximate | Use the guide for scale and position, not for the look        |
| Airplanes with a retractable gear have no wheels | A parked airliner looks wrong                                        | Use it in flight                                              |
| Animals are boxes                                | They show the size, not the form                                     | See [Object types](customize/object-types.md) to make a shape |
| A train is one straight object                   | It does not bend in a curve                                          | Use the single subway car more than one time                  |
| Nothing moves its parts                          | People do not walk, and wheels do not turn                           | Describe the action in the notes                              |
| Your own types need a text editor                | The editor has no form for a type                                    | See [Object types](customize/object-types.md)                 |
| A drag does not turn an object                   | The front keeps its direction. Only a path with points turns it      | Use the field **Faces**                                       |
| A drag uses the city on the screen               | With the detail **Draft**, the surface is approximate                | Select more detail, then press **Put on surface**             |

## Movement

| Limit                                                        | Result                                                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| A path has 20 points at most, and the camera has none         | The camera goes straight from A to B                                       |
| A fall and a jump have no points and no slow start            | If you select one of them, geoprevis removes the points                    |
| One path has one speed                                       | An object cannot wait at a point. Only its start and its stop can be slow  |
| A slow start or stop always takes one third of the clip       | To make it softer, make the clip longer or the path shorter                |
| An object does not lean in a turn                            | A helicopter and a motorcycle stay level                                   |
| There is no warning for a strong acceleration or a tight turn | The panel gives the numbers. Compare them with what you know               |
| The height between 2 points does not follow the street        | On a hill, a car can go into the ground. Add points and put them on the surface |
| The exported images show only A and B                        | The data file has 25 positions of an object on a curve                     |
| A jump has no air resistance                                 | A long throw goes too far                                                  |
| Nothing stops at a wall                                      | An object can go through a building                                        |

## Editor

| Limit                                                        | Result                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| The frame format belongs to the project                      | All shots have the same format. Use 2 projects for 2 formats       |
| Exported files keep the old number of a shot                 | After a new number or a removal, remove the old files by hand      |
| `check` and the editor do not know if a building hides an object. An object can be in the frame and behind a building | Look at the shot in the editor, or export it with [the open city](features/open-city.md) to get [the visible part](features/export.md#the-visible-part-of-an-object) |
| Undo starts again after a reload                             | Use a copy from [the history](reference/project-format.md#history) |
| The place search uses OpenStreetMap | Some house numbers are missing. Type the coordinates, or the name of a place near it |
| The place search looks at the highest surface | A building can hide a street. Move the camera after the flight |
