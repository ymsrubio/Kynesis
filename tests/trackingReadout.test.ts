import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { stickerIndex } from "../src/cube";
import type { Observation } from "../src/findMove";
import { SETTLE_MS } from "../src/settle";
import type { Settling } from "../src/settle";
import { describeTracking, stickerName } from "../src/trackingReadout";
import { LOST_MS, type TrackerDetails } from "../src/turnTracker";

const reading = (seen: number[]): Observation => Array.from({ length: 54 }, (_, i): ColorClass | null => (seen.includes(i) ? 0 : null));
const settling = (over: Partial<Settling> = {}): Settling => ({
  observation: reading([]),
  heldMs: 0,
  readings: 1,
  settled: false,
  changed: [],
  ...over,
});
const lines = (details: TrackerDetails, status: "waiting" | "tracking" | "lost" = "tracking") =>
  Object.fromEntries(describeTracking(status, details).map(({ label, text }) => [label, text]));

describe("stickerName", () => {
  it("names a sticker by its face and its place 1 to 9, row by row", () => {
    expect(stickerName(stickerIndex("U", 0, 0))).toBe("U1");
    expect(stickerName(stickerIndex("B", 2, 1))).toBe("B8");
  });
});

describe("describeTracking", () => {
  it("before any reading, says so on every line", () => {
    expect(lines({ settling: null, check: null }, "waiting")).toEqual({
      "Still for": "no reading yet",
      Changing: "no reading yet",
      Tracker: "waiting for the solved cube",
      "Last check": "none yet",
      Seen: "no reading yet",
    });
  });

  it("shows how long the reading has held against SETTLE_MS, and whether it settled", () => {
    expect(lines({ settling: settling({ heldMs: 120, readings: 4 }), check: null })["Still for"]).toBe(
      `120 of ${SETTLE_MS} ms, not settled`,
    );
    expect(lines({ settling: settling({ heldMs: 850, readings: 30, settled: true }), check: null })["Still for"]).toBe(
      `850 ms, settled (needs ${SETTLE_MS} ms)`,
    );
    expect(lines({ settling: settling({ heldMs: 400, readings: 2 }), check: null })["Still for"]).toBe(
      `400 of ${SETTLE_MS} ms, not settled (2 of 3 readings)`,
    );
  });

  it("names the stickers that changed since the last reading", () => {
    const one = [stickerIndex("B", 1, 2)];
    expect(lines({ settling: settling({ changed: [] }), check: null }).Changing).toBe("none");
    expect(lines({ settling: settling({ changed: one }), check: null }).Changing).toBe("1 sticker: B6");
    const many = Array.from({ length: 12 }, (_, i) => i);
    expect(lines({ settling: settling({ changed: many }), check: null }).Changing).toBe("12 stickers: U1 U2 U3 U4 U5 U6 U7 U8 …");
  });

  it("words each status", () => {
    const none = { settling: null, check: null };
    expect(lines(none, "tracking").Tracker).toBe("tracking (recording moves)");
    expect(lines(none, "lost").Tracker).toBe("lost (waiting for the solved cube again)");
  });

  it("words each check", () => {
    const check = (c: TrackerDetails["check"]) => lines({ settling: null, check: c })["Last check"];
    expect(check({ kind: "not-solved" })).toBe("not the solved cube with its top and front in view");
    expect(check({ kind: "solved" })).toBe("solved cube seen, started tracking");
    expect(check({ kind: "still" })).toBe("still (nothing turned)");
    expect(check({ kind: "move", move: "R'" })).toBe("move R'");
    expect(check({ kind: "ambiguous", candidates: ["still", "D", "D2"] })).toBe("ambiguous: still, D, D2");
    expect(check({ kind: "pair", moves: ["R", "U"] })).toBe("pair R U");
    expect(check({ kind: "pair-ambiguous" })).toBe("unexplained by one move; several pairs fit");
    expect(check({ kind: "unexplained" })).toBe("unexplained (no move or pair fits)");
  });

  it("counts down to losing track while an unexplained reading holds", () => {
    const details = { settling: settling({ heldMs: 400, settled: true }), check: { kind: "unexplained" } as const };
    expect(lines(details)["Last check"]).toBe(`unexplained (no move or pair fits), held 400 of ${LOST_MS} ms before giving up`);
    expect(lines(details, "lost")["Last check"]).toBe("unexplained (no move or pair fits)");
  });

  it("counts the stickers read on each face, out of the 8 outer ones", () => {
    const seen = [stickerIndex("U", 0, 0), stickerIndex("U", 0, 1), stickerIndex("B", 2, 2)];
    expect(lines({ settling: settling({ observation: reading(seen) }), check: null }).Seen).toBe("3 stickers (U 2 of 8, B 1 of 8)");
    expect(lines({ settling: settling(), check: null }).Seen).toBe("no stickers");
  });
});
