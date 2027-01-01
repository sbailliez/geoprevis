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

If the file is a copy, ask the user for the folder of the repository. In the text below, `geoprevis` means this command. If a command says that the page is not built, run `npm ci && npm run build` in the repository.

## Work in This Order

1. **Find the project.** Ask for its folder, or make one: `geoprevis new <folder>`. Read it: `geoprevis check <folder> --json`.
2. **Find the types:** `geoprevis types bus --json`. Use the `id`. Do not guess a size or a speed.
3. **Make the shot.** You must have the latitude and the longitude of the camera.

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
8. **Export:** `geoprevis render <folder> --shot 1A --json`.
9. Tell the user the files, the lens, the speeds and the warnings that stay. Ask the user to look at the shot in the editor: `geoprevis open <folder>`.

## Rules for the Values

- Write `left`, `right`, `away` or `toward` for a direction from camera A, or a compass angle. 0 is north and 90 is east.
- A speed has a unit: `mph`, `mps`, `kmh` or `kn`. All other values are meters, seconds and degrees.
- A height without `surface` is above sea level for `--camera`, and above camera A for `--at`, `--to` and `--end`. A negative value is below it.
- `surface` is the **highest** surface at that position. It can be a roof, a bridge or a tree. If two positions in a street have heights that are much different, move one of them.
- To change an object, give its id, for example `bus-1`. The command changes only the options that you give.
- `--speed` with `--direction` calculates position B. The height stays the same, but an object that you put on `surface` in the same command stays on the surface. For a different height, use `--to`.
- For a fall, use `--motion fall`. Without `--to`, the object falls to the surface below it. For a jump or a throw, use `--motion arc --to <forward,right,up>`.

- `geoprevis surface <folder> <shot> 30,-4 80,-30` gives the height of the city at each position (forward,right) and changes nothing. Use it to find a street or a clear path. One command can have many positions and makes one root request.
- `track` in the JSON answer gives the position and the part in the frame at 5 times of the clip. The exported images show only A and B.

## Limits

- **Only `surface` and a city image know the buildings.** The facts can say that an object is visible when a building hides it. With the open city or a different local city, open the city images. With the Google city, ask the user to look.
- Each command with `surface`, and each `render` with the Google city, makes 1 root request that Google bills. Put the values of one object in one command. For the open city, add `--open-city`, and for a different local city, add `--tiles <folder>` to `surface`, `shot`, `object` and `render`.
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
- The command sends the area to public map servers. The answers stay in the project, so a second run sends nothing. Do not run it for many areas.
- Keep the credits in the picture, and tell the user about them: `© OpenStreetMap contributors` and the terrain line.
- A height can be an estimate. Read `docs/features/open-city.md` before you tell the user that a height is exact.

Do not change `exportCityImage` in the configuration. That decision belongs to the user.

## Image and Video Models

Read `docs/features/reference-frames.md` in the repository before you write a prompt. It has prompts, programs, the images that you can send, and the correction of the speed with `npm run retime`.

A generated image or clip costs money. Tell the user the model, the number of results and the Google Cloud project, and wait for a yes.
