import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { FACES, type Face } from "../src/cube";
import type { StickerColor } from "../src/sighting";
import { hasStandardColors, standardCube } from "../src/standardColors";

/** The generated clip's calibration order: class 0 is white, 1 green, and so on. */
const NAMES: StickerColor[] = ["white", "green", "red", "blue", "orange", "yellow"];
const cls = (name: StickerColor) => NAMES.indexOf(name) as ColorClass;
const faceColors = (cube: readonly ColorClass[]) =>
  Object.fromEntries(FACES.map((f, i) => [f, NAMES[cube[i * 9]]])) as Record<Face, StickerColor>;

describe("standardCube", () => {
  it("lays out the standard color scheme from the top face and the face toward the camera", () => {
    // White up, green toward the cuber (F), so blue is toward the camera (B), red on the cuber's R.
    const cube = standardCube(NAMES, cls("white"), cls("blue"))!;
    expect(faceColors(cube)).toEqual({ U: "white", F: "green", R: "red", D: "yellow", L: "orange", B: "blue" });
    for (let f = 0; f < 6; f++) expect(new Set(cube.slice(f * 9, f * 9 + 9)).size).toBe(1);
  });

  it("works whichever way the cube is held and whatever order the colors were calibrated in", () => {
    const shuffled: StickerColor[] = ["red", "yellow", "blue", "orange", "white", "green"];
    const cube = standardCube(shuffled, shuffled.indexOf("white") as ColorClass, shuffled.indexOf("green") as ColorClass)!;
    const named = Object.fromEntries(FACES.map((f, i) => [f, shuffled[cube[i * 9]]]));
    expect(named).toEqual({ U: "white", F: "blue", R: "orange", D: "yellow", L: "red", B: "green" });

    const red = standardCube(NAMES, cls("red"), cls("yellow"))!;
    expect(faceColors(red)).toMatchObject({ U: "red", D: "orange", B: "yellow", F: "white" });
  });

  it("has an answer for every pair of neighboring colors, and none for opposite or equal ones", () => {
    const opposite: Record<string, string> = { white: "yellow", yellow: "white", red: "orange", orange: "red", blue: "green", green: "blue" };
    for (const top of NAMES)
      for (const front of NAMES) {
        const cube = standardCube(NAMES, cls(top), cls(front));
        if (top === front || opposite[top] === front) expect(cube).toBeNull();
        else expect(faceColors(cube!)).toMatchObject({ U: top, B: front, D: opposite[top], F: opposite[front] });
      }
  });

  it("refuses a calibration whose colors are not the six standard ones", () => {
    const twoReds: (StickerColor | null)[] = ["white", "green", "red", "blue", "red", "yellow"];
    const unnamed: (StickerColor | null)[] = ["white", "green", null, "blue", "orange", "yellow"];
    for (const names of [twoReds, unnamed]) {
      expect(hasStandardColors(names)).toBe(false);
      expect(standardCube(names, 0, 1)).toBeNull();
    }
    expect(hasStandardColors(NAMES)).toBe(true);
  });
});
