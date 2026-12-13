import { classify, type Calibration, type ColorClass, type Rgb } from "./calibration";
import { stickerIndex, STICKER_COUNT, type Face } from "./cube";
import type { Observation } from "./findMove";
import type { Sighting, StickerColor } from "./sighting";
import { CLASS_COLORS } from "./standardColors";
import { sampleAt, spotRadius, type Frame } from "./stickerColor";

/** One Sticker as read in one frame: its calibrated color class, or hidden. */
export type ReadSticker = {
  readonly row: number;
  readonly col: number;
  readonly x: number;
  readonly y: number;
} & (
  | {
      readonly seen: true;
      /** The color read from the frame. */
      readonly rgb: Rgb;
      readonly color: ColorClass;
      /** The color the model named here on its last run. */
      readonly modelColor: StickerColor;
      /** False when the model's name is not the standard color `color` stands for: one of the two misread it, or the sticker changed since the model last ran. */
      readonly agrees: boolean;
    }
  | { readonly seen: false }
);

/** Every face of a Sighting, its stickers' colors read from one frame. */
export interface StickerReading {
  readonly faces: readonly { readonly face: Face; readonly stickers: readonly ReadSticker[] }[];
}

/**
 * Reads each seen sticker of `sighting` from `frame` and matches it to the calibrated colors. The
 * frame can be newer than the Sighting: the model is slower than the video, so between its runs the
 * colors are read at the last known sticker places (ADR 0004). A sticker the Sighting has hidden, or
 * whose place is outside the frame, stays hidden.
 */
export function readStickers(sighting: Sighting, frame: Frame, calibration: Calibration): StickerReading {
  return {
    faces: sighting.faces.map((f) => {
      const radius = spotRadius(f);
      return {
        face: f.face,
        stickers: f.stickers.map((s): ReadSticker => {
          const place = { row: s.row, col: s.col, x: s.x, y: s.y };
          const rgb = s.seen ? sampleAt(frame, s.x, s.y, radius) : null;
          if (!s.seen || !rgb) return { ...place, seen: false };
          const color = classify(calibration, rgb);
          return { ...place, seen: true, rgb, color, modelColor: s.color, agrees: CLASS_COLORS[color] === s.color };
        }),
      };
    }),
  };
}

/**
 * The reading as the move engine takes it: 54 stickers in cube.ts order, null wherever not seen.
 * Centers are always null: a Face turn never moves them, so the engine needs none, and a logo on a
 * center (most cubes have one) would read as the wrong color and make no turn fit.
 */
export function toObservation(reading: StickerReading): Observation {
  const out: (ColorClass | null)[] = Array(STICKER_COUNT).fill(null);
  for (const f of reading.faces) {
    for (const s of f.stickers) if (s.seen && !(s.row === 1 && s.col === 1)) out[stickerIndex(f.face, s.row, s.col)] = s.color;
  }
  return out;
}
