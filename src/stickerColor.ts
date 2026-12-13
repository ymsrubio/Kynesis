import { deltaE, rgbToLab, type Rgb } from "./calibration";
import { isTooDark } from "./lighting";
import type { SightedFace, Sighting, StickerColor } from "./sighting";

/** RGBA pixels of one video frame, row by row. */
export interface Frame {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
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

/** What Calibration sees of the face toward the camera (B). */
export type FaceColor =
  /** No face toward the camera, or too few of its outer stickers seen. */
  | { readonly kind: "none" }
  /** The outer stickers are too dimly lit to read their color (lighting.ts). */
  | { readonly kind: "dark" }
  /** The outer stickers do not share one color: the face is not solved. */
  | { readonly kind: "mixed" }
  /** The face's one color, and the name the model gave it most often. */
  | { readonly kind: "solved"; readonly rgb: Rgb; readonly name: StickerColor | null };

/** Fewest outer stickers that must be seen and share one color, so a finger or a stray sticker is never learned. */
export const MIN_OUTER_SEEN = 4;
/** Largest Lab distance from the face's median color at which an outer sticker still counts as the same color; above shading across a face, below the gap between two cube colors. */
export const UNIFORM_DELTA_E = 15;

/**
 * The color of the face toward the camera, read from its eight outer stickers. Not the center: on most
 * speedcubes one center carries a logo, often the white one. So the face must be solved, as all nine
 * stickers of a solved face share its color. A sticker or two misread by glare are left out.
 */
export function readFaceColor(sighting: Sighting, frame: Frame): FaceColor {
  const face = sighting.faces.find((f) => f.face === "B");
  if (!face) return { kind: "none" };
  const radius = spotRadius(face);
  const read: { lab: ReturnType<typeof rgbToLab>; rgb: Rgb; name: StickerColor }[] = [];
  face.stickers.forEach((s, i) => {
    if (i === 4 || !s.seen) return;
    const rgb = sampleAt(frame, s.x, s.y, radius);
    if (rgb) read.push({ rgb, lab: rgbToLab(rgb), name: s.color });
  });
  if (read.length < MIN_OUTER_SEEN) return { kind: "none" };
  if (isTooDark(read.map((r) => r.rgb))) return { kind: "dark" };
  const middle = rgbToLab(medianRgb(read.flatMap((r) => [...r.rgb, 255])));
  const same = read.filter((r) => deltaE(r.lab, middle) <= UNIFORM_DELTA_E);
  if (same.length < MIN_OUTER_SEEN) return { kind: "mixed" };
  return { kind: "solved", rgb: medianRgb(same.flatMap((r) => [...r.rgb, 255])), name: mostCommon(same.map((r) => r.name)) };
}

/** The most common name, or null when there is none. */
export function mostCommon(names: readonly (StickerColor | null)[]): StickerColor | null {
  const counts = new Map<StickerColor, number>();
  for (const n of names) if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
  let best: StickerColor | null = null;
  for (const [n, k] of counts) if (!best || k > counts.get(best)!) best = n;
  return best;
}

/** How far around a sticker's middle to read its color on this face: well inside the sticker, clear of its edges. */
export function spotRadius(face: SightedFace): number {
  const [a, b, c, d] = face.outline;
  const area = Math.abs((a.x - c.x) * (b.y - d.y) - (b.x - d.x) * (a.y - c.y)) / 2;
  return (SPOT_SIZE * Math.sqrt(area)) / 3;
}
