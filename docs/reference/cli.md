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
| `new <folder>`                     | Makes the folder and an empty `project.json`. It does not replace a project that exists |
| `open <folder>`                    | Starts the server for this project and shows its address                                |
| `import <old folder> <new folder>` | Makes a new project from a project of the NYC 3D Scout editor                           |
| `--help`                           | Shows the commands                                                                      |

## Options of `open`

| Option              | Default             | Purpose                            |
| ------------------- | ------------------- | ---------------------------------- |
| `--port <number>`   | `8790`              | Port of the server on `127.0.0.1`  |
| `--tiles <folder>`  | Google tiles        | Folder with a local `tileset.json` |
| `--export <folder>` | `<project>/exports` | Folder for the exported files      |

To open 2 projects at the same time, use 2 ports.

## Correct a Generated Clip

`npm run retime` is a separate command. It corrects the speed of a clip from a video model with the data file of the shot. See [Correct the timing](../features/reference-frames.md#step-4-correct-the-timing).

```sh
npm run retime -- --help
```

## Exit Code

The exit code is 0 after a success and 1 after an error. The error text goes to the error output.
