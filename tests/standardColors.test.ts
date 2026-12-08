import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { FACES, type Face } from "../src/cube";
import type { StickerColor } from "../src/sighting";
import { CLASS_COLORS, classOf, standardCube } from "../src/standardColors";

const faceColors = (cube: readonly ColorClass[]) =>
  Object.fromEntries(FACES.map((f, i) => [f, CLASS_COLORS[cube[i * 9]]])) as Record<Face, StickerColor>;

describe("color classes", () => {
  it("each stand for one standard color, always the same one", () => {
    expect(CLASS_COLORS).toEqual(["white", "yellow", "green", "blue", "red", "orange"]);
    CLASS_COLORS.forEach((name, cls) => expect(classOf(name)).toBe(cls));
  });
});

describe("standardCube", () => {
  it("lays out the standard color scheme from the top face and the face toward the camera", () => {
    // White up, green toward the cuber (F), so blue is toward the camera (B), red on the cuber's R.
    const cube = standardCube(classOf("white"), classOf("blue"))!;
    expect(faceColors(cube)).toEqual({ U: "white", F: "green", R: "red", D: "yellow", L: "orange", B: "blue" });
    for (let f = 0; f < 6; f++) expect(new Set(cube.slice(f * 9, f * 9 + 9)).size).toBe(1);
  });

  it("works whichever way the cube is held", () => {
    expect(faceColors(standardCube(classOf("white"), classOf("green"))!)).toEqual({
      U: "white", F: "blue", R: "orange", D: "yellow", L: "red", B: "green",
    });
    expect(faceColors(standardCube(classOf("red"), classOf("yellow"))!)).toMatchObject({ U: "red", D: "orange", B: "yellow", F: "white" });
  });

  it("has an answer for every pair of neighboring colors, and none for opposite or equal ones", () => {
    const opposite: Record<string, string> = { white: "yellow", yellow: "white", red: "orange", orange: "red", blue: "green", green: "blue" };
    for (const top of CLASS_COLORS)
      for (const front of CLASS_COLORS) {
        const cube = standardCube(classOf(top), classOf(front));
        if (top === front || opposite[top] === front) expect(cube).toBeNull();
        else expect(faceColors(cube!)).toMatchObject({ U: top, B: front, D: opposite[top], F: opposite[front] });
      }
  });
});
