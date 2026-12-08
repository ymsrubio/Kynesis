import { describe, expect, it } from "vitest";
import { inFrame, rgbaToTensor, wholeFrame } from "../src/frameTensor";

describe("wholeFrame", () => {
  it("is the square around a wide frame, reaching above and below it equally", () => {
    expect(wholeFrame(1280, 720)).toEqual({ x: 0, y: -280, side: 1280 });
  });

  it("is the square around a tall frame, reaching left and right of it equally", () => {
    expect(wholeFrame(720, 1440)).toEqual({ x: -360, y: 0, side: 1440 });
  });
});

describe("inFrame", () => {
  it("maps a point in a model's input back to the video frame", () => {
    const region = { x: 100, y: 50, side: 200 }; // a 200 px square seen by a 400 px model input
    expect(inFrame(region, 400, 0, 0)).toEqual({ x: 100, y: 50 });
    expect(inFrame(region, 400, 400, 200)).toEqual({ x: 300, y: 150 });
  });
});

describe("rgbaToTensor", () => {
  it("splits RGBA pixels into red, green and blue planes scaled to 0..1, dropping alpha", () => {
    const rgba = new Uint8ClampedArray([255, 0, 51, 9, 0, 102, 255, 9]); // two pixels
    expect(rgbaToTensor(rgba)).toEqual(new Float32Array([1, 0, 0, 0.4, 0.2, 1]));
  });
});
