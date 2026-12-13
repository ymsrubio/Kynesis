import { deltaE, rgbToLab, type Calibration, type Lab } from "./calibration";
import type { StickerColor } from "./sighting";
import { isTinted, LIGHT_HOLD_MS } from "./lighting";
import { CLASS_COLORS } from "./standardColors";
import { mostCommon, type FaceColor } from "./stickerColor";

/** Why the last reading did not count toward a capture. */
export type Notice = "no-face" | "not-solved" | "too-dark" | "wrong-color" | "tinted" | "already-captured";

/** One Cube finder run: what was seen of the face toward the camera. */
export interface FaceReading {
  readonly face: FaceColor;
  /** When the frame was read, in milliseconds. */
  readonly time: number;
}

export interface CalibratorState {
  /** Colors learned so far; the index is the color class, so the next one asked for is CLASS_COLORS[captured.length]. */
  readonly captured: readonly Lab[];
  readonly calibration: Calibration | null;
  readonly notice: Notice | null;
  /** With a "wrong-color" notice, the color the model named the face held up. */
  readonly seen: StickerColor | null;
}

export interface Calibrator {
  push(reading: FaceReading): CalibratorState;
  readonly state: CalibratorState;
}

/**
 * How long the center sticker must hold still before it is sampled. A time, not a frame count: the
 * Cube finder runs anywhere from about 5 times a second (WASM) to 30 (WebGPU).
 */
export const STEADY_MS = 500;
/** Fewest readings a capture rests on, however slowly the Cube finder runs. */
export const STEADY_READINGS = 3;
/** Largest Lab distance a reading may sit from the window's mean and still count as held still; above sensor noise, below any hand movement. */
export const STEADY_DELTA_E = 4;
/** A new color must differ from every color already captured by at least this much, so holding one face up twice cannot fill two slots. */
export const DISTINCT_DELTA_E = 20;
/**
 * How much longer than STEADY_MS a face with a warning (the model names it as another color, or the
 * light tints white) must be held still before it is used anyway. The model's names can slip in
 * unusual light (red and orange, white and yellow), and warm rooms are real, so warnings never block
 * Calibration. Long enough that a cuber who shows the wrong face sees the notice and turns the cube first.
 */
export const OVERRIDE_MS = 3000;

const mean = (labs: Lab[]): Lab => ({
  L: labs.reduce((s, x) => s + x.L, 0) / labs.length,
  a: labs.reduce((s, x) => s + x.a, 0) / labs.length,
  b: labs.reduce((s, x) => s + x.b, 0) / labs.length,
});

/**
 * Learns six colors, asking for the solved faces one at a time in the order of CLASS_COLORS, so class
 * 0 is always white. A color is captured automatically when the readings of the last STEADY_MS
 * agree, so the cuber never has to let go of the cube to press a button.
 */
export function createCalibrator(): Calibrator {
  let captured: readonly Lab[] = [];
  let recent: { lab: Lab; name: StickerColor | null; time: number }[] = [];
  /** When the face held still with a warning was first steady. */
  let warnedSince: number | null = null;
  /** When the face first read too dark, in the current run of dark readings. */
  let darkSince: number | null = null;
  let state: CalibratorState = { captured, calibration: null, notice: null, seen: null };
  const set = (notice: Notice | null, seen: StickerColor | null = null) => {
    if (notice !== state.notice || seen !== state.seen) state = { ...state, notice, seen };
    return state;
  };

  return {
    get state() {
      return state;
    },
    push({ face, time }) {
      if (state.calibration) return state;
      if (face.kind === "dark") {
        darkSince ??= time;
        // A moment of darkness (a shadow, a blurred frame, light near the line) is skipped: it
        // leaves the notice, and the readings toward a capture, as they were.
        if (time - darkSince < LIGHT_HOLD_MS) return state;
        recent = [];
        warnedSince = null;
        return set("too-dark");
      }
      darkSince = null;
      if (face.kind !== "solved") {
        recent = [];
        warnedSince = null;
        return set(face.kind === "none" ? "no-face" : "not-solved");
      }
      recent.push({ lab: rgbToLab(face.rgb), name: face.name, time });
      // Keep just enough readings to span STEADY_MS.
      while (recent.length > STEADY_READINGS && time - recent[1].time >= STEADY_MS) recent.shift();
      if (recent.length < STEADY_READINGS || time - recent[0].time < STEADY_MS) return set(null);
      const labs = recent.map((r) => r.lab);
      const color = mean(labs);
      if (labs.some((l) => deltaE(l, color) > STEADY_DELTA_E)) {
        warnedSince = null;
        return set(null);
      }
      const asked = CLASS_COLORS[captured.length];
      const named = mostCommon(recent.map((r) => r.name));
      const warning = named && named !== asked ? "wrong-color" : asked === "white" && isTinted(color) ? "tinted" : null;
      if (warning) {
        warnedSince ??= time;
        if (time - warnedSince < OVERRIDE_MS) return set(warning, warning === "wrong-color" ? named : null);
      } else warnedSince = null;
      if (captured.some((l) => deltaE(l, color) < DISTINCT_DELTA_E)) return set("already-captured");

      warnedSince = null;
      captured = [...captured, color];
      const [a, b, c, d, e, f] = captured;
      const calibration: Calibration | null = captured.length === 6 ? [a, b, c, d, e, f] : null;
      state = { captured, calibration, notice: null, seen: null };
      return state;
    },
  };
}
