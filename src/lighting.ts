import type { Lab, Rgb } from "./calibration";

/**
 * How bright a sticker looks: its brightest channel, 0 to 255. Fair to every color: a blue sticker in
 * good light looks dark to the eye, but its blue channel is high, while every channel of any sticker
 * drops in a dim room.
 */
export const brightness = (rgb: Rgb) => Math.max(rgb[0], rgb[1], rgb[2]);

/**
 * Below this median brightness the stickers are too dark to tell apart. Measured on a laptop webcam
 * (issue #37), blue being the darkest color: 155 to 178 in a lit room, about 136 in a warm-lit room
 * where Calibration still read it, 122 to 144 with the room light off. The camera brightens a dim
 * room by itself, so readable and dim rooms sit close; refusing a readable face would stop
 * Calibration with no way past, so the line sits below every room Kynesis could still read.
 */
export const DARK_BRIGHTNESS = 120;
/**
 * A white face with more Lab chroma than this is tinted by the light, not near-white. Measured
 * (issue #37): white under neutral light read 0.7, under a warm room light 20.6 to 30.
 */
export const TINT_CHROMA = 12;

/**
 * Whether the light on these stickers is too dim to read them: the median brightness, so one sticker
 * in shadow or glare does not decide.
 */
export function isTooDark(stickers: readonly Rgb[]): boolean {
  if (!stickers.length) return false;
  const values = stickers.map(brightness).sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] < DARK_BRIGHTNESS;
}

/** Whether a white face's color is clearly tinted by the light (warm, peach, blue) rather than near-white. */
export function isTinted({ a, b }: Lab): boolean {
  return Math.hypot(a, b) > TINT_CHROMA;
}

/** What to tell the cuber when the cube is too dark to read, in Calibration and while tracking. */
export const TOO_DARK = "Too dark: face a light or a window.";

/**
 * How long the light must stay dark, or good, before the notice changes: about the time the cube
 * is held still for Calibration. A cube moving through a shadow, or sticker places lagging behind a
 * moving cube, darkens a frame or two but never this long.
 */
export const LIGHT_HOLD_MS = 500;

export interface DarkWatch {
  /** Takes one frame's judgment (null when there were no stickers to judge) and returns whether to show the too-dark notice. */
  push(dark: boolean | null, time: number): boolean;
  /** Back to showing nothing, as before any frame. */
  reset(): void;
}

/** Steadies the per-frame too-dark judgment, so its notice neither flashes on nor flickers off. */
export function createDarkWatch(): DarkWatch {
  let shown = false;
  let since: number | null = null;
  return {
    push(dark, time) {
      if (dark === null || dark === shown) {
        since = null;
        return shown;
      }
      since ??= time;
      if (time - since >= LIGHT_HOLD_MS) {
        shown = dark;
        since = null;
      }
      return shown;
    },
    reset() {
      shown = false;
      since = null;
    },
  };
}
