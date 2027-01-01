---
title: "Object Types"
---

# Object Types

You can add a type to one project or to the built-in catalog. The format is the same.

## Add a Type to a Project

Stop the server, and add an entry to `objectDefinitions` in `project.json`. This example is a kiosk:

```json
{
  "id": "kiosk",
  "name": "News kiosk",
  "category": "street",
  "tags": ["newspaper", "stand"],
  "sizeM": { "length": 2.5, "width": 4, "height": 2.8 },
  "placement": "ground",
  "speeds": [],
  "estimates": "All dimensions",
  "shape": {
    "kind": "parts",
    "parts": [
      {
        "kind": "box",
        "size": { "length": 2.5, "width": 4, "height": 2.8 },
        "center": [0, 0, 1.4],
        "color": "#2f6f4f",
        "opacity": 1
      }
    ]
  }
}
```

Start the server again. The type is in the list, in its own category. If its `id` is the same as a built-in type, your type replaces it in this project.

## Fields

| Field                      | Meaning                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `id`                       | Letters, digits, `_` and `-`. Objects use it to find their type                                   |
| `name`, `category`, `tags` | The search looks in all three                                                                     |
| `sizeM`                    | True length, width and height in meters                                                           |
| `placement`                | `ground` goes to the point that you click. `air` starts in front of the camera. `any` can do both |
| `speeds`                   | Usual speeds from slow to fast, each with a `name`, `minMps` and `maxMps`                         |
| `slowestMps`               | An airplane cannot fly more slowly                                                                |
| `climbMps`, `sinkMps`      | Highest vertical speeds                                                                           |
| `terminalMps`              | Highest speed of a fall. Without it, a fall has no air resistance                                 |
| `source`, `estimates`      | Where the values come from, and which values have no source                                       |
| `shape`                    | The parts that geoprevis draws                                                                    |

All speeds are in meters per second.

## Parts

The axes are x = right, y = front and z = up, in meters. The origin is the ground point below the object.

| Kind       | Fields                                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `box`      | `size`, `center`, `color`, `opacity`                                                                                                |
| `cylinder` | `radius`, `height`, `center`, `color`, `opacity`. Its axis is vertical                                                              |
| `solid`    | `points`, `faces`, `color`, `opacity`. Each face is a convex list of point numbers, counterclockwise when you look from the outside |
| `line`     | `from`, `to`, `color`                                                                                                               |

A color has the form `#rrggbb`. Use an opacity below 1 only for something transparent, such as a turning rotor.

## Add a Type to the Catalog

1. Put a person or an animal in `src/core/catalogLiving.ts`. Put a vehicle, an aircraft or a ship in `src/core/catalogVehicles.ts`.
2. Use the functions of `src/core/shapes*.ts` to make the shape. They take the size of the type.
3. Set `source`. Write each value without a source in `estimates`.
4. Run `npm run docs:catalog` to update the [object catalog](../reference/catalog.md).
5. Run `npm run check`. A test compares the drawn shape with the size and makes sure that each solid is closed.
