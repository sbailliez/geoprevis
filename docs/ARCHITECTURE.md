---
title: "Architecture"
---

# Architecture

geoprevis has a small local server and one page. Both use the same core for the file format, the geography and the physics, so they cannot disagree.

```text
 +--------------------------- Browser -----------------------------+
 |  src/ui             src/state.ts            src/scene           |
 |  panels, lists  <-> AppState            <-> Cesium viewer       |
 |  and overlay        project, view, undo     city, objects,      |
 |                          |                  camera controls     |
 |                     src/saver.ts            src/exporter.ts     |
 +--------------------------|-------------------------|------------+
                            | PUT /api/project        | PUT /api/export
                            v                         v
 +------------------- server/ on 127.0.0.1 ------------------------+
 |  projectStore.ts         googleTiles.ts       exportFiles.ts    |
 |  revision, history       adds credential      JPEG and JSON     |
 +--------|------------------------|---------------------|---------+
          v                        v                     v
     project.json          tile.googleapis.com        exports/

     src/core: model, catalog, shapes, camera, geo, motion, export data
     (no DOM and no Cesium, used by the browser and the server)
```

## Rules

- **One state.** `AppState` contains the project and the view. Each change calls the listeners one time in the next frame.
- **One way to change.** All saved changes go through `AppState.edit`. It changes a copy and then replaces the project, so undo is a list of earlier projects.
- **Cesium in one folder.** Only `src/scene` imports Cesium.
- **SI units inside.** Values are in meters, seconds and degrees. Feet and mph exist only on the screen.

## Save

`Saver` waits 0.4 seconds after a change and then sends the complete project. One request is active at a time, and the last change wins. After a network error, it tries again after 5 seconds.

`ProjectStore` compares the revision, checks the project, writes a temporary file and renames it. A crash thus cannot leave half a file. The revision is a hash of the file text, so a change from a text editor also counts.

`src/watcher.ts` asks the server each second for a new revision, and `AppState.load` shows the new project.

## City

`GoogleTiles` sends the tile requests to Google and adds the credential. The address of each tile contains the session of its root file. The server gives the root file a tag with its time, so the browser can use its cache again after a reload for 2 hours.

Cesium waits for some tiles that contain nothing, and then a large area stays coarse. `vite.config.ts` repairs this in the Cesium code during the build. If an update of Cesium changes that code, the build stops with a message.

`server/sampleProject.ts` makes the sample project, and `server/demoCity.ts` calculates its city. The files of the city are not in the repository.

### Open City

`server/openCity` makes a local tileset from open data. `osm.ts` and `terrain.ts` download and check the data, and `download.ts` keeps it in a cache. `area.ts` changes the map into a flat plane in meters. `ground.ts`, `buildings.ts` and `roads.ts` make the surfaces on that plane, and `mesh.ts` changes each point into its true position on the earth. `city.ts` writes one GLB file for each square of 300 m, and then renames the finished folder.

Each GLB file contains the credits in `asset.copyright`. Cesium shows them, and the export puts them in the picture. The package `earcut` divides the polygons with holes into triangles.

## Page

`npm run build` writes a hash of the source into `dist/source.txt`. `server/pageBuild.ts` compares it at each start and builds the page again if it is different. The new page replaces the old one only after a complete build.

## Objects

A type is data: a size, speeds and a list of parts. `solids.ts` makes closed solids from cross-sections, and `shapes*.ts` uses them for people, road vehicles, trains, aircraft and ships. `src/scene/objects.ts` draws opaque and transparent parts separately, and it draws a line only on sharp edges.

## Drag

`src/scene/controls.ts` reads the mouse, and `src/dragging.ts` decides what a drag changes. `src/core/drag.ts` has the geometry of a move in the air. For the ground, `Scene.cityAlong` finds the first point of the city on a line, without the objects. Each search draws one pixel of the scene, so there is only one move in each frame.

From `AppState.hold` to `AppState.release`, a change is only on the screen. Thus a drag is one undo step and one save.

## Movement

`placementAt` in `src/core/motion.ts` gives the position of an object at each time. The editor, the export, the report and the commands all use it. `src/core/path.ts` makes the curve of a path with points and keeps it until a point changes. `src/core/easing.ts` has the slow start and stop, and `src/core/editPath.ts` changes a path.

## Export

`src/scene/capture.ts` sets the scene to the size of the frame format with a fixed level of detail. `src/core/frame.ts` has the sizes. It waits until no tile is missing, and takes the picture without the labels. Then it puts each setting back. `src/core/exportShot.ts` calculates the data. A browser test compares the pixels of the guide with the position in the data.

`src/scene/visibility.ts` measures the visible part of each object after the pictures of a moment. It draws the object in one flat color, first alone and then with the city and the other objects, and it counts the pixels. It uses its own shapes, so the shapes of the pictures do not change. `notMeasured` in `src/core/visibility.ts` is the only place that permits a measurement, and it never permits one in the Google city.

## Commands for Agents

`server/agentCommands.ts` changes the project with `ProjectStore`, as the server does. `src/core/relative.ts` changes meters from the camera into a position, and `src/core/report.ts` calculates the facts and warnings. For the surface of the city and for `render`, `server/hiddenBrowser.ts` starts a temporary server and opens the page in Chrome without a window. The page then gives its functions in `src/automation.ts` to the command.

## Place Search

The page sends the text to the local server, and `server/placeSearch.ts` asks the search service. It sends one request at a time, limits the time and the size of the answer, checks the answer with Zod, and keeps the results in memory. `src/core/places.ts` calculates the view of the place from the height of the city there.

## Security

- The server listens only on `127.0.0.1` and checks the `Host`, `Origin` and `Sec-Fetch-Site` headers.
- The credential stays in the server process. It is not in the page, in the project or in the exports.
- An export can write only files with the permitted names, and only in the export folder.
