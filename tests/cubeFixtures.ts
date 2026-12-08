import { applyMoves, FACE_TURNS, solvedCube, type CubeState } from "../src/cube";

/** A repeatable scrambled cube: 30 face turns chosen by a seeded generator. */
export function scrambled(seed: number): CubeState {
  let s = seed;
  const next = () => (s = (s * 1103515245 + 12345) % 2 ** 31);
  return applyMoves(solvedCube(), Array.from({ length: 30 }, () => FACE_TURNS[next() % FACE_TURNS.length]));
}
