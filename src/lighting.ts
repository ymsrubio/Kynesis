import type { Lab, Rgb } from "./calibration";

/**
 * How bright a sticker looks: its brightest channel, 0 to 255. Fair to every color: a blue sticker in
 * good light looks dark to the eye, but its blue channel is high, while every channel of any sticker
 * drops in a dim room.
 */
export const brightness = (rgb: Rgb) => Math.max(rgb[0], rgb[1], rgb[2]);

/**
 * Below this median brightness the stickers are too dark to tell apart. Measured on a laptop webcam
 * (issue #37): blue, the darkest color, read 155 to 178 in a lit room and 122 to 144 with the room
 * light off, where its blue washed out toward gray and Calibration read the face as mixed. Between the two.
 */
export const DARK_BRIGHTNESS = 140;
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
