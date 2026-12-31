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

To use a local tileset, start with `open <folder> --tiles <folder with tileset.json>`.

## Objects

Search the list for a type: people, animals, cars, trucks, buses, civil and military aircraft, boats, ships and
warships. Each type has its true size. Select it, then click in the scene. The pointer on a type shows its size, its
usual speeds, its source and its estimates.

## Movement and gravity

The panel on the picture compares each object with the usual speeds of its type, such as walk, jog or cruise. A line
with ⚠ tells you that a movement is not possible or not natural. Each object has one of these motions:

| Motion | Path                                                                                                  |
| ------ | ----------------------------------------------------------------------------------------------------- |
| steady | Constant speed from A to B                                                                            |
| fall   | Fall from rest at A to the height of B, with air resistance when the object type has a terminal speed |
| arc    | Jump or throw that goes from A to B in the time of the clip                                           |

[docs/MOTION.md](docs/MOTION.md) gives the formulas, the speeds and their sources.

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
