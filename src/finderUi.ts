import { backendOrder } from "./backend";
import { createCubeFinder, type FinderResult } from "./cubeFinder";
import { runFinderLoop } from "./finderLoop";
import { drawFinderResult } from "./pointOverlay";

const NAMES = { webgpu: "WebGPU", wasm: "WASM" } as const;

/** "B 9 seen, U 7 seen 2 hidden", or "no face" */
function describe(result: FinderResult): string {
  const faces = result.sighting.faces.map((f) => {
    const seen = f.stickers.filter((s) => s.seen).length;
    return `${f.face} ${seen} seen${seen < 9 ? ` ${9 - seen} hidden` : ""}`;
  });
  return faces.length ? faces.join(", ") : "no face";
}

/**
 * Loads the Cube finder (about 95 MB of models, cached after the first time) and runs it on the video
 * as fast as it goes, drawing what it sees on `overlay` and its rate in `readout`. The readout's
 * data-fps attribute holds the number, for tests and measurement.
 */
export async function mountFinder(video: HTMLVideoElement, readout: HTMLElement, overlay: HTMLCanvasElement): Promise<void> {
  readout.dataset.state = "loading";
  readout.textContent = "Loading the Cube finder model…";
  let finder;
  try {
    finder = await createCubeFinder(backendOrder(window.location.search, "gpu" in navigator));
  } catch (err) {
    readout.dataset.state = "error";
    readout.textContent = `Cube finder model did not load: ${err instanceof Error ? err.message : String(err)}`;
    return;
  }
  const backend = NAMES[finder.backend];
  readout.dataset.backend = finder.backend;
  readout.textContent = `Cube finder model loaded on ${backend}, waiting for video…`;
  await runFinderLoop({
    find: () => finder.find(video),
    ready: () => video.readyState >= 2 && video.videoWidth > 0,
    nextFrame: () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    now: () => performance.now(),
    show(status) {
      if (status.state === "error") {
        drawFinderResult(overlay, video.videoWidth, video.videoHeight, null);
        readout.dataset.state = "error";
        readout.textContent = `Cube finder stopped: ${status.message}`;
        return;
      }
      const { result, fps } = status;
      drawFinderResult(overlay, video.videoWidth, video.videoHeight, result);
      if (fps === null) return;
      readout.dataset.state = "running";
      readout.dataset.fps = fps.toFixed(1);
      readout.textContent =
        `Cube finder: ${describe(result)}; ${fps.toFixed(1)} fps on ${backend} ` +
        `(box ${result.boxMs.toFixed(0)} ms, pose ${result.poseMs.toFixed(0)} ms)`;
    },
  });
}
