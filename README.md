<div align="center">
  <img src="docs/assets/icon.svg" alt="geoprevis" width="112" />
  <h1>geoprevis</h1>
  <p>
    Frame storyboard shots in a real 3D city.<br />
    Put objects of the correct size in the scene, move them from A to B, and know that the shot is possible.<br />
    Then give the frames to Nano Banana and Veo.
  </p>
  <p>
    <a href="#about">About</a> &middot;
    <a href="#reference-frames-for-nano-banana-and-veo">Nano Banana &amp; Veo</a> &middot;
    <a href="#agent-friendly">Agents</a> &middot;
    <a href="#screenshots">Screenshots</a> &middot;
    <a href="#why-geoprevis">Why geoprevis</a> &middot;
    <a href="#install--quickstart">Install</a> &middot;
    <a href="#roadmap--status">Roadmap</a> &middot;
    <a href="#under-the-hood">Under the Hood</a> &middot;
    <a href="#documentation">Docs</a>
  </p>
</div>

## About

geoprevis is an editor for the step before the final picture. You fly through a real city, select a lens, and save the start and the end of each shot. Then you add people, cars, aircraft or ships from a catalog of 129 types, each with its true size.

It is for a director, a storyboard artist, or a person who makes images with AI and wants a reference that is correct. Each shot gives you clean images and a data file with the exact position, size, distance and speed of everything in the frame. geoprevis runs on your computer, and a project is a folder that belongs to you.

## Reference Frames for Nano Banana and Veo

An image model guesses the camera, the scale and the distance. geoprevis gives it a frame to follow. **You control the composition, and the model makes it realistic.**

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/frame-a.jpg" alt="First guide: a helicopter above a simple 3D city, right of the center" width="100%" /><br />
      <sub><b>First frame from geoprevis</b> &mdash; 24 mm lens, helicopter at 107 m, 65 % from the left.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/result-a.jpg" alt="The same view as a realistic picture" width="100%" /><br />
      <sub><b>The same frame from Nano Banana 3</b> &mdash; each building and the helicopter stay in position.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/frame-b.jpg" alt="Last guide: the helicopter is farther to the right" width="100%" /><br />
      <sub><b>Last frame, 4 seconds later</b> &mdash; 72 m farther at 40 mph, 85 % from the left.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/result-b.jpg" alt="The second view as a realistic picture with the same buildings and light" width="100%" /><br />
      <sub><b>The same frame from Nano Banana 3</b> &mdash; the same buildings, light and helicopter.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/result-veo.webp" alt="Clip from Veo: the helicopter flies to the right while the camera moves forward" width="100%" /><br />
      <sub><b>The clip from Veo 3.1</b> &mdash; from the first frame to the last frame in 4 seconds.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/result-omni.webp" alt="Clip from Omni: the same movement" width="100%" /><br />
      <sub><b>The clip from Gemini Omni 1.2 Flash</b> &mdash; geoprevis corrected its timing, so the speed agrees with the plan.</sub>
    </td>
  </tr>
</table>

1. **geoprevis** exports the two guides and their numbers.
2. **Nano Banana** changes each guide into a realistic frame, with your photos for the look.
3. **Veo** or **Gemini Omni** makes the clip between the first and the last frame.

| Benefit | Why |
| :--- | :--- |
| **Correct scale** | Each object has its true size and distance. A helicopter does not become as large as a building |
| **The same place in each frame** | Both frames come from one 3D city and from cameras that you know |
| **Fewer attempts** | The composition is ready. You change only the light, the materials and the style |
| **Movement that looks natural** | The distance, the time and the speed agree, with gravity. The lengths 4, 6 and 8 s are those of Veo 3.1 |
| **Exact words for the prompt** | The data file gives the lens, the position in the frame, the distance and the speed |
| **A correction for the speed** | If the model starts slowly or accelerates, `npm run retime` puts each frame at its correct time |
| **A way to examine the result** | Put the generated frame on the guide, and each difference is visible |

A prompt for the first frame can thus be exact:

```text
Image 1 is a 3D layout of the shot. Keep its camera, lens, perspective and composition exactly.
Turn the layout into a realistic film frame: late afternoon sun from the left, light haze, [...]
The yellow helicopter is an AW139, 16.65 m long, 107 m from the camera. Its center is 65 % from
the left and 50 % from the top, and it fills 14 % of the width.
```

[The full example](docs/features/reference-frames.md) has each prompt, the code for each model and a comparison with the guide. Google does not permit its own city tiles as input for a model: make [the open city](docs/features/open-city.md) with one command and send its guides.

## Agent Friendly

**Tell Claude Code, Codex or Antigravity what you want to see, and it makes the shot.** The repository contains a skill for the three agents. Start one in this folder and write:

```text
Use geoprevis. In ~/Documents/geoprevis/my-film, make shot 2A: a camera at eye level at
40.7061, -73.9969 that looks to the north-west, 35 mm, 4 seconds. A city bus goes away from us
at 25 mph, and a helicopter crosses from left to right above the street. Check it and export it.
```

| Agent | Start | Call the skill |
| :--- | :--- | :--- |
| **Claude Code** | `claude` | `/geoprevis` |
| **Codex** | `codex` | `$geoprevis` |
| **Antigravity** | `agy`, or the editor | `/geoprevis` |

- **Exact commands.** The agent writes "30 m forward, 4 m to the left, on the surface, 25 mph". geoprevis calculates the position on the earth.
- **Facts, not guesses.** Each change gives the position in the frame, the distance, the speed and the warnings, as text or JSON.
- **You see it.** The open editor shows each change after approximately 1 second, and **Undo** takes it back.

[Use with Claude Code, Codex and Antigravity](docs/features/agents.md) explains the setup in other folders, the permissions and the rules for the Google city.

## Screenshots

The pictures show a small fictional city, except the picture of the open city. With Google tiles, you work in the real place.

<img src="docs/assets/editor.png" alt="The editor: the panel of the shot on the left, and a helicopter that moves from A to B above a city" width="100%" />

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/export-guide.jpg" alt="An avenue with a person, a bus, a fire engine and a taxi at their true size" width="100%" /><br />
      <sub><b>True size</b> &mdash; a person, a bus, a fire engine and a taxi at street level, as an exported guide image.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/ships.jpg" alt="A tug, a ferry, an aircraft carrier and a container ship on a river" width="100%" /><br />
      <sub><b>From a tug to an aircraft carrier</b> &mdash; the catalog has people, animals, vehicles, trains, aircraft and ships.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/gravity.png" alt="A person falls from a roof, and the panel shows the time and the speed of the impact" width="100%" /><br />
      <sub><b>Gravity</b> &mdash; a fall shows its time and its impact speed. A movement that is not possible shows a warning.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/object-controls.png" alt="The compass that moves an object, with the height buttons and the distance of each click" width="80%" /><br />
      <sub><b>Compass</b> &mdash; it turns with the camera, so each letter is where that direction is in the picture.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/path.png" alt="A taxi goes around a corner through 2 points, and the panel shows its speed, acceleration and turn" width="100%" /><br />
      <sub><b>Curved paths</b> &mdash; add points, drag them in the picture, and start or stop slowly.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/open-city.jpg" alt="Lower Manhattan from the East River as simple blocks, with a helicopter and a ferry" width="100%" /><br />
      <sub><b>Open city</b> &mdash; a real place from OpenStreetMap. You can save this picture and send it to a model.</sub>
    </td>
  </tr>
</table>

## Why geoprevis

- **Find errors before they cost time.** A helicopter that does not fit in the street is visible in the first minute, not in the last review.
- **Use real lenses in real places.** The camera has a position, a height, a compass direction and a focal length. You can find the same view on location.
- **Keep movements natural.** geoprevis compares each speed with a walk, a jog or a cruise. It calculates falls and jumps with gravity.
- **Give exact facts to the next step.** The export contains the city alone, the guide with the objects, and a JSON file with the position of each object in the frame.
- **Work without fear.** Each change is saved, undo takes back up to 100 steps, and the project folder keeps older copies.
- **Keep control of your data.** There is no account. The server answers only on your computer, and the browser never gets your Google credential. Only a [place search](docs/features/shots-and-cameras.md#what-the-search-sends) sends a text that you type to a different service, and you can switch it off.

## Install & Quickstart

**Node 26 or later** is necessary.

```sh
git clone https://github.com/sbailliez/geoprevis.git
cd geoprevis
npm ci
npm run geoprevis -- sample
```

The last command opens the editor with 4 shots in a small fictional city. **No account is necessary.** Press **Play**, and hold the mouse on the name of the shot to read what you can try.

### Give Access to the City

The real city comes from Google Photorealistic 3D Tiles. Use an API key or your `gcloud` login:

```sh
export GEOPREVIS_GOOGLE_API_KEY=your-key
# or
gcloud auth login
export GEOPREVIS_GOOGLE_PROJECT=your-project-id
```

Google bills each load of the page as one root request. You can also work without a Google account. [The open city](docs/features/open-city.md) is a simple city from OpenStreetMap, and you can save its pictures and send them to a model:

```sh
npm run geoprevis -- city ~/Documents/geoprevis/my-film
npm run geoprevis -- open ~/Documents/geoprevis/my-film --open-city
```

The city is for the area of the shots, so make the first shot before it. Or add `--at <lat,lon> --radius <m>`.

### Make Your First Shot

```sh
npm run geoprevis -- new ~/Documents/geoprevis/my-film
npm run geoprevis -- open ~/Documents/geoprevis/my-film
```

1. Open the address that the terminal shows.
2. Type a place or an address in the field at the top, and select a result. Drag to look around, and use **W A S D** to move.
3. Press the name of the shot at the top, type a number, and press **Make the shot**.
4. Press **+ Add object**, select a type, and click in the picture.
5. Select **Moves**, then drag the object to its end.
6. Press **Export shot**. The files are in the folder `exports` of the project.

> [!NOTE]
> Google does not permit saved images of its city. By default, an export with Google tiles contains only the objects. For pictures with buildings, use [the open city](docs/features/open-city.md). Read [the rules and the setting](docs/features/export.md#the-city-in-the-images).

### Test Your Installation

```sh
npm run check          # types, lint, unit tests and build
npm run test:browser   # the editor in Chrome, with a small local city
```

## Roadmap & Status

| Feature                                                           |  Status  |
| :---------------------------------------------------------------- | :------: |
| Shots with start and end cameras, real lenses, playback           | &#x2705; |
| Catalog of 129 types with true sizes, speeds and sources          | &#x2705; |
| Gravity, jumps and speed warnings                                 | &#x2705; |
| Curved paths with points, and a slow start or stop                | &#x2705; |
| Real silhouettes for people, vehicles, trains, aircraft and ships | &#x2705; |
| Export of images and data                                         | &#x2705; |
| A city from open data, for images that you can save and send      | &#x2705; |
| Frames for cinema, television and telephones: 2.39:1, 16:9, 9:16  | &#x2705; |
| A warning when a building hides an object, with a local city      | &#x2705; |
| Rename, copy, sort and remove shots                               | &#x2705; |
| Undo, automatic save and history                                  | &#x2705; |
| Drag an object in the picture                                     | &#x2705; |
| Search for a place by its name or address                         | &#x2705; |
| Commands and a skill for Claude Code, Codex and Antigravity       | &#x2705; |
| A form for your own types, and import of 3D models                | &#x23F3; |
| Better shapes for animals                                         | &#x23F3; |

[Known limits](docs/LIMITS.md) tells you what geoprevis does not do.

## Under the Hood

- **City:** [CesiumJS](https://cesium.com/platform/cesiumjs/) draws the 3D tiles. A small Node server adds the credential to each request and lets the browser use its cache after a reload.
- **Core:** the file format, the catalog, the geography and the physics have no browser code. The server and the page use the same functions.
- **Safe files:** the server writes a temporary file and renames it. A revision stops two windows that change the same project.
- **Exact export:** the images have a fixed size and detail on each computer. A test compares the pixels with the position in the data file.
- **Tests:** unit, server and browser tests run for each push, with no request to Google.

[Architecture](docs/ARCHITECTURE.md) explains the details.

## Documentation

Start at the [documentation index](docs/README.md), or give [llms.txt](docs/llms.txt) to a program.

- **Getting Started:** [What's geoprevis](docs/what-is-geoprevis.md) &middot; [Installation](docs/installation.md)
- **Features:** [Shots and Cameras](docs/features/shots-and-cameras.md) &middot; [Objects](docs/features/objects.md) &middot; [Movement and Gravity](docs/features/movement-and-gravity.md) &middot; [Export](docs/features/export.md) &middot; [Reference Frames for Nano Banana and Veo](docs/features/reference-frames.md) &middot; [Use with Claude Code, Codex and Antigravity](docs/features/agents.md) &middot; [City Tiles](docs/features/city-tiles.md) &middot; [Open City](docs/features/open-city.md)
- **Customize:** [Configuration](docs/customize/configuration.md) &middot; [Object Types](docs/customize/object-types.md)
- **Reference:** [Command Line](docs/reference/cli.md) &middot; [Object Catalog](docs/reference/catalog.md) &middot; [Motion and Sources](docs/reference/motion.md) &middot; [Project Format](docs/reference/project-format.md) &middot; [Export Data](docs/reference/export-data.md) &middot; [Server API](docs/reference/server-api.md)
- **Internals:** [Architecture](docs/ARCHITECTURE.md) &middot; [Known Limits](docs/LIMITS.md) &middot; [Development](docs/development.md)

## License

geoprevis uses the [Apache License 2.0](LICENSE). Copyright 2026 Stephane Bailliez.

The license is for the code and the documentation of this repository. It does not include the Google tiles: you need your own access, and the [terms of Google](https://developers.google.com/maps/documentation/tile/policies) apply.

It also does not include the data of the open city. That data has [the license of OpenStreetMap](https://www.openstreetmap.org/copyright), and each picture must show [the credits](docs/features/open-city.md#data-and-credits).
