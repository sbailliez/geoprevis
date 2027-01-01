---
title: "Open City"
---

# Open City

![Lower Manhattan from the East River as simple blocks, with a helicopter and a ferry](../assets/open-city.jpg)

The command `city` makes a simple 3D city from open data, at its true position on the earth. You can save its pictures and send them to an image or video model. Google does not permit this for its own city.

Plan the shots with the Google city if you want to see the real place. Then export the same shots with the open city. The cameras, the objects and the positions stay the same.

## Make the City

```sh
npm run geoprevis -- city ~/Documents/geoprevis/my-film
npm run geoprevis -- render ~/Documents/geoprevis/my-film --open-city
```

The first command prints its area, its result and the next commands. The city goes in the folder `city` of the project. If you run the command again, the new city replaces the old one. The old city stays if the command fails. The command does not change a folder `city` with files that it did not make.

`open`, `render`, `surface`, `shot` and `object` accept `--open-city`. They then send no request to Google. The export with the open city also measures [the visible part of each object](export.md#the-visible-part-of-an-object).

The [sample project](city-tiles.md#the-fictional-city-of-the-sample) has its fictional city in the same folder. The command `city` does not replace it. Use a different project for an open city.

### Area

Without an option, the city contains the cameras, the objects with the points of their paths, and what the cameras see in the frame format of the project, to a distance of 2.5 km. To select the area, use its center and its radius:

```sh
npm run geoprevis -- city ~/Documents/geoprevis/my-film --at 40.7061,-73.9969 --radius 1500
```

The largest area is 6 × 6 km, which is a radius of 3000 m. This area replaces the area of the shots.

Make the city again after you move or turn a camera, move an object to a new place, or select a wider lens or frame format. `render` gives a warning for each shot that sees past the edge of the area. It gives a problem for each shot with a camera or an object outside the area.

### Time and Size

These are the values of one computer for the area of the example above, in lower Manhattan and Brooklyn:

| Value | Result |
| --- | --- |
| Buildings | 4799, with 2715 building parts |
| Requests | 4 for the map and 9 for the terrain |
| Time | 15 seconds: 12 for the download and 3 for the city |
| Size on the disk | 42 MB |

## Data and Credits

| Data | Source | License |
| --- | --- | --- |
| Buildings, roads, bridges, water and parks | [OpenStreetMap](https://www.openstreetmap.org/copyright), through the Overpass API | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Height of the ground | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) of Mapzen on AWS | [Different for each supplier](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |

**Each picture must show the credits.** geoprevis writes them at the bottom of each exported image with the city, and in the field `credits` of the data file:

```text
© OpenStreetMap contributors • Terrain: Mapzen, U.S. Geological Survey, NOAA
```

In some countries, the line also has the name of the local supplier of the terrain. If you cut the line off, or if a model removes it, put the credits near the picture or in the credits of the film. If you give the folder `city` to other people, the ODbL also applies to that data.

## What the Services Receive

The command sends the area of the map to the Overpass server, and the numbers of the terrain tiles to AWS. It does not send the name of the project, the shots or the objects.

The public Overpass server is free and has limits. The command sends one map request at a time. If the server is busy, it waits and tries again, 5 times in total. To use a different server, set [`overpassUrl`](../customize/configuration.md).

The answers stay in the folder `.city-cache` of the project. A second city of the same area sends no request, except for a part of the map that had no data. To get new map data, remove that folder and run the command again.

## What Is Correct and What Is an Estimate

| Part | How it is made |
| --- | --- |
| Position and outline of a building | From the map |
| Height of a building | From the map. Without a height, each level is 3.2 m. Without levels, a building is 9 m high, and a small one such as a garage is 3.5 m. A building part without a height gets the height of its building |
| Shape of a building | A block, or the separate parts of the map, for example the steps of a tower. Roofs can be flat, a pyramid, a cone, a dome or one slope. Other roofs are flat |
| Ground | From the terrain data, with one height each 10 m. The command removes errors and buildings from that data. It finds a building by its steep walls |
| Water | Flat. The sea and a river with a tide are at 0 m above sea level |
| Roads and parks | Flat colors on the ground |
| Bridges | A deck. Its height comes from the map, or it is 6 m for each level. It goes down to the ground with a slope of 4 %. It is never below the line between its two ends |
| Colors | Calm colors that the program selects. A color on the map changes them in part |

The command prints how many buildings have an estimated height, and how many elements of the map were not correct. It does not use those elements.

In the example area, `surface` gives these heights above sea level:

| Place | Open city | Value of the map |
| --- | --- | --- |
| Flat roof of One World Trade Center | 417.2 m | 417 m above the ground |
| Deck in the center of the Brooklyn Bridge | 41 m | 41 m |
| East River | 0.0 m | 0 m |

## Limits

- There are no windows, doors, trees, signs or parked cars. The picture is a guide for the composition. The model or your photo must supply the details.
- The quality of the map is different for each place. Many towns have outlines without heights.
- A suspension bridge has its towers and its deck, but no cables. A tower is a solid block, so the road goes into it.
- Some buildings on the map have only some of their parts, and the map does not tell what is between them. The city can show such a place too low.
- A narrow natural form that is steeper than 50 %, such as a small rock hill, can become flat. Near a building on a ridge or in a valley, the ground can become flat to a distance of approximately 100 m.
- Where the terrain data has a resolution of 30 m, a building lower than approximately 15 m can stay in the ground. Its top and the streets near it are then too high.
- A bridge on the map has no height for its deck in most places. The free space below it is then an estimate.
- A tunnel is not in the city. The ground above it is closed.
- Two walls at almost the same position can show small dots in a picture from a long distance.
- Outside the area, there is only a flat plate to the horizon. `surface` gives an error there.
- If the map has no buildings and no roads in the area, the command gives a warning.
- If the coastline of the map has a gap, the city has no sea, and the command gives a warning.

[City tiles](city-tiles.md) compares the sources of the city.
