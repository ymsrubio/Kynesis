import type { ColorClass } from "./calibration";
import { FACE_TURNS, FACES, sourcesOf, STICKER_COUNT, type CubeState, type Face, type FaceTurn } from "./cube";

/**
 * What one frame showed of the cube: a color class for each of the 54 stickers (indexed by
 * `stickerIndex`), or null where the sticker was hidden or out of view. A Sighting reduces to this
 * once its colors are matched to Calibration.
 */
export type Observation = readonly (ColorClass | null)[];

/** The faces the camera usually sees: it faces the cuber, so it sees the cuber's U and B. */
export const CAMERA_VIEW: readonly Face[] = ["U", "B"];

/** One possible explanation of a change: a Face turn, or the cube held still. */
export type Explanation = FaceTurn | "still";

export type Finding =
  /** No sticker seen in both frames changed. */
  | { readonly kind: "still" }
  | { readonly kind: "move"; readonly move: FaceTurn }
  /** More than one explanation fits what was visible. Never narrowed to a guess. */
  | { readonly kind: "ambiguous"; readonly candidates: readonly Explanation[] }
  /** No single Face turn fits: two moves happened, or a color was misread. */
  | { readonly kind: "unexplained" };

const IDENTITY = Array.from({ length: STICKER_COUNT }, (_, i) => i);
const EXPLANATIONS: readonly [Explanation, readonly number[]][] = [
  ["still", IDENTITY],
  ...FACE_TURNS.map((move): [Explanation, readonly number[]] => [move, sourcesOf(move)]),
];

/**
 * Which single Face turn turns `before` into `after`. An explanation fits when every sticker seen in
 * `after` matches the sticker it came from, wherever that one was also seen in `before`. If stickers
 * were seen in both frames and none changed, the cube was held still. Otherwise it answers only when
 * exactly one explanation fits.
 *
 * `before` is best the whole cube as Kynesis remembers it, not just the last frame: a sticker that
 * turns into view comes from a face the camera can't see, and only a remembered cube knows its color.
 */
export function findMove(before: Observation, after: Observation): Finding {
  const fits = EXPLANATIONS.filter(([, from]) =>
    after.every((color, j) => color === null || before[from[j]] === null || before[from[j]] === color),
  ).map(([name]) => name);
  const comparedAny = after.some((color, j) => color !== null && before[j] !== null);
  if (comparedAny && fits.includes("still")) return { kind: "still" };
  if (fits.length === 0) return { kind: "unexplained" };
  if (fits.length > 1) return { kind: "ambiguous", candidates: fits };
  return fits[0] === "still" ? { kind: "still" } : { kind: "move", move: fits[0] };
}

/** The cube as seen with only `faces` in view (all of it by default). */
export function observe(cube: CubeState, faces: readonly Face[] = FACES): Observation {
  return cube.map((color, i) => (faces.includes(FACES[Math.floor(i / 9)]) ? color : null));
}

const onFaces = (faces: readonly Face[]) => IDENTITY.filter((i) => faces.includes(FACES[Math.floor(i / 9)]));

/**
 * For each Face turn, the other Face turns no cube can rule out when it happens, if `seenBefore` was
 * in view before and `seenAfter` after. A turn is ruled out only by a visible sticker it says came
 * from a different visible sticker; a sticker coming from an unseen face could have been any color.
 * Colors can also collide by chance on a given cube; this lists only the turns that always fit.
 */
export function lookAlikes(seenBefore: readonly Face[], seenAfter: readonly Face[]): Partial<Record<FaceTurn, FaceTurn[]>> {
  const [before, after] = [new Set(onFaces(seenBefore)), onFaces(seenAfter)];
  const table: Partial<Record<FaceTurn, FaceTurn[]>> = {};
  for (const actual of FACE_TURNS) {
    const real = sourcesOf(actual);
    const alike = FACE_TURNS.filter((other) => {
      const from = sourcesOf(other);
      return other !== actual && after.every((j) => !before.has(from[j]) || from[j] === real[j]);
    });
    if (alike.length) table[actual] = alike;
  }
  return table;
}
