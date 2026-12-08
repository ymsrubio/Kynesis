import { deltaE, rgbToLab, type Calibration, type Lab, type Rgb } from "./calibration";

/** Why the last reading did not count toward a capture. */
export type Notice = "no-face" | "already-captured";

/** One Cube finder run: the color at the center of the face toward the camera, or null when it is not in view. */
export interface CenterReading {
  readonly center: Rgb | null;
  /** When the frame was read, in milliseconds. */
  readonly time: number;
}

export interface CalibratorState {
  /** Colors learned so far, in the order shown; the index is the color class. */
  readonly captured: readonly Lab[];
  readonly calibration: Calibration | null;
  readonly notice: Notice | null;
}

export interface Calibrator {
  push(reading: CenterReading): CalibratorState;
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

const mean = (labs: Lab[]): Lab => ({
  L: labs.reduce((s, x) => s + x.L, 0) / labs.length,
  a: labs.reduce((s, x) => s + x.a, 0) / labs.length,
  b: labs.reduce((s, x) => s + x.b, 0) / labs.length,
});

/**
 * Learns six colors, one per face shown toward the camera, in whatever order the cuber shows them. A
 * color is captured automatically when the readings of the last STEADY_MS agree, so the cuber never
 * has to let go of the cube to press a button.
 */
export function createCalibrator(): Calibrator {
  let captured: readonly Lab[] = [];
  let recent: { lab: Lab; time: number }[] = [];
  let state: CalibratorState = { captured, calibration: null, notice: null };
  const set = (notice: Notice | null) => {
    if (notice !== state.notice) state = { ...state, notice };
    return state;
  };

  return {
    get state() {
      return state;
    },
    push({ center, time }) {
      if (state.calibration) return state;
      if (!center) {
        recent = [];
        return set("no-face");
      }
      recent.push({ lab: rgbToLab(center), time });
      // Keep just enough readings to span STEADY_MS.
      while (recent.length > STEADY_READINGS && time - recent[1].time >= STEADY_MS) recent.shift();
      if (recent.length < STEADY_READINGS || time - recent[0].time < STEADY_MS) return set(null);
      const labs = recent.map((r) => r.lab);
      const color = mean(labs);
      if (labs.some((l) => deltaE(l, color) > STEADY_DELTA_E)) return set(null);
      if (captured.some((l) => deltaE(l, color) < DISTINCT_DELTA_E)) return set("already-captured");

      captured = [...captured, color];
      const [a, b, c, d, e, f] = captured;
      const calibration: Calibration | null = captured.length === 6 ? [a, b, c, d, e, f] : null;
      state = { captured, calibration, notice: null };
      return state;
    },
  };
}
