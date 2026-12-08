import { backendOrder } from "./backend";
import { createCubeFinder, type FinderResult } from "./cubeFinder";
import { runFinderLoop, type FinderStatus } from "./finderLoop";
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

export interface FinderElements {
  video: HTMLVideoElement;
  /** Starts the Cube finder by hand, for watching what it sees. */
  button: HTMLButtonElement;
  /** The finder's state and speed. Its data-fps attribute holds the number, for tests and measurement. */
  readout: HTMLElement;
  overlay: HTMLCanvasElement;
}

/** The one Cube finder on the page, shared by everything that reads the cube. */
export interface FinderRunner {
  /** Loads the Cube finder (about 95 MB of models, cached after the first time) and runs it. Once running, a call does nothing; once stopped, it tells the listeners why again. */
  start(): void;
  /** Hears every run's result, or the error that stopped it. */
  listen(listener: (status: FinderStatus) => void): void;
}

/** Runs the Cube finder on the video as fast as it goes, drawing what it sees on the overlay and its rate in the readout. */
export function createFinderRunner({ video, button, readout, overlay }: FinderElements): FinderRunner {
  const listeners: ((status: FinderStatus) => void)[] = [];
  let started = false;
  let stopped: FinderStatus | null = null;
  const tell = (status: FinderStatus) => {
    if (status.state === "error") stopped = status;
    for (const l of listeners) l(status);
  };

  async function run() {
    readout.dataset.state = "loading";
    readout.textContent = "Loading the Cube finder model…";
    let finder;
    try {
      finder = await createCubeFinder(backendOrder(window.location.search, "gpu" in navigator));
    } catch (err) {
      const message = `Cube finder model did not load: ${err instanceof Error ? err.message : String(err)}`;
      readout.dataset.state = "error";
      readout.textContent = message;
      tell({ state: "error", message });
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
        tell(status);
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

  const runner: FinderRunner = {
    start() {
      if (stopped) tell(stopped);
      if (started) return;
      started = true;
      button.disabled = true;
      void run();
    },
    listen(listener) {
      listeners.push(listener);
    },
  };
  button.addEventListener("click", () => runner.start());
  return runner;
}
