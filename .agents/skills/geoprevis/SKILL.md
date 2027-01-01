---
name: geoprevis
description: Make, change, check and export storyboard shots in a real 3D city with the geoprevis command line. Use it when the user wants a camera position, a lens, or people, vehicles, aircraft or ships of the correct size in a shot, a reference frame for Nano Banana, Veo or Omni, or a corrected speed in a generated clip.
---

# geoprevis

Each shot has a camera A, an optional camera B, and objects that move from A to B. The commands change `project.json`. If the editor is open, it shows each change after approximately 1 second.

## Find the Program

This file is in `.agents/skills/geoprevis/` of the geoprevis repository. Resolve symbolic links to find the repository. Then use:

```sh
node <repository>/server/cli.ts --help
```

If the file is a copy, ask the user for the folder of the repository. In the text below, `geoprevis` means this command. If a package is missing, run `npm ci` in the repository. `render`, `surface` and `open` build the page of the editor if it is missing or old. They write this message to the error output.

## Work in This Order

1. **Find the project.** Ask for its folder, or make one: `geoprevis new <folder>`. For a vertical film, add `--frame 9:16`. Read it: `geoprevis check <folder> --json`.
   - If the user has no access to the Google city, or wants to try geoprevis, make the sample: `geoprevis sample <folder>`. It has 4 shots and a fictional city at 40.7, -74. This command is also a server, so it does not stop. Run it in the background and give the address to the user.
2. **Find the types:** `geoprevis types bus --json`. Use the `id`. Do not guess a size or a speed.
3. **Make the shot.** You must have the latitude and the longitude of the camera. If the user gives a place, find it: `geoprevis place "Brooklyn Bridge, New York" --json`. Do not guess the coordinates.

   ```sh
   geoprevis shot <folder> 1A --camera 40.7061,-73.9969,surface+1.7 --heading 300 --pitch -2 --lens 35 --seconds 4 --name "Bus on the avenue"
   ```

4. **Add the objects** in meters from camera A: forward, right, up.

   ```sh
   geoprevis object <folder> 1A bus --at 30,-4,surface --speed 25mph --direction away
   ```

5. **Move the camera**, if it moves: `geoprevis shot <folder> 1A --end 5,0,0 --end-pitch -4`.
6. **Read the answer of each command.** It gives the position in the frame, the distance, the speed and each `WARNING`. Repair each warning, or tell the user why it is correct.
7. **Look at the objects:** `geoprevis render <folder> --shot 1A --no-city --export <folder>/preview --json`, then open the guide images.
8. **Export:** `geoprevis render <folder> --shot 1A --json`. With a local city, read `visibility` and `warnings`: they tell you when a building or another object hides an object at A or B. Repair it, or tell the user.
9. Tell the user the files, the lens, the speeds and the warnings that stay. Ask the user to look at the shot in the editor: `geoprevis open <folder>`.

## Rules for the Values

- Write `left`, `right`, `away` or `toward` for a direction from camera A, or a compass angle. 0 is north and 90 is east.
- A speed has a unit: `mph`, `mps`, `kmh` or `kn`. All other values are meters, seconds and degrees.
- A height without `surface` is above sea level for `--camera`, and above camera A for `--at`, `--to` and `--end`. A negative value is below it.
- `surface` is the **highest** surface at that position. It can be a roof, a bridge or a tree. If two positions in a street have heights that are much different, move one of them.
- `place` sends its text to a public search service for occasional use. Write only the place and the city, never the film or the story. Make one search for each place, and keep the coordinates. A result is the center of the place, so move the camera away from it. Show the `credit` with a result.
- To change an object, give its id, for example `bus-1`. The command changes only the options that you give.
- To make a variation of a shot, use `geoprevis shot <folder> 1A --copy 1B --lens 85`. The other options change the copy. `--rename <new id>` changes the id, and `--position 1` puts the shot first in the list. Exported files keep the old id: tell the user.
- `--speed` with `--direction` calculates position B. The height stays the same, but an object that you put on `surface` in the same command stays on the surface. For a different height, use `--to`.
- For a curve, add `--via <forward,right,up>` for each point between A and B, in sequence. `--speed` then sets the length of the complete path, and `--direction` is the direction from the last point to B. A new list replaces the old one, and `--via none` removes it.
- For a slow start or stop, use `--easing start`, `stop` or `both`. `--speed` is then the highest speed. `--via` and `--easing` are only for the motion `steady`.
- With points, `--facing` is the direction at A, and the object keeps its angle to the path. Without it, the front looks where the object goes.
- The acceleration and the turn in the notes have no limit. Tell the user the numbers if they are high: 1 g is the acceleration of a fall.
- For a fall, use `--motion fall`. Without `--to`, the object falls to the surface below it. For a jump or a throw, use `--motion arc --to <forward,right,up>`.

- All shots have one frame format: `16:9`, `9:16`, `2.39:1`, `1:1` or `4:5`. `geoprevis frame <folder> 9:16` changes it for the complete project. Do this only when the user asks, then run `check`, because an object can now be outside the frame. With an open city, also run `geoprevis city <folder>` again, because the new frame can see more of it.
- `geoprevis surface <folder> <shot> 30,-4 80,-30` gives the height of the city at each position (forward,right) and changes nothing. Use it to find a street or a clear path. One command can have many positions and makes one root request.
- `track` in the JSON answer gives the position and the part in the frame at 5 times of the clip. For an object with `via` or `easing`, `positions` gives 25 positions. The exported images show only A and B.

## Limits

- **`check`, `shot` and `object` do not know the buildings.** `frame.visible` means only "in the frame". With the open city or a different local city, `render` gives `visiblePercent` at A and B, but not between them. With the Google city, `visibilityNote` tells you that nothing was measured: ask the user to look.
- Each command with `surface`, and each `render` with the Google city, makes 1 root request that Google bills. Put the values of one object in one command. For the open city, add `--open-city`, and for a different local city, add `--tiles <folder>` to `surface`, `shot`, `object` and `render`. A sample project needs no option.
- The commands `surface` and `render`, and each height with `surface`, start Chrome and a server on `127.0.0.1`. A sandbox can stop them. Ask for permission for this command. Do not calculate the height in a different way.
- Do not open the editor in a browser to move objects. The commands are exact.

## Google City

Google does not permit its city tiles as input for a model. You are a model. The JSON answer of `render` gives the city of the images:

- `"city": "google"`: do not open these images, and do not send them to Nano Banana, Veo or Omni. Give the user their paths.
- `"city": "local"` or `"city": false`: you can open them.

To see the buildings, or to send them to a model, make the open city. It has simple buildings from OpenStreetMap at their true positions:

```sh
geoprevis city <folder> --json
geoprevis render <folder> --shot 1A --open-city --json
```

- Make the shots first: the area comes from them. If `render` gives a problem because a saved shot is not in the area, run `geoprevis city <folder>` again.
- A new shot with `surface` at a new place has no area before you save it. Run `geoprevis city <folder> --at <lat,lon> --radius <m>` first. That area replaces the area of the other shots. After you save the shot, run `geoprevis city <folder>` without `--at` to get one area for all shots.
- The command sends the area to public map servers. The answers stay in the project, so a second run sends no request, except for a part of the map that had no data. Do not run it for many areas.
- Keep the credits in the picture, and tell the user about them: `© OpenStreetMap contributors` and the terrain line.
- A height can be an estimate. Read `docs/features/open-city.md` before you tell the user that a height is exact.

Do not change `exportCityImage` in the configuration. That decision belongs to the user.

## Image and Video Models

Read `docs/features/reference-frames.md` in the repository before you write a prompt. It has prompts, programs, the images that you can send, and the correction of the speed with `npm run retime`.

A generated image or clip costs money. Tell the user the model, the number of results and the Google Cloud project, and wait for a yes.
