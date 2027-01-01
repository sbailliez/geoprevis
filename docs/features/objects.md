---
title: "Objects"
---

# Objects

The catalog has 129 types in 13 categories: people, animals, sea animals, cars, buses, trucks, trains, civil aircraft, military aircraft, military vehicles, boats, ships and warships. Each type has its true length, width and height. The [object catalog](../reference/catalog.md) lists all of them.

![Ships of the catalog on the river: a tug, a ferry, an aircraft carrier and a container ship](../assets/ships.jpg)

## Add an Object

1. Press **+ Add object**.
2. Type a word, such as `bus` or `F-16`, or select a category. The list shows the largest dimension of each type. Hold the pointer on a type to see its size, its usual speeds and its source.
3. Press the type, then click in the picture.

A ground object, such as a car, goes to the point that you click. An aircraft starts in the air in front of the camera. Press **Esc** to cancel.

<img src="../assets/object-types.png" alt="The list of object types with a search for ship" width="340" />

## Move an Object

### In the Picture

Click an object to select it. Drag it to move it.

| Input | Result |
| --- | --- |
| Drag an object that stands on the city | It follows the surface below the pointer. At a wall, it stays at the foot of the wall |
| Drag an object in the air | It keeps its height and moves horizontally |
| **Shift**+drag an object | Only its height changes |
| **Esc** during a drag | The object goes back |
| Drag the city | The camera turns |

- An object from the types for the air, such as an airplane, always keeps its height. All other objects follow the surface if they stand on it, or are less than 1 m or 2 % of their distance above it. They keep that small height above the surface. After **Shift**, an object keeps its height until the end of the drag. To put a raised object on the city again, press **Put on surface**.
- If the object moves from A to B, the picture shows a weak copy at each end. Drag a copy to move that end. To move [a point between A and B](movement-and-gravity.md#points-on-the-path), press its number, then drag the object. Between two points, a click selects the object, but a drag turns the camera.
- The object stays at its last place when the pointer is above the horizon or on a part of the city that is not loaded. The pointer then shows that the place is not possible.
- One drag goes to a maximum of 500 m from the camera, or to 2 times the distance of the object if that is more.
- One drag is one step of **Undo**.
- If an object fills the picture, use the arrow keys to turn the camera.

### With the Panel

<img src="../assets/object-controls.png" alt="The compass, the height buttons and the distance of each click" width="420" />

- **Compass.** Press N, E, S or W to move the object in that direction. The dial turns with the camera: the top is the direction in which the camera looks. If you press the letter at the top, the object moves away from you.
- **▲ and ▼** change the height.
- **0.1 m, 1 m, 10 m** set the distance of each click.
- **Faces** turns the front of the object to a compass direction.
- **Put on surface** moves the object to the highest surface of the city at its position. The city below the object must be visible in the picture.
- **Same height as A** copies the height. It is visible at B and at a point of the path.

N is true north. A street grid can have a different direction: in Manhattan, the avenues point approximately 29° to the east of north.

If an object moves, the title shows **Position at A** or **Position at B**. Select the card A or B at the top of the panel to change the other position. An object can also go through [points between A and B](movement-and-gravity.md#points-on-the-path).

## Shapes

People, vehicles, aircraft and ships have a real silhouette, so the front is clear. Rotors and propellers are transparent disks. Animals are made of simple boxes. The [limits](../LIMITS.md#objects) tell you what the shapes do not show.

If a project uses a type that this version does not have, geoprevis draws a red box of the correct size.

## Your Own Types

A project can contain its own types, with a size, speeds and a shape. See [Object types](../customize/object-types.md).
