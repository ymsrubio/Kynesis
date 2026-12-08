import type { Calibration } from "./calibration";
import type { StickerColor } from "./sighting";

/**
 * A finished Calibration, with the name the Cube finder's model gave each color class while it was
 * learned (null if the model named none). Live reading uses the names to cross-check its colors.
 */
export interface LearnedColors {
  readonly colors: Calibration;
  readonly names: readonly (StickerColor | null)[];
}

let current: LearnedColors | null = null;

/** The Calibration in force, held in memory only: gone on reload, replaced on recalibration. */
export const calibrationStore = {
  get: (): LearnedColors | null => current,
  set: (c: LearnedColors): void => {
    current = c;
  },
  clear: (): void => {
    current = null;
  },
};
