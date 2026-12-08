import { describe, expect, it } from "vitest";
import { applyMove, applyMoves, FACE_TURNS, FACES, inverseOf, solvedCube, stickerIndex, STICKER_COUNT, type CubeState } from "../src/cube";
import { COLOR_CLASSES } from "../src/calibration";
import { scrambled } from "./cubeFixtures";

describe("cube state", () => {
  it("has 54 stickers, nine per face, each face one color when solved", () => {
    const cube = solvedCube();
    expect(cube).toHaveLength(STICKER_COUNT);
    expect(STICKER_COUNT).toBe(54);
    FACES.forEach((face, f) => {
      for (let i = 0; i < 9; i++) expect(cube[stickerIndex(face, Math.floor(i / 3), i % 3)]).toBe(COLOR_CLASSES[f]);
    });
  });
});

describe("applyMove", () => {
  const starts: [string, CubeState][] = [["solved", solvedCube()], ["scrambled", scrambled(1)], ["scrambled again", scrambled(2)]];

  it("names all 18 face turns", () => {
    expect([...FACE_TURNS].sort()).toEqual(
      ["U", "D", "L", "R", "F", "B"].flatMap((f) => [f, `${f}'`, `${f}2`]).sort(),
    );
  });

  it.each(starts)("undoes every face turn with its inverse (%s)", (_, start) => {
    for (const move of FACE_TURNS) expect(applyMove(applyMove(start, move), inverseOf(move))).toEqual(start);
  });

  it.each(starts)("returns to the start after four quarter turns or two half turns (%s)", (_, start) => {
    for (const move of FACE_TURNS) {
      const times = move.endsWith("2") ? 2 : 4;
      expect(applyMoves(start, Array(times).fill(move))).toEqual(start);
      expect(applyMove(start, move)).not.toEqual(start);
    }
  });

  it("makes a half turn the same as two quarter turns", () => {
    const start = scrambled(3);
    for (const face of FACES) expect(applyMove(start, `${face}2`)).toEqual(applyMoves(start, [face, face]));
  });

  it("returns the sexy move to the start after six repetitions", () => {
    const sexy = ["R", "U", "R'", "U'"] as const;
    expect(applyMoves(solvedCube(), Array(6).fill(sexy).flat())).toEqual(solvedCube());
    expect(applyMoves(solvedCube(), Array(5).fill(sexy).flat())).not.toEqual(solvedCube());
  });

  it("moves the right stickers for R on a solved cube", () => {
    // R clockwise, seen from the cuber's right: F's right column goes up to U, U's goes to B, B's to D, D's to F.
    const cube = applyMove(solvedCube(), "R");
    const [u, , f, d, , b] = COLOR_CLASSES;
    for (const row of [0, 1, 2]) {
      expect(cube[stickerIndex("U", row, 2)]).toBe(f);
      expect(cube[stickerIndex("F", row, 2)]).toBe(d);
      expect(cube[stickerIndex("D", row, 2)]).toBe(b);
      expect(cube[stickerIndex("B", row, 0)]).toBe(u); // B is seen from behind, so the cuber's R side is B's left column
      expect(cube[stickerIndex("U", row, 0)]).toBe(u);
    }
  });

  it("moves the right stickers for U on a solved cube", () => {
    // U clockwise, seen from above: F's top row goes to L, L's to B, B's to R, R's to F.
    const cube = applyMove(solvedCube(), "U");
    const [, r, f, , l, b] = COLOR_CLASSES;
    for (const col of [0, 1, 2]) {
      expect(cube[stickerIndex("L", 0, col)]).toBe(f);
      expect(cube[stickerIndex("B", 0, col)]).toBe(l);
      expect(cube[stickerIndex("R", 0, col)]).toBe(b);
      expect(cube[stickerIndex("F", 0, col)]).toBe(r);
    }
  });
});
