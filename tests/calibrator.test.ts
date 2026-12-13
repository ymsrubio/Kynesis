import { describe, expect, it } from "vitest";
import { classify, rgbToLab, type Rgb } from "../src/calibration";
import { createCalibrator, OVERRIDE_MS, STEADY_MS } from "../src/calibrator";
import { LIGHT_HOLD_MS } from "../src/lighting";
import type { StickerColor } from "../src/sighting";
import { CLASS_COLORS } from "../src/standardColors";

const RGB: Record<StickerColor, Rgb> = {
  white: [240, 240, 235],
  yellow: [250, 210, 20],
  green: [10, 150, 90],
  blue: [10, 80, 180],
  red: [190, 30, 50],
  orange: [250, 90, 10],
};
/** White as a warm lamp turns it: peach. */
const PEACH: Rgb = [235, 180, 140];
/** In the order Calibration asks for them. */
const COLORS: Rgb[] = CLASS_COLORS.map((c) => RGB[c]);
/** The Cube finder runs at 5 to 30 runs a second depending on the device; tests use a slow 5. */
const RUN_MS = 200;
type C = ReturnType<typeof createCalibrator>;

/** Feeds one reading per Cube finder run, carrying on the clock from the last one. */
function clock() {
  let t = 0;
  const push = (c: C, rgb: Rgb | null, name: StickerColor | null = null) =>
    c.push({ face: rgb ? solved(rgb, name) : { kind: "none" }, time: (t += RUN_MS) });
  const hold = (c: C, center: Rgb | null, ms = STEADY_MS + RUN_MS, name: StickerColor | null = null) => {
    for (let i = 0; i < Math.ceil(ms / RUN_MS); i++) push(c, center, name);
  };
  return { push, hold };
}
const solved = (rgb: Rgb, name: StickerColor | null = null) => ({ kind: "solved", rgb, name }) as const;
const wobble = (rgb: Rgb, i: number): Rgb => [rgb[0] + (i % 3) - 1, rgb[1] - (i % 2), rgb[2] + (i % 3)];

describe("Calibrator", () => {
  it("starts with nothing captured", () => {
    const c = createCalibrator();
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.calibration).toBeNull();
    expect(c.state.notice).toBeNull();
  });

  it("captures a face once it has been held steady long enough", () => {
    const c = createCalibrator();
    clock().hold(c, COLORS[0]);
    expect(c.state.captured).toHaveLength(1);
  });

  it("does not capture before the face has been held for STEADY_MS", () => {
    const c = createCalibrator();
    clock().hold(c, COLORS[0], STEADY_MS - RUN_MS);
    expect(c.state.captured).toHaveLength(0);
  });

  it("needs a few readings, however slowly the Cube finder runs", () => {
    const c = createCalibrator();
    c.push({ face: solved(COLORS[0]), time: 0 });
    c.push({ face: solved(COLORS[0]), time: 5000 });
    expect(c.state.captured).toHaveLength(0);
    c.push({ face: solved(COLORS[0]), time: 5100 });
    expect(c.state.captured).toHaveLength(1);
  });

  it("does not capture a face that is still moving", () => {
    const c = createCalibrator();
    const { push } = clock();
    for (let i = 0; i < 12; i++) push(c, [40 + i * 18, 100, 100]); // a hand moving the cube
    expect(c.state.captured).toHaveLength(0);
  });

  it("tolerates sensor noise while the face is held", () => {
    const c = createCalibrator();
    const { push } = clock();
    for (let i = 0; i < 10; i++) push(c, wobble(COLORS[0], i));
    expect(c.state.captured).toHaveLength(1);
  });

  it("restarts the steadiness wait after a movement", () => {
    const c = createCalibrator();
    const { push, hold } = clock();
    hold(c, COLORS[1], STEADY_MS - RUN_MS);
    push(c, COLORS[2]);
    hold(c, COLORS[1], STEADY_MS - RUN_MS);
    expect(c.state.captured).toHaveLength(0);
  });

  it("captures the same face only once and says so while it is still held", () => {
    const c = createCalibrator();
    clock().hold(c, COLORS[0], 8 * STEADY_MS);
    expect(c.state.captured).toHaveLength(1);
    expect(c.state.notice).toBe("already-captured");
  });

  it("clears the notice when a new face is captured", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, COLORS[0], 4 * STEADY_MS);
    hold(c, COLORS[1]);
    expect(c.state.captured).toHaveLength(2);
    expect(c.state.notice).toBeNull();
  });

  it("says so when no face's center is in view, and captures nothing", () => {
    const c = createCalibrator();
    clock().hold(c, null, 4 * STEADY_MS);
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("no-face");
  });

  it("says so when the face is not solved, and captures nothing", () => {
    const c = createCalibrator();
    let t = 0;
    for (let i = 0; i < 10; i++) c.push({ face: { kind: "mixed" }, time: (t += RUN_MS) });
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("not-solved");
  });

  it("needs a full steady wait after losing sight of the face", () => {
    const c = createCalibrator();
    const { push, hold } = clock();
    hold(c, COLORS[0], STEADY_MS - RUN_MS);
    push(c, null);
    hold(c, COLORS[0], STEADY_MS - RUN_MS);
    expect(c.state.captured).toHaveLength(0);
    hold(c, COLORS[0], 2 * RUN_MS);
    expect(c.state.captured).toHaveLength(1);
  });

  it("asks for the standard colors in a fixed order: white, yellow, green, blue, red, orange", () => {
    expect(CLASS_COLORS).toEqual(["white", "yellow", "green", "blue", "red", "orange"]);
  });

  it("makes each color class the color it asked for, so class 0 is always white", () => {
    const c = createCalibrator();
    const { hold } = clock();
    for (const name of CLASS_COLORS) {
      expect(c.state.calibration).toBeNull();
      hold(c, RGB[name], STEADY_MS + RUN_MS, name);
    }
    const cal = c.state.calibration!;
    CLASS_COLORS.forEach((name, cls) => expect(classify(cal, RGB[name])).toBe(cls));
    expect(cal[0].L).toBeCloseTo(rgbToLab(RGB.white).L, 3);
  });

  it("does not capture a face the model names as another color, and says what it looks like", () => {
    const c = createCalibrator();
    clock().hold(c, RGB.red, 4 * STEADY_MS, "red"); // asked for white
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("wrong-color");
    expect(c.state.seen).toBe("red");
  });

  it("goes by what the model named most while the face was held", () => {
    const c = createCalibrator();
    const { push } = clock();
    for (const name of ["yellow", "white", "white", "white"] as const) push(c, RGB.white, name);
    expect(c.state.captured).toHaveLength(1);
  });

  it("captures a face the model gave no name, as it cannot say the face is wrong", () => {
    const c = createCalibrator();
    clock().hold(c, RGB.white, STEADY_MS + RUN_MS, null);
    expect(c.state.captured).toHaveLength(1);
  });

  it("uses a face the model misnames anyway once it is held still OVERRIDE_MS longer, so odd light never blocks Calibration", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, RGB.white, STEADY_MS + OVERRIDE_MS - RUN_MS, "yellow"); // a warm lamp: the model says yellow
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("wrong-color");
    hold(c, RGB.white, 2 * RUN_MS, "yellow");
    expect(c.state.captured).toHaveLength(1);
    expect(c.state.notice).toBeNull();
  });

  it("starts the wait over when the misnamed face moves or leaves the camera", () => {
    for (const interrupt of [[40, 200, 40] as Rgb, null]) {
      const c = createCalibrator();
      const { push, hold } = clock();
      hold(c, RGB.white, STEADY_MS + OVERRIDE_MS - RUN_MS, "yellow");
      push(c, interrupt);
      hold(c, RGB.white, STEADY_MS + OVERRIDE_MS - RUN_MS, "yellow");
      expect(c.state.captured).toHaveLength(0);
    }
  });

  it("says the face is too dark, and captures nothing, however long it is held", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, RGB.white, STEADY_MS - RUN_MS);
    for (let t = RUN_MS; t < 4 * OVERRIDE_MS; t += RUN_MS) c.push({ face: { kind: "dark" }, time: 10_000 + t });
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("too-dark");
  });

  it("does not say too dark for a moment of darkness, as when the cube moves through a shadow", () => {
    const c = createCalibrator();
    const { push } = clock();
    expect(push(c, null).notice).toBe("no-face");
    const dark = { kind: "dark" } as const;
    expect(c.push({ face: dark, time: 10_000 }).notice).toBe("no-face");
    expect(c.push({ face: dark, time: 10_000 + LIGHT_HOLD_MS - 100 }).notice).toBe("no-face");
    expect(c.push({ face: dark, time: 10_000 + LIGHT_HOLD_MS }).notice).toBe("too-dark");
  });

  it("still captures a face held still in light near the line, when some of its readings come out dark", () => {
    const c = createCalibrator();
    let t = 0;
    for (let i = 0; i < 12; i++) c.push({ face: i % 2 ? { kind: "dark" } : solved(RGB.white), time: (t += RUN_MS / 2) });
    expect(c.state.captured).toHaveLength(1);
  });

  it("warns that the light tints the white face, then uses it once held still OVERRIDE_MS longer, so a warm room never blocks Calibration", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, PEACH, STEADY_MS + OVERRIDE_MS - RUN_MS, "white");
    expect(c.state.captured).toHaveLength(0);
    expect(c.state.notice).toBe("tinted");
    hold(c, PEACH, 2 * RUN_MS, "white");
    expect(c.state.captured).toHaveLength(1);
    expect(c.state.notice).toBeNull();
  });

  it("says first that a peach white looks like another color, on the same one wait", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, PEACH, STEADY_MS + OVERRIDE_MS - RUN_MS, "orange");
    expect(c.state.notice).toBe("wrong-color");
    hold(c, PEACH, 2 * RUN_MS, "orange");
    expect(c.state.captured).toHaveLength(1);
  });

  it("does not warn about a white face in good, neutral light", () => {
    const c = createCalibrator();
    const { push } = clock();
    const notices = Array.from({ length: 4 }, () => push(c, RGB.white, "white").notice);
    expect(notices).toEqual([null, null, null, null]);
    expect(c.state.captured).toHaveLength(1);
  });

  it("never uses a color it already has, however long it is held", () => {
    const c = createCalibrator();
    const { hold } = clock();
    hold(c, RGB.white, STEADY_MS + RUN_MS, "white");
    hold(c, RGB.white, STEADY_MS + 4 * OVERRIDE_MS, "white"); // asked for yellow
    expect(c.state.captured).toHaveLength(1);
    expect(c.state.notice).toBe("already-captured");
  });

  it("leaves the finished Calibration untouched by later readings", () => {
    const c = createCalibrator();
    const { hold } = clock();
    for (const rgb of COLORS) hold(c, rgb);
    const done = c.state;
    hold(c, [128, 128, 128], 4 * STEADY_MS);
    expect(c.state).toBe(done);
  });
});
