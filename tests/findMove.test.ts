import { describe, expect, it } from "vitest";
import { applyMove, applyMoves, FACE_TURNS, FACES, solvedCube, stickerIndex, STICKER_COUNT, type CubeState, type FaceTurn } from "../src/cube";
import { CAMERA_VIEW, findMove, findTwoMoves, lookAlikes, observe, type Finding, type Observation } from "../src/findMove";
import { scrambled } from "./cubeFixtures";

const cameraView = (cube: CubeState) => observe(cube, CAMERA_VIEW);
const starts = [solvedCube(), ...Array.from({ length: 40 }, (_, i) => scrambled(i + 1))];

/** The finding is right or honestly unsure: never a wrong move, never "still" or "unexplained" when a turn happened. */
function expectNoWrongGuess(found: Finding, move: FaceTurn) {
  if (found.kind === "ambiguous") expect(found.candidates).toContain(move);
  else expect(found).toEqual({ kind: "move", move });
}

describe("findMove", () => {
  it("reports no move for a held-still cube, remembering the whole cube", () => {
    for (const cube of starts) expect(findMove(observe(cube), cameraView(cube))).toEqual({ kind: "still" });
  });

  it("says ambiguous, not still, when a turn could have left every visible sticker unchanged", () => {
    // F never touches the B face, so with only B in view, F looks exactly like holding still.
    const cube = scrambled(7);
    const found = findMove(observe(cube, ["B"]), observe(applyMove(cube, "F"), ["B"]));
    expect(found).toMatchObject({ kind: "ambiguous", candidates: expect.arrayContaining(["still", "F"]) });
  });

  it("can't call a held-still cube still from two camera frames alone", () => {
    // D and F turns change only stickers that arrive from faces the camera never saw.
    for (const cube of starts) {
      const found = findMove(cameraView(cube), cameraView(cube));
      expect(found).toMatchObject({ kind: "ambiguous", candidates: expect.arrayContaining(["still", "D", "F"]) });
    }
  });

  it("finds every face turn on a fully visible cube", () => {
    for (const cube of starts.slice(0, 5))
      for (const move of FACE_TURNS)
        expect(findMove(observe(cube), observe(applyMove(cube, move)))).toEqual({ kind: "move", move });
  });

  it("reports unexplained when no single face turn explains the change", () => {
    const cube = scrambled(5);
    expect(findMove(observe(cube), observe(applyMove(applyMove(cube, "R"), "U")))).toEqual({ kind: "unexplained" });
  });

  it("lists every possibility when no sticker is seen in both frames", () => {
    const nothing: Observation = Array(STICKER_COUNT).fill(null);
    const found = findMove(nothing, cameraView(scrambled(6)));
    expect(found).toEqual({ kind: "ambiguous", candidates: ["still", ...FACE_TURNS] });
  });

  describe("remembering the whole cube, seeing only U and B after the turn", () => {
    it("tells all 18 face turns apart in principle", () => {
      expect(CAMERA_VIEW).toEqual(["U", "B"]);
      expect(lookAlikes(FACES, CAMERA_VIEW)).toEqual({});
    });

    it("names every face turn on a solved cube", () => {
      const cube = solvedCube();
      for (const move of FACE_TURNS) expect(findMove(observe(cube), cameraView(applyMove(cube, move)))).toEqual({ kind: "move", move });
    });

    it("names the turn on scrambled cubes, or lists candidates that include it, never a wrong guess", () => {
      let named = 0;
      for (const cube of starts)
        for (const move of FACE_TURNS) {
          const found = findMove(observe(cube), cameraView(applyMove(cube, move)));
          expectNoWrongGuess(found, move);
          if (found.kind === "move") named++;
        }
      // Only a chance color match (a turn bringing in the same colors it replaced) leaves it unsure.
      expect(named / (starts.length * FACE_TURNS.length)).toBeGreaterThan(0.95);
    });

    it("never guesses when fingers hide stickers", () => {
      let s = 99;
      const rand = () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
      const hideSome = (o: Observation): Observation => o.map((c) => (c !== null && rand() < 0.3 ? null : c));
      for (const cube of starts.slice(0, 10))
        for (const move of FACE_TURNS) {
          const [before, after] = [observe(cube), hideSome(cameraView(applyMove(cube, move)))];
          const found = findMove(before, after);
          const changeSeen = after.some((c, j) => c !== null && c !== before[j]);
          if (changeSeen) expectNoWrongGuess(found, move);
          else expect(found).toMatchObject({ kind: "ambiguous", candidates: expect.arrayContaining(["still", move]) }); // every changed sticker was hidden
        }
    });
  });

  describe("comparing two camera frames only", () => {
    it("can't tell some turns apart: the stickers they bring into view come from faces the camera never saw", () => {
      expect(lookAlikes(CAMERA_VIEW, CAMERA_VIEW)).toEqual({
        // D only changes B's bottom row, with stickers from R, L or F: direction unknown.
        D: ["D2", "D'"], "D'": ["D2", "D"], D2: ["D", "D'"],
        // F only changes U's front row, with stickers from L, R or D: direction unknown.
        F: ["F2", "F'"], "F'": ["F2", "F"], F2: ["F", "F'"],
        // A quarter turn of R or L can't be ruled out as the half turn, whose stickers all come from unseen faces.
        R: ["R2"], "R'": ["R2"], L: ["L2"], "L'": ["L2"],
      });
    });

    it("lists the look-alikes instead of guessing", () => {
      const cube = scrambled(7);
      const found = findMove(cameraView(cube), cameraView(applyMove(cube, "D")));
      expect(found).toEqual({ kind: "ambiguous", candidates: expect.arrayContaining(["D", "D2", "D'"]) });
      if (found.kind === "ambiguous") expect(found.candidates).toHaveLength(3);
    });

    it("narrows the turn down to it and its look-alikes, and never guesses wrong", () => {
      const alike = lookAlikes(CAMERA_VIEW, CAMERA_VIEW);
      let asExpected = 0;
      for (const cube of starts)
        for (const move of FACE_TURNS) {
          const found = findMove(cameraView(cube), cameraView(applyMove(cube, move)));
          expectNoWrongGuess(found, move);
          const candidates = found.kind === "ambiguous" ? found.candidates : [move];
          if ([...candidates].sort().join() === [move, ...(alike[move] ?? [])].sort().join()) asExpected++;
        }
      // The rest are chance color matches that add another candidate.
      expect(asExpected / (starts.length * FACE_TURNS.length)).toBeGreaterThan(0.95);
    });
  });
});

describe("observe", () => {
  it("shows the named faces and hides the rest", () => {
    const cube = scrambled(4);
    const seen = observe(cube, ["U", "B"]);
    expect(seen).toHaveLength(STICKER_COUNT);
    for (const face of FACES)
      for (let i = 0; i < 9; i++) {
        const at = stickerIndex(face, Math.floor(i / 3), i % 3);
        expect(seen[at]).toBe(face === "U" || face === "B" ? cube[at] : null);
      }
  });
});

describe("findTwoMoves", () => {
  const pairs = FACE_TURNS.flatMap((a) => FACE_TURNS.filter((b) => b[0] !== a[0]).map((b): [FaceTurn, FaceTurn] => [a, b]));

  it("finds two quick turns in a row, or says it can't tell, never naming the wrong pair", () => {
    let found = 0;
    for (const cube of starts.slice(0, 6))
      for (const [a, b] of pairs) {
        const real = applyMoves(cube, [a, b]);
        const result = findTwoMoves(observe(cube), cameraView(real));
        if (result.kind === "moves") {
          found++;
          // Turns of opposite faces can't be put in order (U D = D U), but they leave the same cube.
          expect(applyMoves(cube, result.moves)).toEqual(real);
        } else expect(result.kind).toBe("ambiguous");
      }
    expect(found / (6 * pairs.length)).toBeGreaterThan(0.6);
  });

  it("finds the pair on a solved cube too", () => {
    expect(findTwoMoves(observe(solvedCube()), cameraView(applyMoves(solvedCube(), ["R", "U"])))).toEqual({ kind: "moves", moves: ["R", "U"] });
  });

  it("is unexplained when no two turns fit", () => {
    const cube = scrambled(3);
    expect(findTwoMoves(observe(cube), cameraView(applyMoves(cube, ["R", "U", "R'", "U'"])))).toEqual({ kind: "unexplained" });
  });
});
