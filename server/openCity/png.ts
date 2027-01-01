import { inflateSync } from "node:zlib";

const START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface Picture {
  size: number;
  /** The number of bytes for each pixel. */
  channels: number;
  pixels: Buffer;
}

/** Reads a square PNG picture with 8 bits for each color and without interlace. Other pictures give an error. */
export function readPng(file: Buffer, size: number): Picture {
  if (!file.subarray(0, 8).equals(START)) throw new Error("This is not a PNG picture");
  const data: Buffer[] = [];
  let channels = 0;
  for (let at = 8; at + 12 <= file.length; ) {
    const length = file.readUInt32BE(at);
    const name = file.toString("latin1", at + 4, at + 8);
    const part = file.subarray(at + 8, at + 8 + length);
    if (part.length !== length) throw new Error("The PNG picture is not complete");
    if (name === "IHDR" && length === 13) {
      const [bits, color, , , interlace] = part.subarray(8);
      if (part.readUInt32BE(0) !== size || part.readUInt32BE(4) !== size)
        throw new Error(`The PNG picture is not ${size} × ${size}`);
      if (bits !== 8 || (color !== 2 && color !== 6) || interlace !== 0)
        throw new Error("This type of PNG picture is not permitted");
      channels = color === 2 ? 3 : 4;
    } else if (name === "IDAT") data.push(part);
    at += 12 + length;
  }
  if (!channels) throw new Error("The PNG picture has no header");
  const stride = size * channels;
  const total = (stride + 1) * size;
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: total });
  if (raw.length !== total) throw new Error("The PNG picture is not complete");
  const pixels = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    const filter = raw[y * (stride + 1)] as number;
    if (filter > 4) throw new Error("The PNG picture has an unknown filter");
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i;
      const left = i >= channels ? (pixels[at - channels] as number) : 0;
      const above = y ? (pixels[at - stride] as number) : 0;
      const corner = y && i >= channels ? (pixels[at - stride - channels] as number) : 0;
      const guess = [0, left, above, (left + above) >> 1, filter === 4 ? paeth(left, above, corner) : 0];
      pixels[at] = (raw[y * (stride + 1) + 1 + i] as number) + (guess[filter] as number);
    }
  }
  return { size, channels, pixels };
}

function paeth(left: number, above: number, corner: number): number {
  const sum = left + above - corner;
  const [a, b, c] = [Math.abs(sum - left), Math.abs(sum - above), Math.abs(sum - corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? above : corner;
}
