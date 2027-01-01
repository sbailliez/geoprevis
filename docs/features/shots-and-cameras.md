---
title: "Shots and Cameras"
---

# Shots and Cameras

A shot has a start camera (A), an optional end camera (B) and a length. The panel on the left shows only the current shot, in the order in which you work.

![The editor with a helicopter that moves from A to B](../assets/editor.png)

## Make a Shot

1. Move the camera in the picture to the view that you want.
2. Press the name of the shot at the top of the panel. The list of shots opens.
3. Below the list, type a number and a description, then press **Make the shot**. The present view becomes camera A.

The list has a search for numbers, descriptions and notes. The arrows **‹** and **›** go to the previous and the next shot.

## Change the List

Open the list and press **⋯** next to a shot. This selects the shot and shows its fields below the list.

| Control | Result |
| --- | --- |
| **Number** | The new number of the shot. Press Enter, or go to a different field. Escape takes back the text |
| **Description** | The new text. Without a text, the shot shows its number |
| **Move up**, **Move down** | Changes the position in the list. With a search, the shot moves past the shots that you see |
| **Copy** | Puts a complete copy after the shot and selects it. The copy gets the next free number, such as 7D after 7C |
| **Remove** | Removes the shot and selects the next one. There is no question before it, because **Undo** brings the shot back |
| **Done** | Shows the form for a new shot again |

**Sort by number** puts all shots in the order of their numbers, with 2 before 10.

The editor refuses a number that a different shot has. It also refuses a number that gives the same export files, such as 1a and 1A.

> [!WARNING]
> The number is the start of each export file name. After a new number or a removal, the files of the old number stay in the folder `exports`. Export the shot again, and remove the old files by hand.

## Start and End

Each card has its own buttons, so you cannot mix A and B.

| You see                     | It means                                                      |
| --------------------------- | ------------------------------------------------------------- |
| **On screen**               | The picture shows the saved camera                            |
| **View changed**, in yellow | You moved the camera and did not save it. Press **Save view** |
| **Saved**                   | This camera is saved, and the picture shows something else    |
| **No camera**               | The shot has no end camera. The camera stays at A             |

Press a card to go to that moment. The selected card also sets which position of an object you change. See [Objects](objects.md#move-an-object).

## Move the Camera

| Input                           | Result                                  |
| ------------------------------- | --------------------------------------- |
| Drag the city                   | Look around                             |
| Right-drag, Alt+drag, or scroll | Move                                    |
| Shift+scroll                    | Change the height                       |
| **W A S D**                     | Move at 60 m/s                          |
| **Q** and **E**                 | Down and up at 30 m/s                   |
| Arrow keys                      | Turn and tilt                           |
| **Shift** with a key            | 5 times faster, or 2.5 times for a turn |

A drag that starts on an object [moves the object](objects.md#in-the-picture).

The camera does not go below 1 m above the sea. For an exact value, use the fields in the panel:

- **Height** is above sea level, in feet.
- **Heading** is a compass direction. 0° is true north and 90° is east.
- **Tilt** is 0° at the horizon. A negative value looks down.
- **Lens** is for a sensor with a long side of 36 mm. Use a button, or type a value from 4 to 1200 mm.

## Select the Frame

The buttons of **Frame** set the format of the images. The format belongs to the project, so it changes all shots. The cameras and the objects do not move.

| Frame      | Exported image | Sensor          | Compared with 16:9                                |
| ---------- | -------------- | --------------- | ------------------------------------------------- |
| **16:9**   | 1920 × 1080    | 36 × 20.25 mm   | A new project has this format                     |
| **9:16**   | 1080 × 1920    | 20.25 × 36 mm   | The camera is turned. You see less at the sides   |
| **2.39:1** | 1920 × 804     | 36 × 15.08 mm   | The same width. You see less at the top and below |
| **1:1**    | 1920 × 1920    | 36 × 36 mm      | The same width. You see more at the top and below |
| **4:5**    | 1536 × 1920    | 28.8 × 36 mm    | You see less at the sides, but more at the top and below |

<img src="../assets/frame-9x16.jpg" alt="The avenue in the format 9:16: high buildings, with a bus, a fire engine and a taxi" width="300" />

The long side is always 36 mm, so a lens has the same angle of view along the long side in each format. After a change of the format, look at each shot again: an object can now be outside the frame.

## Find a Place

1. Type a name or an address in the field at the top of the panel, for example `Brooklyn Bridge`.
2. Press **Enter**. The editor sends nothing before that.
3. Select a result. The camera goes to the place and looks at it.

The camera keeps its height above the city, in a range from 60 to 500 m, and its compass direction. The lens stays the same. The shot does not change until you press **Save view**.

You can also type a latitude and a longitude, such as `40.7061, -73.9969` `40.7061° N, 73.9969° W` or `40°42'22"N 73°59'49"W`. geoprevis then uses no search service.

If the city has no height at the place, or does not load there in 10 seconds, the camera stays and a message tells you why.

### What the Search Sends

The local server sends your search to [Photon](https://photon.komoot.io), a service of the company komoot with data from OpenStreetMap. It sends only:

- the text that you typed
- the position of the camera with one decimal, approximately 11 km, so that near places come first
- the program name `geoprevis` and the language `en`

As with each website, the service also sees your IP address. It does not get the project, the shots or the exact position. The server keeps the results in memory until it stops.

Photon is free for occasional searches. For many searches, or to send no text to komoot, [use your own server or switch the search off](../customize/configuration.md#place-search).

## Play the Shot

The timeline appears when the camera or an object has an end. Press **Play**, or drag the slider. The camera and the objects move at the same time.

The panel on the picture shows the speed of the camera. It adds ⚠ above 80 mph, because a faster camera is usually an error.

## Save and Undo

The editor saves each change after less than a second. The word next to the project name shows the state. If [an agent](agents.md) or a different program changes the project, the editor shows that change after approximately 1 second.

**Undo** is ⌘Z or Ctrl+Z, and **Redo** is ⇧⌘Z or Ctrl+Shift+Z. They take back up to 100 changes of the project since the page opened. They do not take back a move of the camera that you did not save.

The project folder also keeps up to 10 older copies in `.history`. See [Project format](../reference/project-format.md#history).
