---
title: "Export"
---

# Export

**Export shot** saves the current shot. **Export all shots** saves each shot of the project. The files go to the folder `exports` of the project, or to the folder of `--export`. A new export replaces the files with the same names. It does not remove the files of a shot that has a new number or that you removed.

|                        City alone                        |                                   Guide with the objects                                    |
| :------------------------------------------------------: | :-----------------------------------------------------------------------------------------: |
| ![The avenue without objects](../assets/export-city.jpg) | ![The same view with a person, a bus, a fire engine and a taxi](../assets/export-guide.jpg) |

## Files

| File                     | Content                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| `<shot>_pov.jpg`         | The city alone from camera A                                                                     |
| `<shot>_end_pov.jpg`     | The city alone from camera B, if the shot has one                                                |
| `<shot>_start_guide.jpg` | The view at A with the objects                                                                   |
| `<shot>_end_guide.jpg`   | The view at B with the objects, if something moves                                               |
| `<shot>_shot.json`       | The cameras, the objects, their positions in the frame, their speeds and the credits of the city |

The images are 1920 × 1080, or the size of [the frame of the project](shots-and-cameras.md#select-the-frame). They do not contain paths, labels or the panel. The city image and the guide have the same camera, so you can put one on the other. [Export data](../reference/export-data.md) explains the JSON file.

To use these files with an image or video model, see [Reference frames for Nano Banana and Veo](reference-frames.md).

To export without the editor, use [`render`](../reference/cli.md#commands-for-scripts-and-agents).

## Time

The export waits until the city is complete at a fixed level of detail. It does not depend on the setting **Detail** or on your screen. With Google tiles, a complex place such as the Brooklyn Bridge can take approximately 30 seconds for each shot.

If a city does not load in 2 minutes, geoprevis saves no image of that shot, tells you the reason, and continues with the next shot. You can stop the export at any time.

## The Visible Part of an Object

With [the open city](open-city.md) or a different local tileset, the export measures how much of each object the image shows at A and at B. The result is below the export buttons, in the answer of `render`, and in the data file as [`visiblePercent`](../reference/export-data.md#moments).

geoprevis gives a warning when less than 30 % of the object is visible:

```text
1A at B: the city or another object hides 96 % of the part of City bus (bus-1) that is in the frame
```

An object that goes past a corner or a tree often shows only half of itself, and the image still tells what it is. With less than a third, it usually does not.

The measurement adds approximately 15 to 90 ms for one object at each position, and approximately 0.4 to 0.5 seconds for 20 objects. These times are from a computer with a graphics card and a small test city. Without a graphics card, one object can add 1 second at each position.

With Google tiles, geoprevis does not measure, also when `exportCityImage` is on. Google permits its tiles only for a picture that a person looks at, and not for an analysis. Look at the shot in the editor.

## The City in the Images

With [the open city](open-city.md) or a different local tileset, the city is always in the images, with the credits of its data. You can send the images with the open city to a model.

With Google tiles, the export contains only the objects on a gray background. The [policies of Google](https://developers.google.com/maps/documentation/tile/policies) and its [usage rules](https://developers.google.com/maps/documentation/tile/usage-and-billing) do not permit saved images of the tiles or their use for machine learning.

The setting `exportCityImage` is only for a person who has the permission of Google for saved images. In that case, add this to `~/.config/geoprevis/config.json` and start geoprevis again:

```json
{ "exportCityImage": true }
```

Each image with the Google city then contains the credits of the data owners. In a narrow image, they use more than one line. Without this setting, the server refuses the city images, also when a different program sends them.
