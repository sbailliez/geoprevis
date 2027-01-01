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
| A train is one straight object                   | It does not bend in a curve                                          | Use the single subway car more than one time                  |
| Nothing moves its parts                          | People do not walk, and wheels do not turn                           | Describe the action in the notes                              |
| Your own types need a text editor                | The editor has no form for a type                                    | See [Object types](customize/object-types.md)                 |
| No drag in the picture                           | You move an object with the buttons and the fields                   | Type an exact value for the height and the direction          |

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
| The frame is 16:9                                            | There is no setting for a different format                         |
| You cannot rename, copy, sort or remove a shot in the editor | Edit `project.json`. The command `shot --remove` removes a shot    |
| `check` and the warnings do not know the buildings. An object can be in the frame and behind a building | Look at the shot in the editor |
| Undo starts again after a reload                             | Use a copy from [the history](reference/project-format.md#history) |
| There is no search for an address                            | Fly there, or give the coordinates to the command `shot`           |
