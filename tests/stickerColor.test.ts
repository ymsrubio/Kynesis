import { describe, expect, it } from "vitest";
import { deltaE, rgbToLab, type Rgb } from "../src/calibration";
import { buildSighting, type Sighting, type StickerColor } from "../src/sighting";
import { medianRgb, readFaceColor, sampleAt, type Frame } from "../src/stickerColor";
import { paintFrame, render, type Camera } from "./sightingFixtures";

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

describe("readFaceColor", () => {
  const FRONT: Camera = { at: [0, 0, -12] };
  const WHITE: Rgb = [240, 240, 235];
  const SKY: Rgb = [120, 190, 230];
  const sighting = () => buildSighting(render(FRONT).points);
  /** The Sighting with every seen sticker of B named `name` by the model, as for a solved face. */
  const named = (s: Sighting, name: StickerColor): Sighting => ({
    faces: s.faces.map((f) => ({ ...f, stickers: f.stickers.map((st) => (st.seen ? { ...st, color: name } : st)) })),
  });
  /** Hides the B stickers at these indices, as a finger would. */
  const hide = (s: Sighting, hidden: number[]): Sighting => ({
    faces: s.faces.map((f) => ({
      ...f,
      stickers: f.stickers.map((st, i) => (hidden.includes(i) ? { row: st.row, col: st.col, x: st.x, y: st.y, seen: false } : st)),
    })),
  });
  const solvedWithLogo = paintFrame(FRONT, (st) => (st.row === 1 && st.col === 1 ? SKY : WHITE));

  it("learns a solved face's color from its outer stickers, so a logo on the center does not count", () => {
    const read = readFaceColor(named(sighting(), "white"), solvedWithLogo);
    expect(read.kind).toBe("solved");
    if (read.kind !== "solved") return;
    expect(deltaE(rgbToLab(read.rgb), rgbToLab(WHITE))).toBeLessThan(1);
    expect(read.name).toBe("white");
  });

  it("ignores a sticker or two misread by glare", () => {
    const glare = paintFrame(FRONT, (st) => (st.row === 0 && st.col === 0 ? [255, 255, 255] : st.row === 2 && st.col === 2 ? SKY : WHITE));
    const read = readFaceColor(sighting(), glare);
    expect(read.kind === "solved" && deltaE(rgbToLab(read.rgb), rgbToLab(WHITE))).toBeLessThan(1);
  });

  it("still reads a face with a few outer stickers hidden", () => {
    expect(readFaceColor(hide(sighting(), [0, 1, 2, 4]), solvedWithLogo).kind).toBe("solved");
  });

  it("reads nothing when too few outer stickers are seen, so a finger is never learned", () => {
    expect(readFaceColor(hide(sighting(), [0, 1, 2, 3, 5]), solvedWithLogo)).toEqual({ kind: "none" });
  });

  it("says the face is mixed when its outer stickers do not share one color", () => {
    const scene = render(FRONT); // the fixture's faces are scrambled: no color on more than two outer stickers
    const scrambled = paintFrame(FRONT, (st) => ({ white: WHITE, yellow: [250, 210, 20], orange: [250, 90, 10], red: [190, 30, 50], blue: [10, 80, 180], green: [10, 150, 90] } as const)[st.color] as Rgb);
    expect(readFaceColor(buildSighting(scene.points), scrambled)).toEqual({ kind: "mixed" });
  });

  it("says the face is too dark rather than mixed when its stickers are dimly lit", () => {
    const noisyDark = paintFrame(FRONT, (st) => (st.row === 0 ? [25, 20, 18] : st.col === 0 ? [12, 30, 15] : [30, 10, 40]));
    expect(readFaceColor(sighting(), noisyDark)).toEqual({ kind: "dark" });
  });

  it("reads nothing when no face is toward the camera", () => {
    expect(readFaceColor({ faces: [] }, solvedWithLogo)).toEqual({ kind: "none" });
  });
});
