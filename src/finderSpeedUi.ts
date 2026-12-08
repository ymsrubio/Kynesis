import { backendOrder } from "./backend";
import { loadCubeModels } from "./cubeModels";
import { createFpsMeter } from "./fpsMeter";

const NAMES = { webgpu: "WebGPU", wasm: "WASM" } as const;

/**
 * Loads the Cube finder's models (about 95 MB, cached after the first time) and runs them on the video as fast as they go, showing the measured
 * rate in `readout`. Its data-fps attribute holds the number, for tests and measurement.
 */
export async function mountFinderSpeed(video: HTMLVideoElement, readout: HTMLElement): Promise<void> {
  readout.dataset.state = "loading";
  readout.textContent = "Loading the Cube finder model…";
  let models;
  try {
    models = await loadCubeModels(backendOrder(window.location.search, "gpu" in navigator));
  } catch (err) {
    readout.dataset.state = "error";
    readout.textContent = `Cube finder model did not load: ${err instanceof Error ? err.message : String(err)}`;
    return;
  }
  readout.dataset.backend = models.backend;
  readout.textContent = `Cube finder model loaded on ${NAMES[models.backend]}, waiting for video…`;
  const meter = createFpsMeter();
  for (;;) {
    if (video.readyState >= 2 && video.videoWidth > 0) {
      const run = await models.run(video);
      meter.tick(performance.now());
      if (meter.fps !== null) {
        readout.dataset.state = "running";
        readout.dataset.fps = meter.fps.toFixed(1);
        readout.textContent =
          `Cube finder model: ${meter.fps.toFixed(1)} fps on ${NAMES[models.backend]} ` +
          `(box ${run.boxMs.toFixed(0)} ms, pose ${run.poseMs.toFixed(0)} ms)`;
      }
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
