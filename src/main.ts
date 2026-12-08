import { mountCalibration } from "./calibrationUi";
import { chooseSource } from "./chooseSource";
import { mountFinder } from "./finderUi";
import { startFeed } from "./startFeed";

const video = document.querySelector<HTMLVideoElement>("#feed")!;
const status = document.querySelector<HTMLElement>("#status")!;

void startFeed(chooseSource(window.location.search, window.location.origin), video, status);

mountCalibration({
  video,
  button: document.querySelector<HTMLButtonElement>("#calibrate")!,
  prompt: document.querySelector<HTMLElement>("#calibration-prompt")!,
  notice: document.querySelector<HTMLElement>("#calibration-notice")!,
  swatches: [...document.querySelectorAll<HTMLElement>("[data-slot]")],
});

const finderStart = document.querySelector<HTMLButtonElement>("#finder-start")!;
finderStart.addEventListener("click", () => {
  finderStart.disabled = true;
  void mountFinder(
    video,
    document.querySelector<HTMLElement>("#finder-speed")!,
    document.querySelector<HTMLCanvasElement>("#finder-overlay")!,
  );
});
