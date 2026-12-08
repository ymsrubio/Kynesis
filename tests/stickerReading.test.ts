import { describe, expect, it } from "vitest";
import { rgbToLab, type Calibration, type Rgb } from "../src/calibration";
import type { LearnedColors } from "../src/calibrationStore";
import { stickerIndex, STICKER_COUNT } from "../src/cube";
import { buildSighting, type Sighting, type StickerColor } from "../src/sighting";
import type { Frame } from "../src/stickerColor";
import { readStickers, toObservation } from "../src/stickerReading";
import { paintFrame, render, type Camera, type Color, type Scene } from "./sightingFixtures";

const RGB: Record<Color, Rgb> = {
  white: [240, 240, 235],
  yellow: [250, 210, 20],
  orange: [250, 90, 10],
  red: [190, 30, 50],
  blue: [10, 80, 180],
  green: [10, 150, 90],
};
/** Learned in this order, so class 0 is white, 1 yellow and so on. */
const ORDER: StickerColor[] = ["white", "yellow", "orange", "red", "blue", "green"];
const LEARNED: LearnedColors = {
  colors: ORDER.map((c) => rgbToLab(RGB[c])) as unknown as Calibration,
  names: ORDER,
};
const FRONT: Camera = { at: [0, 0, -12] };
const ABOVE_LEFT: Camera = { at: [5, 6, -10] };

/** Each read sticker as face/row/col -> its color name through the learned classes, or "hidden". */
const named = (sighting: Sighting, frame: Frame) =>
  Object.fromEntries(
    readStickers(sighting, frame, LEARNED).faces.flatMap((f) =>
      f.stickers.map((s) => [`${f.face}${s.row}${s.col}`, s.seen ? ORDER[s.color] : "hidden"]),
    ),
  );
const truth = (scene: Scene, faces: string) =>
  Object.fromEntries(scene.stickers.filter((s) => faces.includes(s.face)).map((s) => [`${s.face}${s.row}${s.col}`, s.color]));

describe("readStickers", () => {
  it("matches every sticker of a face to the calibrated color it shows", () => {
    const scene = render(FRONT);
    expect(named(buildSighting(scene.points), paintFrame(FRONT, (s) => RGB[s.color]))).toEqual(truth(scene, "B"));
  });

  it("reads every face in view, each in its own orientation", () => {
    const scene = render(ABOVE_LEFT);
    const sighting = buildSighting(scene.points);
    expect(named(sighting, paintFrame(ABOVE_LEFT, (s) => RGB[s.color]))).toEqual(truth(scene, sighting.faces.map((f) => f.face).join("")));
  });

  it("reads the colors in the frame, not the model's, so the cube can change between model runs", () => {
    const scene = render(FRONT);
    const sighting = buildSighting(scene.points);
    const turned = paintFrame(FRONT, () => RGB.blue); // the frame now shows blue everywhere; the model has not run again
    expect(Object.values(named(sighting, turned))).toEqual(Array(9).fill("blue"));
  });

  it("keeps a hidden sticker hidden, never giving it a color", () => {
    const scene = render(FRONT);
    const sighting = buildSighting(scene.points);
    const b = sighting.faces[0];
    const covered: Sighting = {
      faces: [{ ...b, stickers: b.stickers.map((s, i) => (i === 0 ? { row: s.row, col: s.col, x: s.x, y: s.y, seen: false } : s)) }],
    };
    const read = named(covered, paintFrame(FRONT, (s) => RGB[s.color]));
    expect(read.B00).toBe("hidden");
    expect(Object.values(read).filter((c) => c === "hidden")).toHaveLength(1);
  });

  it("agrees with the model where the model named the color the calibration learned", () => {
    const scene = render(FRONT);
    const read = readStickers(buildSighting(scene.points), paintFrame(FRONT, (s) => RGB[s.color]), LEARNED);
    expect(read.faces[0].stickers.every((s) => s.seen && s.agrees)).toBe(true);
  });

  it("flags a sticker where the calibrated color and the model's name disagree", () => {
    const scene = render(FRONT);
    const sighting = buildSighting(scene.points);
    // The frame shows the top-left sticker orange; the model, on its last run, called it something else.
    const frame = paintFrame(FRONT, (s) => (s.row === 0 && s.col === 0 ? RGB.orange : RGB[s.color]));
    const truthTopLeft = scene.stickers.find((s) => s.face === "B" && s.row === 0 && s.col === 0)!.color;
    const s = readStickers(sighting, frame, LEARNED).faces[0].stickers[0];
    expect(s.seen && ORDER[s.color]).toBe("orange");
    expect(s.seen && s.agrees).toBe(truthTopLeft === "orange");
  });

  it("treats a sticker outside the frame as hidden", () => {
    const scene = render(FRONT);
    const sighting = buildSighting(scene.points);
    const tiny: Frame = { data: new Uint8ClampedArray(4 * 4 * 4), width: 4, height: 4 };
    expect(readStickers(sighting, tiny, LEARNED).faces[0].stickers.every((s) => !s.seen)).toBe(true);
  });
});

describe("toObservation", () => {
  it("puts each read outer sticker at its cube.ts index and leaves every other one null, centers included", () => {
    const scene = render(ABOVE_LEFT);
    const sighting = buildSighting(scene.points);
    const obs = toObservation(readStickers(sighting, paintFrame(ABOVE_LEFT, (s) => RGB[s.color]), LEARNED));
    expect(obs).toHaveLength(STICKER_COUNT);
    const inView = new Set<number>();
    for (const s of scene.stickers) {
      if (!sighting.faces.some((f) => f.face === s.face)) continue;
      if (s.row === 1 && s.col === 1) continue;
      const i = stickerIndex(s.face, s.row, s.col);
      inView.add(i);
      expect(ORDER[obs[i]!]).toBe(s.color);
    }
    obs.forEach((c, i) => inView.has(i) || expect(c).toBeNull());
  });

  it("leaves hidden stickers null", () => {
    const scene = render(FRONT);
    const b = buildSighting(scene.points).faces[0];
    const covered: Sighting = { faces: [{ ...b, stickers: b.stickers.map((s) => ({ row: s.row, col: s.col, x: s.x, y: s.y, seen: false })) }] };
    expect(toObservation(readStickers(covered, paintFrame(FRONT, (s) => RGB[s.color]), LEARNED)).every((c) => c === null)).toBe(true);
  });
});
