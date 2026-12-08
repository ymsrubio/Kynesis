import { describe, expect, it } from "vitest";
import type { Rgb } from "../src/calibration";
import { buildSighting, type Sighting } from "../src/sighting";
import { centerSpot, medianRgb, sampleAt, type Frame } from "../src/stickerColor";
import { render, type Camera } from "./sightingFixtures";

const px = (r: number, g: number, b: number) => [r, g, b, 255];

/** A frame of one wall color with a square of another color, side `side`, centered at (cx, cy). */
function frame(wall: Rgb, square: Rgb, cx: number, cy: number, side: number, w = 64, h = 48): Frame {
  const data: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = Math.abs(x + 0.5 - cx) <= side / 2 && Math.abs(y + 0.5 - cy) <= side / 2;
      data.push(...px(...(inside ? square : wall)));
    }
  }
  return { data, width: w, height: h };
}

describe("medianRgb", () => {
  it("ignores a minority of outlier pixels", () => {
    const data = [...px(10, 20, 30), ...px(10, 20, 30), ...px(11, 21, 31), ...px(255, 255, 255)];
    expect(medianRgb(data)).toEqual([11, 21, 31]);
  });
});

describe("sampleAt", () => {
  it("reads the color of the patch around a point, not what lies around it", () => {
    const f = frame([90, 90, 90], [0, 158, 96], 30, 20, 12);
    expect(sampleAt(f, 30, 20, 4)).toEqual([0, 158, 96]);
  });

  it("keeps the patch's color when a few pixels at its edge are something else", () => {
    const f = frame([90, 90, 90], [196, 30, 58], 30, 20, 8);
    expect(sampleAt(f, 31, 20, 4)).toEqual([196, 30, 58]);
  });

  it("reads only the part of the patch inside the frame", () => {
    const f = frame([90, 90, 90], [255, 213, 0], 2, 2, 8);
    expect(sampleAt(f, 1, 1, 3)).toEqual([255, 213, 0]);
  });

  it("has nothing to read outside the frame", () => {
    const f = frame([90, 90, 90], [255, 213, 0], 2, 2, 8);
    expect(sampleAt(f, -20, 10, 3)).toBeNull();
  });
});

describe("centerSpot", () => {
  const FRONT: Camera = { at: [0, 0, -12] };
  const ABOVE_LEFT: Camera = { at: [5, 6, -10] };
  const bCenter = (s: Sighting) => s.faces.find((f) => f.face === "B")!.stickers[4];

  it("is the center sticker of the face toward the camera, well inside the sticker", () => {
    const sighting = buildSighting(render(FRONT).points);
    const spot = centerSpot(sighting)!;
    const b = sighting.faces[0];
    const cell = Math.hypot(b.stickers[5].x - b.stickers[4].x, b.stickers[5].y - b.stickers[4].y);
    expect(spot.x).toBeCloseTo(bCenter(sighting).x, 5);
    expect(spot.y).toBeCloseTo(bCenter(sighting).y, 5);
    expect(spot.radius).toBeGreaterThan(cell * 0.15);
    expect(spot.radius).toBeLessThan(cell * 0.35);
  });

  it("ignores the other faces in view", () => {
    const sighting = buildSighting(render(ABOVE_LEFT).points);
    expect(sighting.faces.length).toBeGreaterThan(1);
    expect(centerSpot(sighting)).toMatchObject({ x: bCenter(sighting).x, y: bCenter(sighting).y });
  });

  it("is missing when no face is in view", () => {
    expect(centerSpot({ faces: [] })).toBeNull();
  });

  it("is missing when the center sticker is hidden", () => {
    const b = buildSighting(render(FRONT).points).faces[0];
    const hidden: Sighting = {
      faces: [{ ...b, stickers: b.stickers.map((s, i) => (i === 4 ? { row: s.row, col: s.col, x: s.x, y: s.y, seen: false } : s)) }],
    };
    expect(centerSpot(hidden)).toBeNull();
  });
});
