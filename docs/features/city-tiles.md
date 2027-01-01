---
title: "City Tiles"
---

# City Tiles

The city is a 3D tileset. geoprevis can use one of these:

| City | Look | Saved images and models | Necessary |
| --- | --- | --- | --- |
| [Google](#google-photorealistic-3d-tiles) | A scan of the real place | Not permitted | A key or a `gcloud` login. Google bills it |
| [Open city](open-city.md) | Simple blocks at the true size | Permitted, with the credits | One command, without an account |
| [Your own tileset](#a-local-tileset) | That of your data | The license of your data applies | A tileset on your disk |

## Google Photorealistic 3D Tiles

Use an API key or your `gcloud` login. [Installation](../installation.md#give-access-to-the-city) gives the commands.

- **The credential stays on the server.** The page asks the local server for each tile, and the server adds the credential.
- **Google bills root requests.** Each load of the page sends one root request. [A command that uses the city](../reference/cli.md#commands-for-scripts-and-agents) also sends one. The tiles below it are part of that session.
- **The browser keeps the tiles.** In the first 2 hours of a Google session, a reload takes the tiles from the cache of the browser.
- **The page keeps the tiles in memory.** It can use up to 3 GB. If you go back to an earlier place, the tiles are usually still there.

Look at the [pricing of Google](https://developers.google.com/maps/documentation/tile/usage-and-billing) before you share a key.

## Detail

Open **Display** at the bottom of the panel to set the detail of the city on the screen.

| Setting    | Use                                      |
| ---------- | ---------------------------------------- |
| **Draft**  | Move in the city and find the shot       |
| **Medium** | Look at the buildings near the camera    |
| **Fine**   | Examine a place. It loads the most tiles |

The export always uses its own level of detail.

## A Local Tileset

[The open city](open-city.md) is a local tileset that geoprevis makes for you. To use a tileset from a different source, give its folder:

```sh
npm run geoprevis -- open ~/Documents/geoprevis/my-film --tiles ~/tiles/my-city
```

The folder must contain a `tileset.json` file in the [3D Tiles](https://www.ogc.org/standards/3dtiles/) format. The tileset must have its true position on the earth. geoprevis then sends no request to Google, and the exported images always contain the city. The export also tells you [when a building hides an object](export.md#the-visible-part-of-an-object).

## The Fictional City of the Sample

`npm run geoprevis -- sample` makes a small fictional city in the folder `city` of the sample project. The file `city/SAMPLE.txt` marks it. While that file is there, each command uses this city for the project, without `--tiles`. An exported image contains the city, and you can send it to a model.

## Credits

The picture shows the owners of the data at the bottom. Exported images with the city contain the same text. Do not remove it.
