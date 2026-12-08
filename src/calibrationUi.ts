import { COLOR_CLASSES, labToRgb } from "./calibration";
import { calibrationStore } from "./calibrationStore";
import { createCalibrator, type Calibrator, type CalibratorState } from "./calibrator";
import type { FinderRunner } from "./finderUi";
import { readFaceColor } from "./stickerColor";
import { grabFrame } from "./videoFrame";

const hex = ([r, g, b]: readonly number[]) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

const NOTICES = {
  "no-face": "Turn a face toward the camera so the Cube finder can see it, with your fingers off most of its squares.",
  "not-solved": "That face is not one color. Calibrate with a solved cube: each face's nine squares the same color.",
  "already-captured": "That color is already captured. Show a face you have not shown yet.",
} as const;
const FINDER_STOPPED = "The Cube finder is not running, so no color can be read. See the message under the video.";

export interface CalibrationElements {
  video: HTMLVideoElement;
  button: HTMLButtonElement;
  prompt: HTMLElement;
  notice: HTMLElement;
  /** Six slots, one per color class. */
  swatches: readonly HTMLElement[];
}

/**
 * Wires Calibration to the Cube finder: the Start/Recalibrate button (which starts the finder if it is
 * not running yet), the prompt, feedback, and the learned-color swatches.
 */
export function mountCalibration(els: CalibrationElements, finder: FinderRunner): void {
  const canvas = document.createElement("canvas");
  let calibrator: Calibrator | null = null;

  const render = (state: CalibratorState) => {
    for (const c of COLOR_CLASSES) {
      const lab = state.captured[c];
      const el = els.swatches[c];
      if (lab) {
        const color = hex(labToRgb(lab));
        el.dataset.color = color;
        el.style.background = color;
      } else {
        delete el.dataset.color;
        el.style.background = "";
      }
    }
    if (state.calibration) {
      els.prompt.textContent = "Calibrated. These are this cube's six colors.";
      els.prompt.dataset.state = "done";
      els.button.textContent = "Recalibrate";
    } else {
      els.prompt.textContent = `Face ${state.captured.length + 1} of 6: turn a solved face you have not shown yet toward the camera and hold it still`;
      els.prompt.dataset.state = "waiting";
    }
    els.notice.textContent = state.notice ? NOTICES[state.notice] : "";
  };

  finder.listen((status) => {
    if (!calibrator || calibrator.state.calibration) return;
    if (status.state === "error") {
      els.notice.textContent = FINDER_STOPPED;
      return;
    }
    const before = calibrator.state;
    const face = readFaceColor(status.result.sighting, grabFrame(els.video, canvas));
    const after = calibrator.push({ face, time: performance.now() });
    if (after === before) return;
    render(after);
    if (after.calibration) calibrationStore.set({ colors: after.calibration, names: after.names });
  });

  els.button.addEventListener("click", () => {
    calibrationStore.clear();
    calibrator = createCalibrator();
    els.button.textContent = "Restart";
    render(calibrator.state);
    finder.start();
  });
}
