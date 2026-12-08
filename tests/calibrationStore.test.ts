import { beforeEach, describe, expect, it } from "vitest";
import { calibrationStore, type LearnedColors } from "../src/calibrationStore";

const lab = (L: number) => ({ L, a: 0, b: 0 });
const NAMES = ["white", "yellow", "orange", "red", "blue", "green"] as const;
const cal: LearnedColors = { colors: [lab(1), lab(2), lab(3), lab(4), lab(5), lab(6)], names: NAMES };

describe("calibrationStore", () => {
  beforeEach(() => calibrationStore.clear());

  it("has no Calibration until one is set", () => {
    expect(calibrationStore.get()).toBeNull();
  });

  it("keeps the Calibration until recalibration replaces it", () => {
    calibrationStore.set(cal);
    expect(calibrationStore.get()).toBe(cal);
    const next: LearnedColors = { colors: [lab(9), lab(8), lab(7), lab(6), lab(5), lab(4)], names: NAMES };
    calibrationStore.set(next);
    expect(calibrationStore.get()).toBe(next);
  });

  it("forgets the Calibration when cleared", () => {
    calibrationStore.set(cal);
    calibrationStore.clear();
    expect(calibrationStore.get()).toBeNull();
  });
});
