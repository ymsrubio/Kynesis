import { describe, expect, it } from "vitest";
import { classify, rgbToLab, type Rgb } from "../src/calibration";
import { createCalibrator, STEADY_MS } from "../src/calibrator";
import type { StickerColor } from "../src/sighting";

const COLORS: Rgb[] = [[240, 240, 235], [10, 150, 90], [190, 30, 50], [10, 80, 180], [250, 90, 10], [250, 210, 20]];
/** The Cube finder runs at 5 to 30 runs a second depending on the device; tests use a slow 5. */
const RUN_MS = 200;
type C = ReturnType<typeof createCalibrator>;

/** Feeds one reading per Cube finder run, carrying on the clock from the last one. */
function clock() {
  let t = 0;
  const push = (c: C, rgb: Rgb | null) => c.push({ face: rgb ? solved(rgb) : { kind: "none" }, time: (t += RUN_MS) });
  const hold = (c: C, center: Rgb | null, ms = STEADY_MS + RUN_MS) => {
    for (let i = 0; i < Math.ceil(ms / RUN_MS); i++) push(c, center);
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

  it("finishes with six classes whatever order the colors are shown in", () => {
    for (const order of [[0, 1, 2, 3, 4, 5], [4, 2, 5, 0, 3, 1]]) {
      const c = createCalibrator();
      const { hold } = clock();
      for (const i of order) {
        expect(c.state.calibration).toBeNull();
        hold(c, COLORS[i]);
      }
      const cal = c.state.calibration!;
      order.forEach((color, cls) => expect(classify(cal, COLORS[color])).toBe(cls));
      expect(cal[0].L).toBeCloseTo(rgbToLab(COLORS[order[0]]).L, 3);
    }
  });

  it("learns the model's name for each color, as the model named it most while the face was held", () => {
    const c = createCalibrator();
    let t = 0;
    const push = (rgb: Rgb, name: StickerColor | null) => c.push({ face: solved(rgb, name), time: (t += RUN_MS) });
    for (const name of ["red", "orange", "red", "red"] as const) push(COLORS[2], name);
    for (let i = 0; i < 4; i++) push(COLORS[0], "white");
    expect(c.state.names).toEqual(["red", "white"]);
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
