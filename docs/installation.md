---
title: "Installation"
---

# Installation

## What You Need

- **Node 24 or later.** Node runs the TypeScript files directly.
- **A browser with WebGL 2.** The tests use Chrome.
- **A source for a real city.** Use [Google Photorealistic 3D Tiles](features/city-tiles.md) or [the open city](features/open-city.md), which needs no account. The sample project has its own fictional city.

## Install and See the Sample

```sh
git clone https://github.com/sbailliez/geoprevis.git
cd geoprevis
npm ci
npm run geoprevis -- sample
```

The last command makes a project with a small fictional city and 4 shots, and opens it in your browser. No account is necessary. The first start also builds the page of the editor.

| Shot | What it shows |
| --- | --- |
| `1A` | A helicopter and a camera that move from A to B |
| `2A` | People and vehicles of the correct size on an avenue |
| `3A` | A fall with gravity, and the warning for a movement that is not possible |

Press **Play**. Hold the mouse on the name of the shot to read what you can try.

The project is in `~/Documents/geoprevis/sample`. To use a different folder, write it after `sample`. The same command opens the project again and keeps your changes. To start again from the beginning, remove the folder.

## Give Access to the City

Select one of these:

```sh
# An API key of the Google Maps Platform
export GEOPREVIS_GOOGLE_API_KEY=your-key

# Or your gcloud login, with the Google Cloud project that pays
gcloud auth login
export GEOPREVIS_GOOGLE_PROJECT=your-project-id
```

For [the open city](features/open-city.md), no access is necessary.

To keep the setting, put it in the [configuration file](customize/configuration.md). The browser never gets the credential.

## Make and Open a Project

```sh
npm run geoprevis -- new ~/Documents/geoprevis/my-film
npm run geoprevis -- open ~/Documents/geoprevis/my-film
```

The terminal shows the address, usually `http://127.0.0.1:8790`. Open it in the browser. The line at the top left of the picture shows **City loaded** when the city is complete.

Press **Control+C** in the terminal to stop the server. The editor saves each change immediately, so there is no save command.

## Import a Project of NYC 3D Scout

```sh
npm run geoprevis -- import <old project folder> <new project folder>
```

The import reads the old files and does not change them. It shows a line for each shot that it joined, for example when `8A_end` becomes the end camera of `8A`.

## Update

```sh
git pull
npm ci
```

Then start the server again and reload the page. geoprevis compares the page with its source and builds it again if the source changed.

## Troubleshooting

| Message or symptom                                         | Cause                                                   | What to do                                              |
| ---------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------- |
| `Cannot find package`                                      | The packages are not installed                          | Run `npm ci`                                            |
| `I cannot build the page`                                  | A package is missing, or the folder is read-only        | Run `npm ci && npm run build`                           |
| `Port 8790 is in use`                                      | A different program or a second geoprevis uses the port | Stop it, or add `--port 8791`                           |
| `No Google credential`                                     | No key and no Google Cloud project                      | [Give access to the city](#give-access-to-the-city), or run `npm run geoprevis -- sample` |
| `The gcloud login is not valid`                            | The login is too old                                    | Run `gcloud auth login`, then reload the page           |
| `Not saved: Another window or program changed the project` | The file changed after this page read it                | Reload the page. The change on the screen is lost       |
| Some tiles failed                                          | The network or Google had a problem                     | Reload the page                                         |
