import { describe, expect, it } from "vitest";
import { rgbToLab, type Rgb } from "../src/calibration";
import { createDarkWatch, isTinted, isTooDark, LIGHT_HOLD_MS } from "../src/lighting";

/** Sticker colors as a webcam sees them in good light. */
const WELL_LIT: Record<string, Rgb> = {
  white: [240, 240, 235],
  yellow: [250, 210, 20],
  green: [10, 150, 90],
  blue: [10, 80, 180],
  red: [190, 30, 50],
  orange: [250, 90, 10],
};
const dim = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k];
/** Median face colors read from a laptop webcam (issue #37). */
const MEASURED = {
  whiteNeutral: [250, 252, 252],
  blueLit: [33, 98, 164],
  whiteWarm: [211, 180, 150],
  blueWarm: [85, 103, 136],
  blueLightsOff: [84, 103, 129],
} satisfies Record<string, Rgb>;

describe("isTooDark", () => {
  it("passes every color of a well-lit face, the darkest (blue) included", () => {
    for (const rgb of Object.values(WELL_LIT)) expect(isTooDark([rgb, rgb, rgb, rgb])).toBe(false);
  });

  it("flags a face whose stickers are all dim", () => {
    for (const rgb of Object.values(WELL_LIT)) expect(isTooDark([dim(rgb, 0.2), dim(rgb, 0.2), dim(rgb, 0.2), dim(rgb, 0.2)])).toBe(true);
  });

  it("goes by most stickers, so one in shadow or glare does not decide", () => {
    const blue = WELL_LIT.blue;
    expect(isTooDark([blue, blue, blue, [5, 5, 5]])).toBe(false);
    const dark = dim(blue, 0.2);
    expect(isTooDark([dark, dark, dark, [255, 255, 255]])).toBe(true);
  });

  it("passes a blue face measured in a lit room and in a warm-lit room, where it could still be read", () => {
    expect(isTooDark(Array(8).fill(MEASURED.blueLit))).toBe(false);
    expect(isTooDark(Array(8).fill(MEASURED.blueWarm))).toBe(false);
  });

  it("flags a face darker than the one measured with the room light off", () => {
    expect(isTooDark(Array(8).fill(dim(MEASURED.blueLightsOff, 0.85)))).toBe(true);
  });

  it("has nothing to judge without stickers", () => {
    expect(isTooDark([])).toBe(false);
  });
});

describe("isTinted", () => {
  it("passes white in good, neutral light, and white a bit dim", () => {
    expect(isTinted(rgbToLab(WELL_LIT.white))).toBe(false);
    expect(isTinted(rgbToLab(dim(WELL_LIT.white, 0.6)))).toBe(false);
  });

  it("flags white turned peach by warm light", () => {
    expect(isTinted(rgbToLab([235, 180, 140]))).toBe(true);
  });

  it("passes white measured under neutral light, and flags white measured under a warm room light", () => {
    expect(isTinted(rgbToLab(MEASURED.whiteNeutral))).toBe(false);
    expect(isTinted(rgbToLab(MEASURED.whiteWarm))).toBe(true);
  });
});

describe("createDarkWatch", () => {
  /** Feeds one judgment per 50 ms frame for `ms`, carrying on the clock; returns what was shown after each. */
  function feeder() {
    const watch = createDarkWatch();
    let t = 0;
    const feed = (dark: boolean | null, ms: number) => Array.from({ length: ms / 50 }, () => watch.push(dark, (t += 50)));
    return { watch, feed };
  }

  it("shows dark only once it has lasted LIGHT_HOLD_MS, so a cube moving through a shadow does not flash it", () => {
    const { feed } = feeder();
    expect(feed(true, LIGHT_HOLD_MS - 100).every((shown) => !shown)).toBe(true);
    feed(false, 100);
    expect(feed(true, LIGHT_HOLD_MS - 100).every((shown) => !shown)).toBe(true);
    expect(feed(true, 200).at(-1)).toBe(true);
  });

  it("clears only once the light has been good for LIGHT_HOLD_MS", () => {
    const { feed } = feeder();
    feed(true, 2 * LIGHT_HOLD_MS);
    expect(feed(false, LIGHT_HOLD_MS - 100).every((shown) => shown)).toBe(true);
    expect(feed(false, 200).at(-1)).toBe(false);
  });

  it("keeps what it shows while there are no stickers to judge", () => {
    const { feed } = feeder();
    feed(true, 2 * LIGHT_HOLD_MS);
    expect(feed(null, 4 * LIGHT_HOLD_MS).every((shown) => shown)).toBe(true);
  });

  it("starts over, showing nothing, when reset", () => {
    const { watch, feed } = feeder();
    feed(true, 2 * LIGHT_HOLD_MS);
    watch.reset();
    expect(feed(true, 100).at(-1)).toBe(false);
  });
});
