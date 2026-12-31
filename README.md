# geoprevis

Frame storyboard shots in a real 3D city. Put objects of the correct size in the scene, move the camera and the
objects from A to B, and make sure that each movement is physically possible.

geoprevis runs on your machine. A project is a folder with a `project.json` file.

## Start

Node 24 or later is necessary.

```sh
npm ci
npm run build
npm run geoprevis -- new ~/Documents/geoprevis/my-film
npm run geoprevis -- open ~/Documents/geoprevis/my-film
```

Then open the address that the terminal shows.

## Google tiles

The city comes from Google Photorealistic 3D Tiles. Use one of these:

- An API key: set `GEOPREVIS_GOOGLE_API_KEY`.
- Your `gcloud` login: set `GEOPREVIS_GOOGLE_PROJECT` to the Google Cloud project that pays, and run
  `gcloud auth login`.

You can also put `googleApiKey` or `googleCloudProject` in `~/.config/geoprevis/config.json`. The browser never gets
the credential. Google bills each load of the page as one root request.

The page keeps up to 3 GB of tiles in memory. After a reload in the first 2 hours of a Google session, the tiles come
from the cache of the browser.

To use a local tileset, start with `open <folder> --tiles <folder with tileset.json>`.

## Objects

Press **Add object**, then search the list or select a category: people, animals, cars, trucks, buses, trains, civil and military aircraft, boats, ships
and warships. Each type has its true size. Select it, then click in the scene. The pointer on a type shows its size, its
usual speeds, its source and its estimates.

The compass moves the object by the distance beside it. It turns with the camera: the top of the dial is the direction
in which the camera looks. The position buttons change the moment that you select, A or B.

**Undo** (⌘Z or Ctrl+Z) takes back each saved change of the project. It does not take back a move of the camera on the
screen.

## Movement and gravity

The panel on the picture compares each object with the usual speeds of its type, such as walk, jog or cruise. A line
with ⚠ tells you that a movement is not possible or not natural. Each object has one of these motions:

| Button | In the file     | Path                                                                                                  |
| ------ | --------------- | ----------------------------------------------------------------------------------------------------- |
| Stays  | no end position | The object stays at A                                                                                 |
| Moves  | `steady`        | Constant speed from A to B                                                                            |
| Falls  | `fall`          | Fall from rest at A to the height of B, with air resistance when the object type has a terminal speed |
| Jumps  | `arc`           | Jump or throw that goes from A to B in the time of the clip                                           |

[docs/MOTION.md](docs/MOTION.md) gives the formulas, the speeds and their sources.

## Export

**Export shot** saves these files in the folder `exports` of the project. **Export all shots** does it for each shot.
A new export replaces the files with the same names.

| File                                             | Content                                                                      |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `<shot>_pov.jpg`, `<shot>_end_pov.jpg`           | The city alone, from camera A and camera B                                   |
| `<shot>_start_guide.jpg`, `<shot>_end_guide.jpg` | The same view with the objects at A and at B                                 |
| `<shot>_shot.json`                               | Cameras, lens, object sizes, positions in the frame, speeds and city credits |

The images are 1920 × 1080. The export waits until the city is complete. At the Brooklyn Bridge, one
shot takes approximately 30 seconds. If the city does not load, it
saves no image of that shot and tells you the reason. To use a different folder, start with `open <folder> --export
<folder>`.

### City in the images

With Google tiles, the export contains only the objects on a gray background. The
[policies of Google](https://developers.google.com/maps/documentation/tile/policies) and its
[usage rules](https://developers.google.com/maps/documentation/tile/usage-and-billing) do not permit saved images of the
tiles or their use for machine learning. If you have the permission of Google, or if you accept the risk, add this to
`~/.config/geoprevis/config.json` and start geoprevis again:

```json
{ "exportCityImage": true }
```

Each image with the city contains the credits of the data owners. A local tileset is always in the images.

## Import from NYC 3D Scout

```sh
npm run geoprevis -- import <old project folder> <new project folder>
```

The import does not change the old folder.

## Work on the code

| Command                | Result                                                           |
| ---------------------- | ---------------------------------------------------------------- |
| `npm run check`        | Types, lint, unit tests and build                                |
| `npm run test:browser` | Browser tests with a small local city. Run `npm run build` first |
| `npm run format`       | Format the code                                                  |

To also test the import on a real old project, set `GEOPREVIS_LEGACY_DIR` to its folder.
