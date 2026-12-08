import { mountCalibration } from "./calibrationUi";
import { chooseSource } from "./chooseSource";
import { createFinderRunner } from "./finderUi";
import { mountLiveReading } from "./liveReading";
import { mountMoveLog } from "./moveLogUi";
import { startFeed } from "./startFeed";

const video = document.querySelector<HTMLVideoElement>("#feed")!;
const status = document.querySelector<HTMLElement>("#status")!;

void startFeed(chooseSource(window.location.search, window.location.origin), video, status);

const finder = createFinderRunner({
  video,
  button: document.querySelector<HTMLButtonElement>("#finder-start")!,
  readout: document.querySelector<HTMLElement>("#finder-speed")!,
});
const moveLog = mountMoveLog({
  list: document.querySelector<HTMLOListElement>("#moves")!,
  empty: document.querySelector<HTMLElement>("#moves-empty")!,
  status: document.querySelector<HTMLElement>("#moves-status")!,
});
mountLiveReading(video, document.querySelector<HTMLCanvasElement>("#finder-overlay")!, finder, moveLog);

mountCalibration(
  {
    video,
    button: document.querySelector<HTMLButtonElement>("#calibrate")!,
    prompt: document.querySelector<HTMLElement>("#calibration-prompt")!,
    notice: document.querySelector<HTMLElement>("#calibration-notice")!,
    swatches: [...document.querySelectorAll<HTMLElement>("[data-slot]")],
  },
  finder,
);
