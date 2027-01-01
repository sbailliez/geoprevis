---
title: "Command Line"
---

# Command Line

Run the commands from the folder of geoprevis. The `--` is necessary: npm gives everything after it to geoprevis.

```sh
npm run geoprevis -- <command>
```

## Commands

| Command                            | Result                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `sample [folder]`                  | Makes a [sample project](../installation.md#install-and-see-the-sample) with a fictional city and opens it. The default folder is `~/Documents/geoprevis/sample`. It keeps a sample that exists, and refuses a different project |
| `new <folder>`                     | Makes the folder and an empty `project.json`. It does not replace a project that exists. `--frame 9:16` sets [the frame](../features/shots-and-cameras.md#select-the-frame) |
| `open <folder>`                    | Starts the server for this project and shows its address                                |
| `import <old folder> <new folder>` | Makes a new project from a project of the NYC 3D Scout editor                           |
| `--help`                           | Shows the commands                                                                      |

## Options of `open` and `sample`

| Option              | Default             | Purpose                            |
| ------------------- | ------------------- | ---------------------------------- |
| `--port <number>`   | `8790`              | Port of the server on `127.0.0.1`  |
| `--tiles <folder>`  | Google tiles, or the fictional city of a sample | Folder with a local `tileset.json` |
| `--open-city`       | Google tiles, or the fictional city of a sample | The city of the command `city`. Do not use it with `--tiles` |
| `--export <folder>` | `<project>/exports` | Folder for the exported files      |

To open 2 projects at the same time, use 2 ports.

`sample` opens the browser only from a terminal that a person uses. In CI or for a program, it shows only the address.

`open`, `sample`, `render` and each command that uses the surface build the page if it is missing or older than its source. The message goes to the error output.

## Commands for Scripts and Agents

These commands do not open a window. Each one accepts `--json`. [Use with Claude Code, Codex and Antigravity](../features/agents.md) shows how an agent uses them.

| Command | Result |
| --- | --- |
| `types [words]` | The object types that have each word in their name, category or tags, with their size and speeds. `--project <folder>` includes the types of a project |
| `place <text>` | The latitude and the longitude of a place or an address, with a maximum of 5 results |
| `check <folder>` | The facts and the warnings of each shot. It does not load the city |
| `frame <folder> [format]` | Changes the frame of all shots to `16:9`, `9:16`, `2.39:1`, `1:1` or `4:5`. Without a format, it only shows the frame |
| `render <folder>` | The same files as **Export**, and the visible part of each object with a local tileset. `--no-city` draws only the objects |
| `city <folder>` | Makes [an open city](../features/open-city.md) in `<folder>/city` for the area of the shots. `--at <lat,lon> --radius <m>` selects a different area |
| `surface <folder> <shot> <forward,right>...` | The height of the city at one or more positions from camera A. It changes nothing |
| `shot <folder> <shot>` | Makes a shot, or changes the options that you give |
| `object <folder> <shot> <type>` | Adds an object. With the ID of an object in place of a type, it changes that object |

`check` and `render` use all shots. `--shot <id>` selects one, and you can write it more than one time. `render`, `surface`, `shot` and `object` also accept `--tiles`, `--open-city` and `--export`.

`place` sends the text to the [search service](../features/shots-and-cameras.md#what-the-search-sends), without a position. Write the city in the text. With `--json`, the answer has `places` and `credit`. Show the credit, "© OpenStreetMap contributors", with the results. If the text is a position, the command gives its latitude and longitude as numbers and sends nothing. A position in a form that it cannot read is an error.

### Options of `shot`

| Option | Purpose |
| --- | --- |
| `--camera <lat,lon,height>` | Camera A. It is necessary for a new shot. The height is above sea level |
| `--heading`, `--pitch`, `--lens` | Direction, tilt and focal length of camera A. A new shot has 0°, 0° and 35 mm |
| `--end <forward,right,up>` | Camera B, in meters from camera A. `none` removes camera B |
| `--end-heading`, `--end-pitch`, `--end-lens` | The values of camera B. Without them, camera B has those of camera A |
| `--seconds`, `--name`, `--notes` | Length of the clip and texts. A new shot has 4 seconds |
| `--rename <new id>` | Gives the shot a new ID. Exported files keep the old ID |
| `--copy <new id>` | Makes a complete copy after the shot. The other options and the answer are then for the copy |
| `--position <number>` | Place of the shot in the list, from 1. Do not use it with `--remove` |
| `--remove` | Removes the shot. Use only one of `--remove`, `--rename` and `--copy` |

### Options of `object`

| Option | Purpose |
| --- | --- |
| `--at <forward,right,up>` | Position A, in meters from camera A. It is necessary for a new object |
| `--to <forward,right,up>` | Position B, in meters from camera A. `none` removes the movement |
| `--speed <speed> --direction <direction>` | Calculates position B from the length of the clip. With `--easing`, this is the highest speed |
| `--via <forward,right,up>` | A point between A and B, in meters from camera A. Write it one time for each point, in sequence. The new list replaces the old one, and `none` removes all points |
| `--easing start`, `stop` or `both` | [A slow start or stop](../features/movement-and-gravity.md#start-and-stop-slowly). `none` gives a constant speed |
| `--motion steady`, `fall` or `arc` | [The movement](../features/movement-and-gravity.md). A fall without `--to` goes to the surface below |
| `--facing <direction>` | The front of the object. Without it, a new object that moves looks where it goes. With points, this is the direction at A, and the object keeps its angle to the path |
| `--label <text>` | The name in the panel |
| `--remove` | Removes the object |

### Values

- **Forward** is the compass direction of camera A, and it is horizontal. A negative value is behind, to the left or below.
- **Direction** is a compass angle, or `left`, `right`, `away` or `toward` for camera A.
- **Speed** has a unit: `40mph`, `18mps`, `60kmh` or `120kn`.
- **Height** can be `surface` or `surface+1.7`. This is the highest surface of the city at that position: a street, a roof, a bridge or a tree. The command then loads the city one time in a hidden browser.

```sh
npm run -s geoprevis -- place "Brooklyn Bridge, New York"
npm run -s geoprevis -- shot my-film 1A --camera 40.7061,-73.9969,surface+1.7 --heading 300 --pitch -2
npm run -s geoprevis -- object my-film 1A aw139 --at 120,-40,40 --speed 60kn --direction right
```

With points, `--direction` is the direction from the last point to B. The length of the complete path then agrees with `--speed`. `--via` and `--easing` are only for the motion `steady`: a change to a fall or a jump removes them.

```sh
npm run -s geoprevis -- object my-film 1A taxi --at 20,-4,surface --via 50,-4,surface --via 60,6,surface --to 60,40,surface --easing start
```

### The Answer

`check`, `shot` and `object` give the same facts as [the data of an export](export-data.md), without the city. The JSON answer of `check` also gives the `frame` of the project. Each shot also has:

| Field | Content |
| --- | --- |
| `warnings` | The problems of the shot as text |
| `visibilityNote` | Why the facts do not tell if a building hides an object. `frame.visible` tells only that the object is in the frame |
| `objects[].track` | At 5 times of the clip: the center of the object in the frame, and `inFramePercent`, the part of the object in the frame |

`render --json` gives:

| Field | Content |
| --- | --- |
| `city` | The city of the images: `local`, `google`, or `false` without a city |
| `files` | The saved files |
| `visibility` | For each shot and each moment, the [`visiblePercent`](export-data.md#moments) of each object |
| `visibilityNote` | Why `visibility` is empty: the Google city, or no city |
| `warnings` | One line for each object with less than 30 % visible, and for each shot that sees past the edge of the open city |
| `problems` | The shots that failed, the tiles that failed, and the shots with a camera or an object outside the open city |

## Correct a Generated Clip

`npm run retime` is a separate command. It corrects the speed of a clip from a video model with the data file of the shot. See [Correct the timing](../features/reference-frames.md#step-4-correct-the-timing).

```sh
npm run retime -- --help
```

## Exit Code

The exit code is 0 after a success and 1 after an error. A `render` with a problem in a shot also gives 1. A warning gives 0. The error text goes to the error output.
