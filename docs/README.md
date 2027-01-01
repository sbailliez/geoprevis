---
title: "geoprevis Documentation"
---

# geoprevis Documentation

geoprevis is a local editor for storyboard shots in a real 3D city. It places objects at their true size, checks that each movement is possible, and exports reference images with exact data.

For an index that a program can read, see [llms.txt](llms.txt).

## Getting Started

- [What's geoprevis](what-is-geoprevis.md): What the editor is for, the words that it uses, and what it does not do.
- [Installation](installation.md): Node, the sample project, access to the city, the first project, the import, and common problems.

## Features

- [Shots and Cameras](features/shots-and-cameras.md): Make a shot, rename, copy, sort and remove shots, save the cameras A and B, move the camera, find a place, select the frame, play the shot, and use undo.
- [Objects](features/objects.md): Add an object, drag it in the picture or move it with the compass, and put it on the ground.
- [Movement and Gravity](features/movement-and-gravity.md): The four motions, the speed comparison, and the meaning of each warning.
- [Export](features/export.md): The images and the data of each shot, and the rules for the Google city.
- [Reference Frames for Nano Banana and Veo](features/reference-frames.md): The benefits, a full example with prompts and code, and which images you can send to a model.
- [Use with Claude Code, Codex and Antigravity](features/agents.md): Tell an agent what you want to see, set up the skill, and know the permissions and the rules.
- [City Tiles](features/city-tiles.md): Google tiles, their cache and cost, the detail setting, and local tilesets.
- [Open City](features/open-city.md): Make a city from open data. You can save its pictures and send them to a model.

## Customize

- [Configuration](customize/configuration.md): The configuration file and the environment variables.
- [Object Types](customize/object-types.md): Add your own type to a project or to the catalog.

## Reference

- [Command Line](reference/cli.md): Each command, option and default value.
- [Object Catalog](reference/catalog.md): The size and the usual speeds of all 129 built-in types.
- [Motion and Sources](reference/motion.md): The formulas of gravity, and the sources of the sizes and speeds.
- [Project Format](reference/project-format.md): The fields and units of `project.json`, the checks, and the history.
- [Export Data](reference/export-data.md): Each field of the JSON file of a shot.
- [Server API](reference/server-api.md): The local requests, the errors, and the protection of the server.

## Internals

- [Architecture](ARCHITECTURE.md): The parts of geoprevis and how a change, a tile and an export go through them.
- [Known Limits](LIMITS.md): What geoprevis does not do, and what you can do in its place.
- [Development](development.md): Commands, folders, tests, and the rules for this documentation.
