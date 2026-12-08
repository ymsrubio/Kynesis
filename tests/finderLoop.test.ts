import { describe, expect, it } from "vitest";
import type { FinderResult } from "../src/cubeFinder";
import { runFinderLoop, type FinderStatus } from "../src/finderLoop";

const result: FinderResult = { cube: null, view: { x: 0, y: 0, side: 10 }, sighting: { faces: [] }, points: [], boxMs: 1, poseMs: 2 };

function harness(find: () => Promise<FinderResult>, frames: number) {
  const shown: FinderStatus[] = [];
  let t = 0;
  let left = frames;
  const done = runFinderLoop({
    find,
    ready: () => true,
    nextFrame: async () => {
      t += 100;
      if (--left < 0) throw new Error("stop");
    },
    now: () => t,
    show: (s) => shown.push(s),
  }).catch(() => undefined);
  return { shown, done };
}

describe("runFinderLoop", () => {
  it("shows each result with the rate the Cube finder reaches", async () => {
    const { shown, done } = harness(async () => result, 3);
    await done;
    const last = shown.at(-1)!;
    expect(last).toEqual({ state: "running", fps: 10, result });
  });

  it("shows an error and stops when the Cube finder fails, instead of freezing on the last result", async () => {
    let calls = 0;
    const { shown, done } = harness(async () => {
      if (++calls === 3) throw new Error("GPU lost");
      return result;
    }, 10);
    await done;
    expect(shown.at(-1)).toEqual({ state: "error", message: "GPU lost" });
    expect(calls).toBe(3);
  });

  it("waits while the video has no frame", async () => {
    let found = 0;
    const shown: FinderStatus[] = [];
    let frames = 3;
    await runFinderLoop({
      find: async () => (found++, result),
      ready: () => false,
      nextFrame: async () => {
        if (--frames < 0) throw new Error("stop");
      },
      now: () => 0,
      show: (s) => shown.push(s),
    }).catch(() => undefined);
    expect(found).toBe(0);
    expect(shown).toEqual([]);
  });
});
