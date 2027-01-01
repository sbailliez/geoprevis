---
title: "Use with Claude Code, Codex and Antigravity"
---

# Use with Claude Code, Codex and Antigravity

You can tell an agent what you want to see, and it makes the shot. geoprevis has commands for this work and a skill that tells the agent how to use them.

```text
Use geoprevis. In ~/Documents/geoprevis/my-film, make shot 2A: a camera at eye level at
40.7061, -73.9969 that looks to the north-west, 35 mm, 4 seconds. A city bus goes away from us
at 25 mph, and a helicopter crosses from left to right above the street. Check it and export it.
```

## Why It Works Well

| For an agent | Why |
| --- | --- |
| **Meters from the camera** | The agent writes "30 m forward, 4 m to the left". geoprevis calculates the latitude, the longitude and the height |
| **Facts after each change** | Each command gives the position in the frame, the distance, the speed and the warnings. The agent corrects its work without an image |
| **The true size** | The agent selects a type from the catalog. It does not guess a length or a speed |
| **No window** | The export and the search for the surface use a hidden browser |
| **JSON** | Each command for an agent accepts `--json` |
| **You see the work** | The open editor shows each change after approximately 1 second, and **Undo** takes it back |

## Set Up Your Agent

[Install geoprevis](../installation.md) first. The skill is in `.agents/skills/geoprevis`.

### In the Folder of geoprevis

There is nothing to install. Start the agent in this folder:

| Agent | Start | Call the skill |
| --- | --- | --- |
| Claude Code | `claude` | `/geoprevis` |
| Codex | `codex` | `$geoprevis` |
| Antigravity | `agy`, or open the folder in the editor | `/geoprevis` |

You can also write your request in plain words. The agent then finds the skill from its description.

### In Each Folder

To use the skill from the folder of your film, run these commands one time in the folder of geoprevis:

```sh
# Claude Code
mkdir -p ~/.claude/skills && ln -s "$PWD/.agents/skills/geoprevis" ~/.claude/skills/geoprevis
# Codex
mkdir -p ~/.agents/skills && ln -s "$PWD/.agents/skills/geoprevis" ~/.agents/skills/geoprevis
# Antigravity
mkdir -p ~/.gemini/config/skills && ln -s "$PWD/.agents/skills/geoprevis" ~/.gemini/config/skills/geoprevis
```

The documentation of Antigravity does not tell you if it follows a link. If it does not find the skill, copy the folder, and tell the agent where geoprevis is.

## An Example

These are the commands that an agent runs for a bus on an avenue:

```sh
npm run -s geoprevis -- types city bus
npm run -s geoprevis -- shot my-film 1A --camera 40.7061,-73.9969,surface+1.7 --heading 300 --lens 35 --name "Bus"
npm run -s geoprevis -- object my-film 1A bus --at 30,-4,surface --speed 25mph --direction away
npm run -s geoprevis -- render my-film --shot 1A --json
```

[Command Line](../reference/cli.md#commands-for-scripts-and-agents) explains each option.

## Permissions

An agent can run its commands in a sandbox. `types` and `check` only read files. `place` and `city` need the network. `shot`, `object` and `frame <folder> <format>` write the project file. `render`, `surface`, and each height with `surface` also start Chrome and a server on `127.0.0.1`. If the sandbox stops them, permit the command when the agent asks.

If the film is not in the folder of the agent, give access to it:

```sh
claude --add-dir ~/Documents/geoprevis
codex --add-dir ~/Documents/geoprevis
agy --add-dir ~/Documents/geoprevis
```

## Rules and Cost

- **Google city:** Google does not permit its tiles as input for a model, and an agent is a model. The skill tells the agent not to open an image with the Google city. By default, an export with Google tiles does not contain the city. Read [the rules](export.md#the-city-in-the-images).
- **Open city:** an agent can look at [the open city](open-city.md), because its data is free to use. Tell the agent to make it, and it can then examine its own shot with the buildings.
- **Tiles:** each command that uses `surface`, and each `render` with the Google city, makes one root request. Google bills it. `check`, and `render` without the city, make none.
- **Images and clips:** the skill tells the agent to ask you before it pays for a result from Nano Banana, Veo or Omni.

## What the Agent Cannot Know

- `check`, `shot` and `object` do not know the buildings. An object can be in the frame and behind a building. With [the open city](open-city.md) or a different local tileset, `render` measures [the visible part of each object](export.md#the-visible-part-of-an-object). With Google tiles, look at the shot in the editor.
- `surface` is the highest surface at a position, so it can be a roof or a bridge. `check` warns when a vehicle or a person changes its height as no street does.
- An agent can have a wrong latitude or longitude for a place. The command `place` finds the coordinates of a name or an address. For an exact position, fly to the place and save the camera.
