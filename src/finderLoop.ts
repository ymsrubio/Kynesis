import type { FinderResult } from "./cubeFinder";
import { createFpsMeter } from "./fpsMeter";

export type FinderStatus =
  | { readonly state: "running"; readonly fps: number | null; readonly result: FinderResult }
  | { readonly state: "error"; readonly message: string };

export interface FinderLoopDeps {
  find(): Promise<FinderResult>;
  /** True when the video has a frame to look at. */
  ready(): boolean;
  /** Resolves when it is time for the next run. */
  nextFrame(): Promise<void>;
  now(): number;
  show(status: FinderStatus): void;
}

/** Runs the Cube finder as often as it can keep up, showing each result, until it fails. */
export async function runFinderLoop(deps: FinderLoopDeps): Promise<void> {
  const meter = createFpsMeter();
  for (;;) {
    if (deps.ready()) {
      let result: FinderResult;
      try {
        result = await deps.find();
      } catch (err) {
        deps.show({ state: "error", message: err instanceof Error ? err.message : String(err) });
        return;
      }
      meter.tick(deps.now());
      deps.show({ state: "running", fps: meter.fps, result });
    }
    await deps.nextFrame();
  }
}
