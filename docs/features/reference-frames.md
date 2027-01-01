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

| | First frame | Last frame, 4 seconds later |
| :---: | :---: | :---: |
| **geoprevis** | ![Guide A: the helicopter is right of the center, at 107 m](../assets/frame-a.jpg) | ![Guide B: the helicopter is farther to the right and the camera is higher](../assets/frame-b.jpg) |
| **Nano Banana 3** | ![The same view as a realistic picture with brick and glass buildings](../assets/result-a.jpg) | ![The same buildings and light from the second camera](../assets/result-b.jpg) |

Two models made a clip from the same two realistic frames:

| Veo 3.1 | Gemini Omni 1.2 Flash, with [corrected timing](#step-4-correct-the-timing) |
| :---: | :---: |
| ![Clip from Veo: the helicopter flies to the right while the camera moves forward](../assets/result-veo.webp) | ![Clip from Omni: the same movement](../assets/result-omni.webp) |
| [Video file](../assets/result-veo.mp4), no sound | [Video file](../assets/result-omni.mp4), with sound |

These are the results of one attempt for each image and each clip, with the prompts on this page. Different attempts give different results.

The export also gives the numbers. This is a part of [the data file](../assets/example-shot.json):

| Value | First frame | Last frame |
| --- | --- | --- |
| Center of the helicopter | 65 % from the left, 50 % from the top | 85 % from the left, 46 % from the top |
| Width in the image | 13.8 % | 13.4 % |
| Distance from the camera | 107 m | 121 m |
| Height of the camera | 99 m above sea level | 104 m above sea level |

### Step 1: Make the First Frame With Nano Banana

Save this prompt as `prompts/1A_start.txt`:

```text
Image 1 is a 3D layout of the shot. Keep its camera, lens, perspective and composition exactly.

Turn the layout into a realistic film frame: late afternoon sun from the left, light haze,
glass and brick buildings with real roofs, and a real park and river.

Keep each building at its position, with its size and its outline.
The yellow helicopter is an AW139, 16.65 m long, 107 m from the camera. Its center is 65 % from
the left and 50 % from the top, and it fills 14 % of the width. It flies to the right, away from us.

Replace the simple shapes with real materials. Do not add a second aircraft, text or a border.
```

Save this program as `image.ts`. Its arguments are the output, the prompt and the images in their order:

```ts
import { readFile, writeFile } from "node:fs/promises";
import { GoogleGenAI } from "@google/genai";

const [out, prompt, ...images] = process.argv.slice(2) as [string, string, ...string[]];
const ai = new GoogleGenAI({ vertexai: true, project: "your-project-id", location: "global" });
const parts = await Promise.all(
  images.map(async (path) => ({
    inlineData: { mimeType: "image/jpeg", data: await readFile(path, "base64") },
  })),
);
const result = await ai.models.generateContent({
  model: "gemini-nano-banana-3",
  contents: [{ role: "user", parts: [...parts, { text: await readFile(prompt, "utf8") }] }],
  config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9", imageSize: "2K" } },
});
const image = result.candidates?.[0]?.content?.parts?.find((part) => part.inlineData && !part.thought);
if (!image?.inlineData?.data) throw new Error(JSON.stringify(result));
await writeFile(out, Buffer.from(image.inlineData.data, "base64"));
```

```sh
npm install @google/genai
gcloud auth application-default login
mkdir -p frames
node image.ts frames/1A_start.jpg prompts/1A_start.txt exports/1A_start_guide.jpg
```

To get a specific helicopter, actor or car, add its photo as image 2 and write what it is: "Image 2 shows the helicopter. Use its shape, paint and details."

### Step 2: Make the Last Frame

The finished first frame is now image 2, so the light and the materials stay the same. Save this prompt as `prompts/1A_end.txt`:

```text
Image 1 is a 3D layout of the last frame of a shot. Keep its camera, lens, perspective and
composition exactly. Image 2 is the finished first frame of the same shot, 4 seconds earlier.

Turn image 1 into a realistic film frame that belongs to the same shot. Each building in image 1
is the same building as in image 2, seen from a camera that is farther forward and 5 m higher.
Use the same light, haze, colors, materials, roofs and helicopter as image 2.

Keep each building at its position in image 1, with its size and its outline.
The yellow AW139 helicopter is 121 m from the camera. Its center is 85 % from the left and 46 %
from the top, and it fills 13 % of the width. It flies to the right, away from us.

Do not copy the camera position of image 2. Do not add a second aircraft, text or a border.
```

```sh
node image.ts frames/1A_end.jpg prompts/1A_end.txt exports/1A_end_guide.jpg frames/1A_start.jpg
```

### Step 3: Make the Clip With Veo

Veo gets the two finished frames, not the guides. The prompt describes only what moves. Save it as `prompts/1A_video.txt`:

```text
One continuous shot, 4 seconds. The yellow helicopter flies at a constant 40 mph to the right and
away from the camera, and its rotor turns. The camera moves forward slowly, at 28 mph, and rises
5 m. It does not turn. The buildings do not move or change.
```

Save this program as `video.ts` and run `node video.ts`:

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
  source: {
    prompt: await readFile("prompts/1A_video.txt", "utf8"),
    image: await image("frames/1A_start.jpg"),
  },
  config: {
    lastFrame: await image("frames/1A_end.jpg"),
    durationSeconds: 4,
    aspectRatio: "16:9",
    generateAudio: false,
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

### Or Make the Clip With Gemini Omni 1.2 Flash

Omni uses the same frames and adds sound. By default, it tries to make more than one shot. Tell it exactly what must not change. Save this prompt as `prompts/1A_omni.txt`:

```text
Image 1 is the exact first frame. Image 2 is the exact last frame.
A single continuous shot in real time, 4 seconds. No scene cuts.

HELICOPTER: it flies in a straight line at a constant speed. It is already at full speed in the
first frame and is still at full speed in the last frame. No acceleration, no slow start, no hover.
Its center, measured from the left edge of the frame:
0 s: 65 %. 1 s: 70 %. 2 s: 75 %. 3 s: 80 %. 4 s: 85 %.
Only its rotors turn. Its shape, color and size on the screen stay the same.

CAMERA: it moves forward in a straight line at a constant speed and rises slowly.
It is already in motion in the first frame. No pan, no tilt, no zoom, no shake.

CITY: the buildings, roofs, shadows, light and haze stay the same. Nothing appears or disappears.

SOUND: only a steady helicopter rotor and light wind. No music. No dialogue.
No other aircraft. No text. No embellishments.
```

Save this program as `omni.ts`:

```ts
import { readFile, writeFile } from "node:fs/promises";
import { GoogleGenAI } from "@google/genai";

const project = process.env.GOOGLE_CLOUD_PROJECT;
const ai = new GoogleGenAI({ vertexai: true, project, location: "global" });
const image = async (path: string) => ({
  type: "image" as const,
  mime_type: "image/jpeg" as const,
  data: await readFile(path, "base64"),
});

const result = await ai.interactions.create({
  model: "gemini-omni-1.2-flash",
  store: false,
  input: [
    { type: "text", text: await readFile("prompts/1A_omni.txt", "utf8") },
    await image("frames/1A_start.jpg"), // The first image is the first frame.
    await image("frames/1A_end.jpg"),
  ],
  response_format: {
    type: "video",
    delivery: "inline",
    aspect_ratio: "16:9",
    resolution: "720p",
    duration: "4s",
  },
  generation_config: { video_config: { task: "image_to_video" } },
});
const video = result.output_video?.data;
if (!video) throw new Error(JSON.stringify(result));
await writeFile("frames/1A_omni.mp4", Buffer.from(video, "base64"));
```

```sh
GOOGLE_CLOUD_PROJECT=your-project-id node omni.ts
```

### Step 4: Correct the Timing

The model can follow the path and still have the wrong speed. In this example, Omni started slowly and then accelerated. A short prompt and the strict prompt above gave almost the same timing, so the positions in the prompt did not help.

The camera and the helicopter had the same slow start. Thus only the timing is wrong, and geoprevis can correct it on your computer. [ffmpeg](https://ffmpeg.org) is necessary.

1. Open the clip and go to equal intervals, for example each half second from the first to the last frame.
2. At each one, write the horizontal center of the object, in percent from the left.
3. Run this command in the folder of geoprevis, with your own paths:

```sh
npm run retime -- exports/1A_shot.json frames/1A_omni.mp4 frames/1A_final.mp4 65.2,66.4,67.8,69.5,71.7,74.4,77.3,80.6,85.0
```

The tool calculates the correct path from the data file. It then moves each frame to its correct time, and makes new frames where they are necessary. The sound does not change.

- If the object moves mostly up or down, measure from the top and add `--vertical`.
- If the shot has more than one object, add `--object <id>`. The data file has the IDs.
- The clip must have the length of the shot. The object must not go back in the frame, so the tool is not for a jump or for a path that turns back. It follows the curve and the slow start or stop of the shot.

### Step 5: Compare

Put the result on the guide in an image editor. Look at the horizon, the corners of the buildings and the size of the helicopter. If one of them is different, change the prompt and make that frame again.

In this example, the outlines of the buildings agree with the guide. This is the measured center of the yellow helicopter body, in percent of the frame:

| Frame | Guide | Nano Banana 3 |
| --- | --- | --- |
| First | 65.3 from the left, 49.4 from the top | 65.2 from the left, 49.4 from the top |
| Last | 85.1 from the left, 45.7 from the top | 85.2 from the left, 45.9 from the top |

This is the horizontal position of the helicopter during the clips, in percent from the left:

| Time | geoprevis | Veo 3.1 | Omni 1.2 | Omni 1.2, corrected |
| --- | --- | --- | --- | --- |
| 0 s | 65.1 | 65.2 | 65.2 | 65.2 |
| 1 s | 70.2 | 71.5 | 67.8 | 70.1 |
| 2 s | 75.2 | 77.5 | 71.7 | 75.0 |
| 3 s | 80.2 | 82.4 | 77.3 | 79.9 |
| 4 s | 84.9 | 86.4 | 85.0 | 85.0 |

Veo has a more constant speed than Omni, but it goes a little too far. The correction of the timing cannot repair that, because it does not move the object in the picture.

Some details are different. The far shore has more buildings than the guide, and the roofs have new equipment.

## Settings That Agree

- **Length.** The buttons **4**, **6** and **8** are the lengths that Veo 3.1 accepts.
- **Format.** A guide has [the frame of the project](shots-and-cameras.md#select-the-frame). The examples use 16:9, and Nano Banana and Veo both have this format. Veo 3.1 has [only 16:9 and 9:16](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/veo/3-1-generate). For a different frame, read the page of the model first, and change `aspectRatio` or `aspect_ratio` in the program.
- **Movement.** A clip with a first and a last frame goes well with one simple movement. Divide a complex action into two shots.
- **Warnings.** Correct each ⚠ in the editor first. If the movement is not possible, the model must invent something between the frames.

## Which Image to Send

| File | Use it for |
| --- | --- |
| `_start_guide.jpg`, `_end_guide.jpg` | The composition with the objects. This is the usual choice |
| `_pov.jpg`, `_end_pov.jpg` | A frame with the city alone, or an object that you add later |
| `_shot.json` | The numbers for the prompt |

> **Warning:** do not send an image of the Google city to a model. The [rules of Google](https://developers.google.com/maps/documentation/tile/usage-and-billing) do not permit machine learning with its tiles. By default, an export with Google tiles has a gray background and only your objects. Make [the open city](open-city.md) and export the shot again with `--open-city`. The buildings are then in the guide at the same positions, and you can send it.

## Models

Model names change frequently. Read the page of Google before you start.

| Model | ID in the examples | Access |
| --- | --- | --- |
| [Nano Banana 3](https://ai.google.dev/gemini-api/docs/image-generation) | `gemini-nano-banana-3` | Google Cloud, or the Gemini API |
| [Veo 3.1](https://cloud.google.com/vertex-ai/generative-ai/docs/models/veo/3-1-generate) | `veo-3.1-generate-001` | Google Cloud. The Gemini API does not offer it |
| [Gemini Omni 1.2 Flash](https://ai.google.dev/gemini-api/docs/video) | `gemini-omni-1.2-flash` | Google Cloud, or the Gemini API. With a first and a last frame, the length is from 3 to 10 seconds |

The examples use the package `@google/genai`. geoprevis does not call these models itself, and it does not need a key for them. Google bills each image and each clip to your account.

[Export](export.md) explains the files, and [Export data](../reference/export-data.md) explains each number.
