import { describe, expect, it } from "vitest";
import { cropAround, decodeCubeBox, decodePoints, POINT_LABELS, type PointLabel } from "../src/modelOutput";

/** Lays candidates out the way the models do: one row per value, one column per candidate. */
function tensor(candidates: number[][]): Float32Array {
  const rows = candidates[0].length;
  const out = new Float32Array(rows * candidates.length);
  candidates.forEach((values, i) => values.forEach((v, row) => (out[row * candidates.length + i] = v)));
  return out;
}

const region = { x: 0, y: 0, side: 288 }; // model input pixels are frame pixels

/** One pose-model candidate: a box, one class score set high, and its keypoint. */
function pose(label: PointLabel, score: number, x: number, y: number, opts: { w?: number; visibility?: number; also?: [PointLabel, number] } = {}) {
  const w = opts.w ?? 20;
  const scores = POINT_LABELS.map((l) => (l === label ? score : l === opts.also?.[0] ? opts.also[1] : 0));
  return [x, y, w, w, ...scores, x + 1, y - 1, opts.visibility ?? 1];
}

describe("decodeCubeBox", () => {
  it("keeps the most confident cube box, in frame pixels", () => {
    const out = tensor([
      [320, 320, 100, 80, 0.4],
      [160, 320, 200, 100, 0.875],
      [480, 160, 50, 50, 0.6],
    ]);
    const square = { x: 0, y: -80, side: 640 }; // a 640x480 frame seen at 640 px
    expect(decodeCubeBox(out, square, 640)).toEqual({ x: 160, y: 240, width: 200, height: 100, score: 0.875 });
  });

  it("finds no cube when every candidate is below the threshold", () => {
    expect(decodeCubeBox(tensor([[320, 320, 100, 80, 0.1]]), { x: 0, y: 0, side: 640 }, 640)).toBeNull();
  });
});

describe("cropAround", () => {
  it("is a square on the cube's center, its longer side plus a margin on each side", () => {
    const crop = cropAround({ x: 200, y: 100, width: 100, height: 60, score: 1 });
    expect(crop.side).toBeCloseTo(140);
    expect(crop.x).toBeCloseTo(130);
    expect(crop.y).toBeCloseTo(30);
  });
});

describe("decodePoints", () => {
  it("turns each confident candidate into a labelled point at its keypoint", () => {
    const out = tensor([pose("red", 0.75, 50, 60), pose("corner", 0.5, 100, 20, { visibility: 0.125 })]);
    expect(decodePoints(out, region, 288)).toEqual([
      { label: "red", x: 51, y: 59, score: 0.75, visibility: 1 },
      { label: "corner", x: 101, y: 19, score: 0.5, visibility: 0.125 },
    ]);
  });

  it("labels a candidate with its most confident class", () => {
    const out = tensor([pose("blue", 0.7, 50, 60, { also: ["green", 0.6] })]);
    expect(decodePoints(out, region, 288).map((p) => p.label)).toEqual(["blue"]);
  });

  it("drops candidates below the confidence threshold", () => {
    const out = tensor([pose("white", 0.2, 50, 60), pose("corner-edge", 0.3, 80, 60)]);
    expect(decodePoints(out, region, 288).map((p) => p.label)).toEqual(["corner-edge"]);
  });

  it("removes overlapping candidates with the same label, keeping the most confident", () => {
    const out = tensor([pose("yellow", 0.75, 50, 60), pose("yellow", 0.9375, 52, 61), pose("yellow", 0.875, 150, 60)]);
    expect(decodePoints(out, region, 288).map((p) => [p.x, p.score])).toEqual([
      [53, 0.9375],
      [151, 0.875],
    ]);
  });

  it("keeps overlapping candidates with different labels, as a sticker sits inside its corner's box", () => {
    const out = tensor([pose("orange", 0.9, 50, 60), pose("corner", 0.9, 51, 60)]);
    expect(decodePoints(out, region, 288)).toHaveLength(2);
  });

  it("places points in the video frame, through the square the model saw", () => {
    const crop = { x: 100, y: 40, side: 144 }; // the model's 288 px input shows this 144 px square
    expect(decodePoints(tensor([pose("green", 0.9, 99, 101)]), crop, 288)[0]).toMatchObject({ x: 150, y: 90 });
  });
});
