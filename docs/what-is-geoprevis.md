---
title: "What's geoprevis"
---

# What's geoprevis

geoprevis is a local editor for storyboard shots. You put a camera in a real 3D city, add objects of the correct size, and move both from a start to an end. The result is a set of reference images and a data file for the person or the program that makes the final picture.

```sh
npm run geoprevis -- sample                                # 4 shots in a fictional city
npm run geoprevis -- new ~/Documents/geoprevis/my-film
npm run geoprevis -- open ~/Documents/geoprevis/my-film
```

## Why It Exists

A drawing or a generated image can look good and still be impossible. The helicopter is too large for the street, the runner moves at the speed of a car, or the lens cannot see that much of the skyline. These errors cost time when someone finds them late.

geoprevis gives each shot a ground truth:

1. **Real places.** The camera has a latitude, a longitude, a height, a direction and a lens. The city is at its true position.
2. **True sizes.** The catalog has 129 types, from a rat to an aircraft carrier. Each type has its length, width and height in meters.
3. **Possible movements.** geoprevis calculates gravity, compares each speed with the usual speeds of the type, and shows a warning when something is not natural.
4. **Data, not only pictures.** The export gives the position of each object in the frame, its distance, its speed and the field of view.

The main use is a reference frame for a model such as Nano Banana or Veo. See [the example with its benefits](features/reference-frames.md).

## Words

| Word    | Meaning                                                     |
| ------- | ----------------------------------------------------------- |
| Project | A folder with a `project.json` file. It contains all shots. |
| Shot    | One camera setup with a length in seconds and its objects.  |
| A and B | The start and the end of a shot. B is optional.             |
| Type    | An entry of the catalog, for example "City bus, 40 ft".     |
| Object  | One type that you put in one shot.                          |
| Guide   | An exported image that shows the objects.                   |

## Components

| Component               | Folder                  | Purpose                                                                                                     |
| ----------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Command line and server | `server/`               | Reads and writes the project, gets the city tiles, and saves the exports. It answers only on this computer. |
| Editor                  | `src/ui/`, `src/scene/` | The page in the browser: the panel, the 3D scene and the camera controls.                                   |
| Core                    | `src/core/`             | The file format, the catalog, the geography and the physics. The server and the page both use it.           |

## Non-Goals

- geoprevis does not make the final picture. It makes the reference for it.
- The shapes show the size, the form and the direction of an object. They are not detailed models.
- There is no account and no cloud storage. Your project stays in your folder.

## Next Steps

- [Installation](installation.md) to start the editor.
- [Shots and cameras](features/shots-and-cameras.md) to make the first shot.
- [Known limits](LIMITS.md) before you plan a large project.
