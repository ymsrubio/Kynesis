import type { Rgb } from "./calibration";
import type { SightedFace, Sighting, StickerColor } from "./sighting";

/** RGBA pixels of one video frame, row by row. */
export interface Frame {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
}

/** A round place to read one Sticker's color, in frame pixels. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** A spot's radius, as a share of the sticker's side: well inside the sticker, clear of its edges. */
const SPOT_SIZE = 0.25;

/** Per-channel median of RGBA pixel data; a glare or shadow speck on a few pixels does not move it. */
export function medianRgb(data: ArrayLike<number>): Rgb {
  const channel = (offset: number) => {
    const values: number[] = [];
    for (let i = offset; i < data.length; i += 4) values.push(data[i]);
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  };
  return [channel(0), channel(1), channel(2)];
}

/** The median color of the square patch of side 2 * radius around (x, y), or null when none of it is in the frame. */
export function sampleAt(frame: Frame, x: number, y: number, radius: number): Rgb | null {
  const x0 = Math.max(0, Math.round(x - radius)), x1 = Math.min(frame.width, Math.round(x + radius));
  const y0 = Math.max(0, Math.round(y - radius)), y1 = Math.min(frame.height, Math.round(y + radius));
  if (x0 >= x1 || y0 >= y1) return null;
  const patch: number[] = [];
  for (let j = y0; j < y1; j++) {
    for (let i = x0; i < x1; i++) {
      const o = (j * frame.width + i) * 4;
      patch.push(frame.data[o], frame.data[o + 1], frame.data[o + 2], frame.data[o + 3]);
    }
  }
  return medianRgb(patch);
}

/**
 * Where to read the center sticker of the face toward the camera (B), which is the face Calibration
 * learns, with the color the model named there. Null when no face is toward the camera or its center is hidden, so a finger is never learned.
 */
export function centerSpot(sighting: Sighting): (Spot & { readonly name: StickerColor }) | null {
  const face = sighting.faces.find((f) => f.face === "B");
  const center = face?.stickers[4];
  if (!face || !center?.seen) return null;
  return { x: center.x, y: center.y, radius: spotRadius(face), name: center.color };
}

/** How far around a sticker's middle to read its color on this face: well inside the sticker, clear of its edges. */
export function spotRadius(face: SightedFace): number {
  const [a, b, c, d] = face.outline;
  const area = Math.abs((a.x - c.x) * (b.y - d.y) - (b.x - d.x) * (a.y - c.y)) / 2;
  return (SPOT_SIZE * Math.sqrt(area)) / 3;
}
