import { COLOR_CLASSES, labToRgb } from "./calibration";
import { calibrationStore } from "./calibrationStore";
import { createCalibrator, type Calibrator, type CalibratorState } from "./calibrator";
import type { FinderRunner } from "./finderUi";
import type { StickerColor } from "./sighting";
import { CLASS_COLORS, COLOR_FILL } from "./standardColors";
import { TOO_DARK } from "./lighting";
import { readFaceColor } from "./stickerColor";
import { grabFrame } from "./videoFrame";

const hex = ([r, g, b]: readonly number[]) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** What to tell the cuber, given the color asked for and, for "wrong-color", the one the model saw. */
const NOTICES = {
  "no-face": () => "Turn a face toward the camera so the Cube finder can see it, with your fingers off most of its squares.",
  "not-solved": () => "That face is not one color. Calibrate with a solved cube: each face's nine squares the same color.",
  "too-dark": () => TOO_DARK,
  "wrong-color": (asked: StickerColor, seen: StickerColor | null) =>
    `That looks like ${seen}. Show the ${asked} face. If this is the ${asked} face, keep holding it still: it will be used in a few seconds.`,
  tinted: () =>
    "The light is tinting the white face, so Kynesis may mix up its colors later. Face a window or a white light if you can. If not, keep holding it still: it will be used in a few seconds.",
  "already-captured": (asked: StickerColor) => `That color is already captured. Show the ${asked} face.`,
} as const;
const FINDER_STOPPED = "The Cube finder is not running, so no color can be read. See the message under the video.";

export interface CalibrationElements {
  video: HTMLVideoElement;
  button: HTMLButtonElement;
  prompt: HTMLElement;
  notice: HTMLElement;
  /** Six slots, one per color class, in the order of CLASS_COLORS. */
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
    const asked = CLASS_COLORS[state.captured.length];
    for (const c of COLOR_CLASSES) {
      const lab = state.captured[c];
      const el = els.swatches[c];
      el.toggleAttribute("data-asking", !state.calibration && c === state.captured.length);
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
      delete els.prompt.dataset.asking;
      els.button.textContent = "Recalibrate";
    } else {
      const sample = document.createElement("span");
      sample.className = "sample";
      sample.style.background = COLOR_FILL[asked];
      const name = document.createElement("strong");
      name.textContent = asked.toUpperCase();
      els.prompt.replaceChildren(sample, "Show the ", name, ` face (${state.captured.length + 1} of 6): turn it toward the camera and hold it still.`);
      els.prompt.dataset.state = "waiting";
      els.prompt.dataset.asking = asked;
    }
    els.notice.textContent = state.notice ? NOTICES[state.notice](asked, state.seen) : "";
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
