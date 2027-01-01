/** The long side of each image has this number of pixels. */
const LONG_SIDE_PX = 1920;
/** The long side of the frame always has this size on the sensor, so a lens has one angle of view for all formats. */
export const LONG_SIDE_MM = 36;

export interface Frame {
  /** Even numbers, because the export draws at half this size with 2 pixels for each point. */
  widthPx: number;
  heightPx: number;
  /** The width divided by the height of the image, so that the data agrees with the picture. */
  aspect: number;
  sensorWidthMm: number;
}

const frame = (widthPx: number, heightPx: number): Frame => ({
  widthPx,
  heightPx,
  aspect: widthPx / heightPx,
  sensorWidthMm: (widthPx * LONG_SIDE_MM) / LONG_SIDE_PX,
});

export const FRAMES = {
  "16:9": frame(1920, 1080),
  "9:16": frame(1080, 1920),
  "2.39:1": frame(1920, 804),
  "1:1": frame(1920, 1920),
  "4:5": frame(1536, 1920),
} as const satisfies Record<string, Frame>;

export type FrameFormat = keyof typeof FRAMES;
export const FRAME_FORMATS = Object.keys(FRAMES) as FrameFormat[];
export const DEFAULT_FRAME: FrameFormat = "16:9";

type WithFrame = { frame?: FrameFormat | undefined };

export const frameOf = (project: WithFrame): FrameFormat => project.frame ?? DEFAULT_FRAME;

/** Changes the format of a project. The default format is not in the file. */
export function setFrame(project: WithFrame, format: FrameFormat): void {
  if (format === DEFAULT_FRAME) delete project.frame;
  else project.frame = format;
}

export function parseFrame(text: string): FrameFormat {
  const format = FRAME_FORMATS.find((name) => name === text);
  if (!format) throw new Error(`"${text}" is not a frame format. Formats: ${FRAME_FORMATS.join(", ")}`);
  return format;
}
