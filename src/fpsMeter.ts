export interface FpsMeter {
  /** Record that a run finished at `now` milliseconds. */
  tick(now: number): void;
  /** Runs per second over the last `window` runs, or null before two runs. */
  readonly fps: number | null;
}

export function createFpsMeter(window = 30): FpsMeter {
  let times: number[] = [];
  return {
    tick(now) {
      times = [...times, now].slice(-window);
    },
    get fps() {
      if (times.length < 2) return null;
      return ((times.length - 1) * 1000) / (times[times.length - 1] - times[0]);
    },
  };
}
