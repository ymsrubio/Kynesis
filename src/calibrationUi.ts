import { COLOR_CLASSES, labToRgb, type Rgb } from "./calibration";
import { calibrationStore } from "./calibrationStore";
import { createCalibrator, type Calibrator, type CalibratorState } from "./calibrator";
import type { FinderRunner } from "./finderUi";
import type { Sighting } from "./sighting";
import { centerSpot, sampleAt } from "./stickerColor";

const hex = ([r, g, b]: readonly number[]) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

const NOTICES = {
  "no-face": "Turn a face toward the camera so the Cube finder can see its center square.",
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

/** The color at the center of the face toward the camera in the video's current frame, or null when it is not in view. */
function readCenter(video: HTMLVideoElement, canvas: HTMLCanvasElement, sighting: Sighting): Rgb | null {
  const spot = centerSpot(sighting);
  if (!spot) return null;
  const { videoWidth: width, videoHeight: height } = video;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0);
  return sampleAt({ data: ctx.getImageData(0, 0, width, height).data, width, height }, spot.x, spot.y, spot.radius);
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
      els.prompt.textContent = `Face ${state.captured.length + 1} of 6: turn a face you have not shown yet toward the camera and hold it still`;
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
    const after = calibrator.push({ center: readCenter(els.video, canvas, status.result.sighting), time: performance.now() });
    if (after === before) return;
    render(after);
    if (after.calibration) calibrationStore.set(after.calibration);
  });

  els.button.addEventListener("click", () => {
    calibrationStore.clear();
    calibrator = createCalibrator();
    els.button.textContent = "Restart";
    render(calibrator.state);
    finder.start();
  });
}
