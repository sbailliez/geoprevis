---
title: "Reference Frames for Nano Banana and Veo"
---

# Reference Frames for Nano Banana and Veo

An image model makes a beautiful picture, but it guesses the camera, the scale and the distance. geoprevis gives it a picture to follow. You make the composition in geoprevis, Nano Banana makes it realistic, and Veo moves it from the first frame to the last frame.

```text
 geoprevis                  Nano Banana                    Veo
 1A_start_guide.jpg  ---->  realistic first frame  --+
                                                     +-->  clip of 4 s
 1A_end_guide.jpg    ---->  realistic last frame   --+
 1A_shot.json        ---->  the numbers in the prompts
```

## What You Get From It

| With a text prompt only | With a geoprevis guide |
| --- | --- |
| "A helicopter above the city" can have any size | The helicopter has its true size of 16.65 m, at 107 m from the camera |
| "Wide lens" means something different each time | The picture has the exact view of a 24 mm lens, 73.7° |
| The buildings change from one image to the next | Both frames show the same place from cameras that you know |
| You try again and again to get the composition | You set the composition one time, then you change only the style |
| The first and the last frame do not agree | Both come from the same shot, so the movement between them is possible |
| The speed of the clip is an accident | The helicopter moves 72 m in 4 s, which is 40 mph, a natural speed |
| You cannot tell if the result is correct | You compare it with the guide and with the position in the data |

The model can still change something. The guide makes the intention clear, and it gives you a way to find the error.

## Example: a Helicopter Above the City

This is shot `1A` of the demo project. The city is fictional. The lens is 24 mm and the clip is 4 seconds.

| First frame: `1A_start_guide.jpg` | Last frame: `1A_end_guide.jpg` |
| :---: | :---: |
| ![Camera A: the helicopter is right of the center, at 107 m](../assets/frame-a.jpg) | ![Camera B: the helicopter is farther to the right and the camera is higher](../assets/frame-b.jpg) |

The export also gives the numbers. This is a part of [the data file](../assets/example-shot.json):

| Value | First frame | Last frame |
| --- | --- | --- |
| Center of the helicopter | 65 % from the left, 50 % from the top | 85 % from the left, 46 % from the top |
| Width in the image | 13.8 % | 13.4 % |
| Distance from the camera | 107 m | 121 m |
| Height of the camera | 99 m above sea level | 104 m above sea level |

### Step 1: Make the First Frame With Nano Banana

Send the guide as the first image. Then add the pictures that show how things look, for example a photo of the helicopter. Save this prompt as `prompts/1A_start.txt`:

```text
Image 1 is a 3D layout of the shot. Keep its camera, lens, perspective and composition exactly.
Image 2 shows the helicopter. Use its shape, paint and details.

Turn the layout into a realistic film frame: late afternoon sun from the left, light haze,
glass and brick buildings, people and cars too small to see clearly.

Keep each building at its position, with its size and its outline.
The helicopter is an AW139, 16.65 m long, 107 m from the camera. Its center is 65 % from the
left and 50 % from the top, and it fills 14 % of the width. It flies to the right, away from us.

Replace the simple shapes with real materials. Do not add a second aircraft, text or a border.
```

```ts
import { readFile, writeFile } from "node:fs/promises";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({}); // It reads GEMINI_API_KEY.
const image = async (path: string) => ({
  type: "image" as const,
  mime_type: "image/jpeg" as const,
  data: await readFile(path, "base64"),
});

const result = await ai.interactions.create({
  model: "gemini-nano-banana-3",
  input: [
    await image("exports/1A_start_guide.jpg"),
    await image("refs/helicopter.jpg"),
    { type: "text", text: await readFile("prompts/1A_start.txt", "utf8") },
  ],
  response_format: { type: "image", mime_type: "image/jpeg", aspect_ratio: "16:9", image_size: "2K" },
});
await writeFile("frames/1A_start.jpg", Buffer.from(result.output_image?.data ?? "", "base64"));
```

### Step 2: Make the Last Frame

Do the same with `1A_end_guide.jpg` and the numbers of the last frame. Add the finished first frame as one more image, and add this line to the prompt:

```text
Image 3 is the first frame of the same shot. Keep its light, colors, materials and helicopter.
```

### Step 3: Make the Clip With Veo

Veo gets the two finished frames, not the guides. The prompt describes only what moves. Save it as `prompts/1A_video.txt`:

```text
One continuous shot, 4 seconds. The helicopter flies at a constant 40 mph to the right and away
from the camera. The camera moves forward slowly, at 28 mph, and rises 5 m. It does not turn.
The buildings do not move or change.
```

```ts
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ vertexai: true, project: "your-project-id", location: "us-central1" });
const image = async (path: string) => ({
  imageBytes: await readFile(path, "base64"),
  mimeType: "image/jpeg",
});

let operation = await ai.models.generateVideos({
  model: "veo-3.1-generate-001",
  prompt: await readFile("prompts/1A_video.txt", "utf8"),
  image: await image("frames/1A_start.jpg"),
  config: {
    lastFrame: await image("frames/1A_end.jpg"),
    durationSeconds: 4,
    aspectRatio: "16:9",
  },
});
while (!operation.done) {
  await sleep(10_000);
  operation = await ai.operations.getVideosOperation({ operation });
}
const video = operation.response?.generatedVideos?.[0]?.video?.videoBytes;
if (!video) throw new Error(JSON.stringify(operation.error ?? operation.response));
await writeFile("frames/1A.mp4", Buffer.from(video, "base64"));
```

### Step 4: Compare

Put the result on the guide in an image editor. Look at the horizon, the corners of the buildings and the size of the helicopter. If one of them is different, change the prompt and make that frame again.

## Settings That Agree

- **Length.** The buttons **4**, **6** and **8** are the lengths that Veo 3.1 accepts.
- **Format.** Each guide is 16:9. Nano Banana and Veo both have this format.
- **Movement.** A clip with a first and a last frame goes well with one simple movement. Divide a complex action into two shots.
- **Warnings.** Correct each ⚠ in the editor first. If the movement is not possible, the model must invent something between the frames.

## Which Image to Send

| File | Use it for |
| --- | --- |
| `_start_guide.jpg`, `_end_guide.jpg` | The composition with the objects. This is the usual choice |
| `_pov.jpg`, `_end_pov.jpg` | A frame with the city alone, or an object that you add later |
| `_shot.json` | The numbers for the prompt |

> **Warning:** do not send an image of the Google city to a model. The [rules of Google](https://developers.google.com/maps/documentation/tile/usage-and-billing) do not permit machine learning with its tiles. By default, an export with Google tiles has a gray background and only your objects. Send that guide together with your own photo of the place, or use [a local tileset](city-tiles.md#a-local-tileset) that you have the right to use.

## Models

Model names change frequently. Read the page of Google before you start.

| Model | ID in the examples | Access |
| --- | --- | --- |
| [Nano Banana 3](https://ai.google.dev/gemini-api/docs/image-generation) | `gemini-nano-banana-3` | Gemini API |
| [Veo 3.1](https://cloud.google.com/vertex-ai/generative-ai/docs/models/veo/3-1-generate) | `veo-3.1-generate-001` | Google Cloud. The Gemini API does not offer it |
| [Gemini Omni Flash](https://ai.google.dev/gemini-api/docs/video) | `gemini-omni-1.2-flash` | Gemini API. It also accepts a first and a last frame, from 3 to 10 seconds |

The examples use the package `@google/genai`. geoprevis does not call these models itself, and it does not need a key for them. Google bills each image and each clip to your account.

[Export](export.md) explains the files, and [Export data](../reference/export-data.md) explains each number.
