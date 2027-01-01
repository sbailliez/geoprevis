---
title: "Project Format"
---

# Project Format

A project is a folder with one `project.json` file. It is plain text, so you can compare versions and keep it in git. `src/core/model.ts` is the exact definition.

```json
{
  "schemaVersion": 1,
  "name": "my-film",
  "shots": [
    {
      "id": "1A",
      "name": "Helicopter over the park",
      "notes": "",
      "clipSeconds": 4,
      "cameraStart": {
        "lat": 40.694957,
        "lon": -74.000828,
        "heightM": 66,
        "heading": 14,
        "pitch": -5,
        "lensMm": 24
      },
      "objects": [
        {
          "id": "aw139-1",
          "label": "AW139 helicopter",
          "definitionId": "aw139",
          "sizeM": { "length": 16.65, "width": 13.8, "height": 4.98 },
          "start": { "lat": 40.695813, "lon": -74.00026, "heightM": 55, "yaw": 62 },
          "motion": "steady"
        }
      ]
    }
  ],
  "objectDefinitions": []
}
```

## Units

| Field            | Unit                                                                         |
| ---------------- | ---------------------------------------------------------------------------- |
| `lat`, `lon`     | Degrees, WGS84                                                               |
| `heightM`        | Meters above the WGS84 ellipsoid. This is **not** the height above sea level |
| `heading`, `yaw` | Compass degrees. 0 is true north, 90 is east                                 |
| `pitch`          | Degrees. 0 is the horizon, −90 is straight down                              |
| `lensMm`         | Focal length for a sensor with a long side of 36 mm                          |
| `clipSeconds`    | Seconds                                                                      |

In New York, sea level is approximately 33 m below the ellipsoid. An object at sea level thus has a `heightM` of approximately −33. The editor shows feet above sea level, and it converts with the EGM96 model.

## Frame

The optional field `frame` of the project is the format of all images: `"16:9"`, `"9:16"`, `"2.39:1"`, `"1:1"` or `"4:5"`. Without it, the format is 16:9. The editor removes the field when you select 16:9. [Select the frame](../features/shots-and-cameras.md#select-the-frame) gives the size of each format.

## Fields of a Shot

| Field           | Necessary | Meaning                                                                          |
| --------------- | :-------: | -------------------------------------------------------------------------------- |
| `id`            |    yes    | Letters, digits, `_` and `-`, up to 64. It is the start of each export file name |
| `name`, `notes` |  `name`   | Text. `notes` shows when the pointer is on the shot                              |
| `clipSeconds`   |    yes    | Length, up to 600                                                                |
| `cameraStart`   |    yes    | Camera A                                                                         |
| `cameraEnd`     |    no     | Camera B. Without it, the camera stays at A                                      |
| `objects`       |    yes    | Up to 500 objects                                                                |

An object has a `start` and an optional `end`. Its `motion` is `steady`, `fall` or `arc`. `sizeM` is a copy of the size of the type. `objectDefinitions` contains [your own types](../customize/object-types.md).

An object with an `end` and the motion `steady` can have two more fields. For all other objects, they are an error:

| Field    | Meaning                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| `via`    | Up to 20 points between A and B, each with `lat`, `lon` and `heightM`. The object goes through them in sequence |
| `easing` | `start`, `stop` or `both` for a slow start, a slow stop, or the two. Without it, the speed is constant          |

## Checks

geoprevis checks the complete file when it reads it and before it writes it. A field that it does not know is an error. Two shots, or two objects of one shot, cannot have the same `id`.

A file with a higher `schemaVersion` does not open. Update geoprevis in that case.

## Changes From a Different Program

The open editor examines the file each second. If a different program changed it, the editor shows the new project and goes to the shot that changed. While the fields of a shot are open in the list of shots, the editor stays on that shot. **Undo** takes the change back. If the file is not correct, the editor keeps its project until the file is correct again.

Each save contains the revision that the page read. If you and the other program make a change at the same time, the server refuses the save and the page shows **Not saved**. Thus two windows cannot silently replace the work of each other. Reload the page to get the new file.

## History

Before a save, geoprevis copies the old file to `.history` in the project folder. It makes one copy in 5 minutes at most and keeps the 10 newest copies. To go back, stop the server and copy one of these files to `project.json`.
