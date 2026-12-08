import { describe, expect, it } from "vitest";
import { applyHomography, fitHomography, invertHomography } from "../src/homography";

const grid = [
  [0, 0],
  [3, 0],
  [3, 3],
  [0, 3],
  [1.5, 1.5],
] as const;

describe("homography", () => {
  it("fits a perspective mapping from four or more matching points", () => {
    const truth = [2, 0.3, 100, -0.2, 1.8, 50, 0.01, -0.02, 1];
    const pairs = grid.map(([u, v]) => ({ from: { x: u, y: v }, to: applyHomography(truth, u, v) }));
    const fitted = fitHomography(pairs)!;
    for (const [u, v] of [[0.5, 2.5], [2, 1]] as const) {
      const a = applyHomography(fitted, u, v);
      const b = applyHomography(truth, u, v);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(a.y).toBeCloseTo(b.y, 6);
    }
  });

  it("maps image points back to the grid with its inverse", () => {
    const h = [30, 5, 200, -4, 28, 100, 0.002, 0.001, 1];
    const p = applyHomography(h, 1.25, 2.5);
    const back = applyHomography(invertHomography(h), p.x, p.y);
    expect(back.x).toBeCloseTo(1.25, 9);
    expect(back.y).toBeCloseTo(2.5, 9);
  });

  it("gives no fit from fewer than four points or from points all on one line", () => {
    const pairs = (pts: number[][]) => pts.map(([u, v]) => ({ from: { x: u, y: v }, to: { x: u * 2, y: v * 2 } }));
    expect(fitHomography(pairs([[0, 0], [1, 0], [0, 1]]))).toBeNull();
    expect(fitHomography(pairs([[0, 0], [1, 1], [2, 2], [3, 3]]))).toBeNull();
  });
});
