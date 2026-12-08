import { COLOR_CLASSES, type ColorClass } from "./calibration";

/**
 * The faces, named by where they sit in the cuber's current view, in the standard sticker order.
 * Each face's nine stickers are numbered row by row, as you see the face when looking straight at it:
 * U with B at the top, D with F at the top, and the four side faces with U at the top. So B, seen
 * from behind, has the cuber's R on its left, exactly as the camera sees it.
 */
export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];
export const STICKER_COUNT = 54;

/** Every sticker's color class, indexed by `stickerIndex`. Colors are color classes; standardColors.ts says which standard color each stands for. */
export type CubeState = readonly ColorClass[];

export function stickerIndex(face: Face, row: number, col: number): number {
  return FACES.indexOf(face) * 9 + row * 3 + col;
}

/** A solved cube: each face one color class, in `FACES` order. Which class is which face is arbitrary. */
export function solvedCube(): CubeState {
  return FACES.flatMap((_, f) => Array<ColorClass>(9).fill(COLOR_CLASSES[f]));
}

// Geometry. x points to the cuber's R, y to U, z to F. A sticker is its piece's position (-1, 0 or 1
// on each axis) plus the direction its face points.
type Vec = readonly [number, number, number];
const NORMALS: Record<Face, Vec> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const PLACE: Record<Face, (row: number, col: number) => Vec> = {
  U: (r, c) => [c - 1, 1, r - 1],
  R: (r, c) => [1, 1 - r, 1 - c],
  F: (r, c) => [c - 1, 1 - r, 1],
  D: (r, c) => [c - 1, -1, 1 - r],
  L: (r, c) => [-1, 1 - r, c - 1],
  B: (r, c) => [1 - c, 1 - r, -1],
};
const STICKERS = FACES.flatMap((face) =>
  Array.from({ length: 9 }, (_, i) => ({ at: PLACE[face](Math.floor(i / 3), i % 3), facing: NORMALS[face] })),
);
const key = (at: Vec, facing: Vec) => `${at}|${facing}`;
const INDEX_OF = new Map(STICKERS.map((s, i) => [key(s.at, s.facing), i]));

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A quarter turn clockwise, looking at the tip of `axis`: v' = a(a·v) - a×v. */
const quarter = (a: Vec, v: Vec): Vec => {
  const d = dot(a, v);
  return [a[0] * d - (a[1] * v[2] - a[2] * v[1]), a[1] * d - (a[2] * v[0] - a[0] * v[2]), a[2] * d - (a[0] * v[1] - a[1] * v[0])];
};

/**
 * One layer turn as data: the stickers whose depth along `axis` is in `depths` turn a quarter
 * clockwise, as seen looking at the face `axis` points to. A Face turn is depth 1. Later moves are
 * more rows here, not more code: a Slice move is depth 0 (M turns like L, so its axis is L's), a Wide
 * move depths 0 and 1, a Rotation all three.
 */
interface LayerTurn { readonly axis: Vec; readonly depths: readonly number[] }
const LAYER_TURNS = {
  U: { axis: NORMALS.U, depths: [1] },
  D: { axis: NORMALS.D, depths: [1] },
  L: { axis: NORMALS.L, depths: [1] },
  R: { axis: NORMALS.R, depths: [1] },
  F: { axis: NORMALS.F, depths: [1] },
  B: { axis: NORMALS.B, depths: [1] },
} as const satisfies Record<string, LayerTurn>;
type Layer = keyof typeof LAYER_TURNS;

const SUFFIXES = { "": 1, "2": 2, "'": 3 } as const;
type Suffix = keyof typeof SUFFIXES;
export type FaceTurn = `${Layer}${Suffix}`;
export const FACE_TURNS: readonly FaceTurn[] = (Object.keys(LAYER_TURNS) as Layer[]).flatMap((layer) =>
  (Object.keys(SUFFIXES) as Suffix[]).map((suffix): FaceTurn => `${layer}${suffix}`),
);

/** `to[i]` is where the sticker at position i ends up. */
type Permutation = readonly number[];

function quarterTurn({ axis, depths }: LayerTurn): Permutation {
  return STICKERS.map(({ at, facing }, i) =>
    depths.includes(dot(axis, at)) ? INDEX_OF.get(key(quarter(axis, at), quarter(axis, facing)))! : i,
  );
}
const repeat = (p: Permutation, times: number): Permutation =>
  times === 1 ? p : repeat(p, times - 1).map((i) => p[i]);

const PERMUTATIONS = new Map<FaceTurn, Permutation>(
  FACE_TURNS.map((move) => [move, repeat(quarterTurn(LAYER_TURNS[move[0] as Layer]), SUFFIXES[move.slice(1) as Suffix])]),
);

/** For each position after the move, the position its sticker came from. */
export function sourcesOf(move: FaceTurn): readonly number[] {
  const to = PERMUTATIONS.get(move)!;
  const from = Array<number>(STICKER_COUNT);
  to.forEach((j, i) => (from[j] = i));
  return from;
}

export function applyMove(cube: CubeState, move: FaceTurn): CubeState {
  return sourcesOf(move).map((i) => cube[i]);
}

export function applyMoves(cube: CubeState, moves: readonly FaceTurn[]): CubeState {
  return moves.reduce(applyMove, cube);
}

export function inverseOf(move: FaceTurn): FaceTurn {
  const [layer, suffix] = [move[0], move.slice(1)];
  return `${layer}${suffix === "" ? "'" : suffix === "'" ? "" : "2"}` as FaceTurn;
}
