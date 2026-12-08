import { deltaE, rgbToLab, type Calibration, type Lab, type Rgb } from "./calibration";
import type { StickerColor } from "./sighting";

/** Why the last reading did not count toward a capture. */
export type Notice = "no-face" | "already-captured";

/** One Cube finder run: the color at the center of the face toward the camera, or null when it is not in view. */
export interface CenterReading {
  readonly center: Rgb | null;
  /** The color the Cube finder's model named there, if it named one. */
  readonly name?: StickerColor | null;
  /** When the frame was read, in milliseconds. */
  readonly time: number;
}

export interface CalibratorState {
  /** Colors learned so far, in the order shown; the index is the color class. */
  readonly captured: readonly Lab[];
  /** For each color captured, the name the model gave it most often while it was held. */
  readonly names: readonly (StickerColor | null)[];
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

/** The most common name, or null when there is none. */
function mostCommon(names: readonly (StickerColor | null)[]): StickerColor | null {
  const counts = new Map<StickerColor, number>();
  for (const n of names) if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
  let best: StickerColor | null = null;
  for (const [n, k] of counts) if (!best || k > counts.get(best)!) best = n;
  return best;
}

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
  let names: readonly (StickerColor | null)[] = [];
  let recent: { lab: Lab; name: StickerColor | null; time: number }[] = [];
  let state: CalibratorState = { captured, names, calibration: null, notice: null };
  const set = (notice: Notice | null) => {
    if (notice !== state.notice) state = { ...state, notice };
    return state;
  };

  return {
    get state() {
      return state;
    },
    push({ center, name = null, time }) {
      if (state.calibration) return state;
      if (!center) {
        recent = [];
        return set("no-face");
      }
      recent.push({ lab: rgbToLab(center), name, time });
      // Keep just enough readings to span STEADY_MS.
      while (recent.length > STEADY_READINGS && time - recent[1].time >= STEADY_MS) recent.shift();
      if (recent.length < STEADY_READINGS || time - recent[0].time < STEADY_MS) return set(null);
      const labs = recent.map((r) => r.lab);
      const color = mean(labs);
      if (labs.some((l) => deltaE(l, color) > STEADY_DELTA_E)) return set(null);
      if (captured.some((l) => deltaE(l, color) < DISTINCT_DELTA_E)) return set("already-captured");

      captured = [...captured, color];
      names = [...names, mostCommon(recent.map((r) => r.name))];
      const [a, b, c, d, e, f] = captured;
      const calibration: Calibration | null = captured.length === 6 ? [a, b, c, d, e, f] : null;
      state = { captured, names, calibration, notice: null };
      return state;
    },
  };
}
