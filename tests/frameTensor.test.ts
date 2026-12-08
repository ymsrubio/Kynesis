import { describe, expect, it } from "vitest";
import { letterbox, rgbaToTensor } from "../src/frameTensor";

describe("letterbox", () => {
  it("fits a wide frame into the square, centred top to bottom", () => {
    expect(letterbox(1280, 720, 640)).toEqual({ scale: 0.5, x: 0, y: 140, width: 640, height: 360 });
  });

  it("fits a tall frame into the square, centred left to right", () => {
    expect(letterbox(720, 1440, 288)).toEqual({ scale: 0.2, x: 72, y: 0, width: 144, height: 288 });
  });
});

describe("rgbaToTensor", () => {
  it("splits RGBA pixels into red, green and blue planes scaled to 0..1, dropping alpha", () => {
    const rgba = new Uint8ClampedArray([255, 0, 51, 9, 0, 102, 255, 9]); // two pixels
    expect(rgbaToTensor(rgba)).toEqual(new Float32Array([1, 0, 0, 0.4, 0.2, 1]));
  });
});
