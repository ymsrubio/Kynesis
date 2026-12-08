import { describe, expect, it } from "vitest";
import { createFpsMeter } from "../src/fpsMeter";

describe("fpsMeter", () => {
  it("has no rate before two runs finish", () => {
    const meter = createFpsMeter();
    expect(meter.fps).toBeNull();
    meter.tick(1000);
    expect(meter.fps).toBeNull();
  });

  it("reports runs per second over the recent window", () => {
    const meter = createFpsMeter(5);
    for (let t = 0; t <= 1000; t += 250) meter.tick(t); // a run every 250 ms
    expect(meter.fps).toBe(4);
  });

  it("forgets runs older than the window, so the rate follows a slowdown", () => {
    const meter = createFpsMeter(3);
    for (const t of [0, 100, 200, 1200, 2200]) meter.tick(t);
    expect(meter.fps).toBe(1);
  });
});
