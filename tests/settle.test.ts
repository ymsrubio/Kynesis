import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { createSettler, SETTLE_MS, SETTLE_READINGS } from "../src/settle";

const obs = (c: ColorClass | null) => Array<ColorClass | null>(54).fill(c);

describe("createSettler", () => {
  it("says nothing until a reading has held for SETTLE_MS", () => {
    const s = createSettler();
    expect(s.push(obs(0), 0)).toBeNull();
    expect(s.push(obs(0), SETTLE_MS / 2)).toBeNull();
    expect(s.push(obs(0), SETTLE_MS)).toEqual({ observation: obs(0), heldMs: SETTLE_MS });
  });

  it("keeps saying so, with how long it has held, while the reading stays the same", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(1), t);
    expect(s.push(obs(1), 1500)).toEqual({ observation: obs(1), heldMs: 1500 });
  });

  it("starts over when any sticker changes, so a half-finished turn never counts", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(0), t);
    const turning = obs(0).map((c, i) => (i === 40 ? 3 : c));
    expect(s.push(turning, SETTLE_MS + 10)).toBeNull();
    expect(s.push(turning, SETTLE_MS + 50)).toBeNull();
    expect(s.push(obs(0), SETTLE_MS + 60)).toBeNull();
  });

  it("needs SETTLE_READINGS readings, however much time passes between them", () => {
    const s = createSettler();
    for (let n = 1; n < SETTLE_READINGS; n++) expect(s.push(obs(2), n * 1000)).toBeNull();
    expect(s.push(obs(2), SETTLE_READINGS * 1000)).not.toBeNull();
  });

  it("treats a sticker going hidden as a change", () => {
    const s = createSettler();
    for (const t of [0, 100, SETTLE_MS]) s.push(obs(0), t);
    expect(s.push(obs(0).map((c, i) => (i === 3 ? null : c)), SETTLE_MS + 1)).toBeNull();
  });
});
