---
title: "Installation"
---

# Installation

## What You Need

- **Node 24 or later.** Node runs the TypeScript files directly, so there is no build step for the server.
- **A browser with WebGL 2.** The tests use Chrome.
- **A source for the city.** Use [Google Photorealistic 3D Tiles](features/city-tiles.md) or [the open city](features/open-city.md), which needs no account.

## Install and Build

```sh
git clone https://github.com/sbailliez/geoprevis.git
cd geoprevis
npm ci
npm run build
```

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
npm run build
```

Then start the server again and reload the page.

## Troubleshooting

| Message or symptom                                         | Cause                                                   | What to do                                              |
| ---------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------- |
| `The page is not built`                                    | There is no `dist` folder                               | Run `npm run build`                                     |
| `Port 8790 is in use`                                      | A different program or a second geoprevis uses the port | Stop it, or add `--port 8791`                           |
| `No Google credential`                                     | No key and no Google Cloud project                      | See [Give access to the city](#give-access-to-the-city) |
| `The gcloud login is not valid`                            | The login is too old                                    | Run `gcloud auth login`, then reload the page           |
| `Not saved: Another window or program changed the project` | The file changed after this page read it                | Reload the page. The change on the screen is lost       |
| Some tiles failed                                          | The network or Google had a problem                     | Reload the page                                         |
