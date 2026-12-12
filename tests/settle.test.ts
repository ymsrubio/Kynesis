import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { createSettler, SETTLE_MS, SETTLE_READINGS } from "../src/settle";

const obs = (c: ColorClass | null) => Array<ColorClass | null>(54).fill(c);

describe("createSettler", () => {
  it("says nothing until a reading has held for SETTLE_MS", () => {
    const s = createSettler();
    expect(s.push(obs(0), 0).settled).toBe(false);
    expect(s.push(obs(0), SETTLE_MS / 2).settled).toBe(false);
    expect(s.push(obs(0), SETTLE_MS)).toMatchObject({ settled: true, observation: obs(0), heldMs: SETTLE_MS });
  });

  it("keeps saying so, with how long it has held, while the reading stays the same", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(1), t);
    expect(s.push(obs(1), 1500)).toMatchObject({ settled: true, observation: obs(1), heldMs: 1500, readings: 4 });
  });

  it("starts over when any sticker changes, so a half-finished turn never counts", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(0), t);
    const turning = obs(0).map((c, i) => (i === 40 ? 3 : c));
    expect(s.push(turning, SETTLE_MS + 10)).toMatchObject({ settled: false, heldMs: 0, readings: 1 });
    expect(s.push(turning, SETTLE_MS + 50).settled).toBe(false);
    expect(s.push(obs(0), SETTLE_MS + 60).settled).toBe(false);
  });

  it("needs SETTLE_READINGS readings, however much time passes between them", () => {
    const s = createSettler();
    for (let n = 1; n < SETTLE_READINGS; n++) expect(s.push(obs(2), n * 1000).settled).toBe(false);
    expect(s.push(obs(2), SETTLE_READINGS * 1000).settled).toBe(true);
  });

  it("treats a sticker going hidden as a change", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(0), t);
    expect(s.push(obs(0).map((c, i) => (i === 3 ? null : c)), SETTLE_MS + 1).settled).toBe(false);
  });

  it("names the stickers that differ from the previous reading, so a flickering one can be found", () => {
    const s = createSettler();
    expect(s.push(obs(0), 0).changed).toEqual([]);
    expect(s.push(obs(0), 20).changed).toEqual([]);
    const flicker = obs(0).map((c, i) => (i === 7 ? 4 : i === 50 ? null : c));
    expect(s.push(flicker, 40).changed).toEqual([7, 50]);
    expect(s.push(obs(0), 60).changed).toEqual([7, 50]);
    expect(s.push(obs(0), 80).changed).toEqual([]);
  });
});
