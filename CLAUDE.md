# geoprevis

- `src/core` has no Cesium and no DOM. The server and the page both use it.
- `src/scene` is the only folder that imports Cesium. `src/ui` makes the panels. `server` reads and writes the project.
- All saved changes go through `AppState.edit`. It changes a copy, then replaces the project.
- Units are meters, seconds and degrees. Feet and mph are for display only.
- `heightM` is above the WGS84 ellipsoid, not above sea level. Use `seaLevelM` to convert.
- Object axes: x = right, y = front, z = up. The origin is the ground point below the object. Yaw is a compass direction.
- `sampleHeight` of Cesium ignores only the exact objects in its list. It does not look into a collection.
- A new person or animal goes in `src/core/catalogLiving.ts`. A new vehicle, aircraft or ship goes in `src/core/catalogVehicles.ts`. Set `source`, and list each value without a source in `estimates`.
- Shapes: `src/core/solids.ts` makes closed solids from cross-sections. People are in `shapesPeople.ts`, and vehicles are in `shapesRoad.ts`, `shapesRail.ts`, `shapesAir.ts` and `shapesShips.ts`. Each cross-section must be convex. A part with an opacity below 1 is for a turning rotor or a propeller.
- An aircraft with a retractable landing gear is drawn without it. A helicopter always has its gear.
- Node runs the TypeScript files directly. Use only syntax that Node can erase: no enum, no parameter properties.
- Do not add credentials, film data, or the ID of a Google Cloud project to this repository.
- Put the offset of a part in its geometry, not in the `modelMatrix` of its `GeometryInstance`. The export test compares the pixels with the data.
- The export draws through `src/scene/capture.ts`. It must put back each setting of the scene that it changes.
- The Google city stays out of the exported images by default. The server refuses it unless the local configuration permits it.
- Before a commit, run `npm run check` and `npm run test:browser`.
- `vite.config.ts` repairs a fault of Cesium with empty tiles. After an update of Cesium, the build stops if the repaired code changed. Run the browser tests: the test city contains the fault.
