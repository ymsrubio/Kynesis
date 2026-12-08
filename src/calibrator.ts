import { deltaE, rgbToLab, type Calibration, type Lab } from "./calibration";
import type { StickerColor } from "./sighting";
import { CLASS_COLORS } from "./standardColors";
import { mostCommon, type FaceColor } from "./stickerColor";

/** Why the last reading did not count toward a capture. */
export type Notice = "no-face" | "not-solved" | "wrong-color" | "already-captured";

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
 * How much longer than STEADY_MS a face the model names as another color must be held still before
 * it is used anyway. The model's names can slip in unusual light (red and orange, white and yellow),
 * so they warn the cuber but never block Calibration. Long enough that a cuber who shows the wrong
 * face sees the notice and turns the cube first.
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
  /** When the face held still, named as another color, was first steady. */
  let wrongSince: number | null = null;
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
      if (face.kind !== "solved") {
        recent = [];
        wrongSince = null;
        return set(face.kind === "none" ? "no-face" : "not-solved");
      }
      recent.push({ lab: rgbToLab(face.rgb), name: face.name, time });
      // Keep just enough readings to span STEADY_MS.
      while (recent.length > STEADY_READINGS && time - recent[1].time >= STEADY_MS) recent.shift();
      if (recent.length < STEADY_READINGS || time - recent[0].time < STEADY_MS) return set(null);
      const labs = recent.map((r) => r.lab);
      const color = mean(labs);
      if (labs.some((l) => deltaE(l, color) > STEADY_DELTA_E)) {
        wrongSince = null;
        return set(null);
      }
      const named = mostCommon(recent.map((r) => r.name));
      if (named && named !== CLASS_COLORS[captured.length]) {
        wrongSince ??= time;
        if (time - wrongSince < OVERRIDE_MS) return set("wrong-color", named);
      } else wrongSince = null;
      if (captured.some((l) => deltaE(l, color) < DISTINCT_DELTA_E)) return set("already-captured");

      wrongSince = null;
      captured = [...captured, color];
      const [a, b, c, d, e, f] = captured;
      const calibration: Calibration | null = captured.length === 6 ? [a, b, c, d, e, f] : null;
      state = { captured, calibration, notice: null, seen: null };
      return state;
    },
  };
}
