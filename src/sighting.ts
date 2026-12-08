import type { Face } from "./cube";
import { applyHomography, fitHomography, invertHomography, type Homography, type Point } from "./homography";
import type { CubePoint, PointLabel } from "./modelOutput";

/** A sticker color as the model names it. Later, Calibration's colors are read at the same positions (ADR 0004). */
export type StickerColor = Exclude<PointLabel, "corner" | "corner-edge" | "corner-edge-center">;

/** One Sticker of a face in view, where it is in the frame. A hidden sticker has no color: it is never guessed. */
export type SightedSticker = {
  readonly row: number;
  readonly col: number;
  readonly x: number;
  readonly y: number;
} & ({ readonly seen: true; readonly color: StickerColor } | { readonly seen: false });

export interface SightedFace {
  /** Named by where the face sits in the cuber's view (GLOSSARY: Face turn). */
  readonly face: Face;
  /** Nine stickers in cube.ts's order for this face: row by row, as seen looking straight at the face. */
  readonly stickers: readonly SightedSticker[];
  /** The face's outer corners in the frame, in the order row 0 col 0, row 0 col 2, row 2 col 2, row 2 col 0. */
  readonly outline: readonly Point[];
  /** The face's grid lines in the frame, two across and two down, each from one outer edge to the other. */
  readonly lines: readonly (readonly [Point, Point])[];
}

/** The Cube finder's answer for one frame (GLOSSARY: Sighting). */
export interface Sighting {
  readonly faces: readonly SightedFace[];
}

/** A matched point may sit at most this far from where the grid puts it, in cells. */
const MATCH = 0.35;
/** Below this visibility the model thinks a sticker is covered, so it counts as hidden. */
const SEEN = 0.5;
/** A face's center sticker must sit this close to the middle of its four inner junctions, in junction distances. */
const CENTERED = 0.25;

const LANDMARKS = new Set<PointLabel>(["corner", "corner-edge", "corner-edge-center"]);
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The landmark the model marks at grid junction (u, v), u and v from 0 to 3. */
const junctionLabel = (u: number, v: number): PointLabel => {
  const edges = Number(u === 0 || u === 3) + Number(v === 0 || v === 3);
  return edges === 2 ? "corner" : edges === 1 ? "corner-edge" : "corner-edge-center";
};

/**
 * A face's grid: grid coordinates (u across, v down, 0 to 3, one unit per sticker) to frame pixels.
 * `turn` quarter-turns the grid, so the same fit can be read with any edge as row 0.
 */
interface Grid {
  readonly h: Homography;
  readonly turn: number;
}
const turned = (turn: number, u: number, v: number): Point =>
  [
    { x: u, y: v },
    { x: 3 - v, y: u },
    { x: 3 - u, y: 3 - v },
    { x: v, y: 3 - u },
  ][turn & 3];
const at = (g: Grid, u: number, v: number) => {
  const p = turned(g.turn, u, v);
  return applyHomography(g.h, p.x, p.y);
};
/** Where frame point `p` falls on the grid's plane, in the grid's turned coordinates. */
const onGrid = (g: Grid, p: Point): Point => {
  const q = applyHomography(invertHomography(g.h), p.x, p.y);
  return turned((4 - g.turn) & 3, q.x, q.y);
};

/** Faces whose center sticker sits in the middle of four inner junctions: each such quad fixes one face's grid. */
function findGrids(points: readonly CubePoint[]): Grid[] {
  const inner = points.filter((p) => p.label === "corner-edge-center");
  const stickers = points.filter((p) => !LANDMARKS.has(p.label));
  const found: { grid: Grid; quad: CubePoint[]; error: number }[] = [];
  for (const s of stickers) {
    const quad = [...inner].sort((a, b) => dist(a, s) - dist(b, s)).slice(0, 4);
    if (quad.length < 4) continue;
    const reach = quad.reduce((sum, p) => sum + dist(p, s), 0) / 4;
    const mid = { x: quad.reduce((t, p) => t + p.x, 0) / 4, y: quad.reduce((t, p) => t + p.y, 0) / 4 };
    const error = dist(mid, s) / reach;
    if (error > CENTERED) continue;
    // Around the center, clockwise on screen: the grid's (1,1), (2,1), (2,2), (1,2).
    quad.sort((a, b) => Math.atan2(a.y - s.y, a.x - s.x) - Math.atan2(b.y - s.y, b.x - s.x));
    const corners = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 1, y: 2 },
    ];
    const h = fitHomography(quad.map((to, i) => ({ from: corners[i], to })));
    if (h) found.push({ grid: { h, turn: 0 }, quad, error });
  }
  // A junction belongs to one face: where two candidate quads share one, keep the better centered.
  found.sort((a, b) => a.error - b.error);
  const kept: typeof found = [];
  for (const f of found) if (!kept.some((k) => k.quad.some((p) => f.quad.includes(p)))) kept.push(f);
  return kept.map((k) => refine(k.grid, points));
}

/** Refits a grid to every point that lands where the grid predicts one, so the outer rows fit as well as the middle. */
function refine(grid: Grid, points: readonly CubePoint[]): Grid {
  const pairs: { from: Point; to: Point }[] = [];
  const cell = cellSize(grid);
  const nearest = (want: (l: PointLabel) => boolean, p: Point) => {
    let best: CubePoint | null = null;
    for (const q of points) if (want(q.label) && dist(q, p) < MATCH * cell && (!best || dist(q, p) < dist(best, p))) best = q;
    return best;
  };
  for (let v = 0; v <= 3; v++) {
    for (let u = 0; u <= 3; u++) {
      const q = nearest((l) => l === junctionLabel(u, v), applyHomography(grid.h, u, v));
      if (q) pairs.push({ from: { x: u, y: v }, to: q });
    }
  }
  for (let v = 0; v < 3; v++) {
    for (let u = 0; u < 3; u++) {
      const q = nearest((l) => !LANDMARKS.has(l), applyHomography(grid.h, u + 0.5, v + 0.5));
      if (q) pairs.push({ from: { x: u + 0.5, y: v + 0.5 }, to: q });
    }
  }
  return { ...grid, h: fitHomography(pairs) ?? grid.h };
}

/** The size of the face's middle sticker in pixels. */
const cellSize = (g: Grid) => Math.sqrt(dist(at(g, 1, 1), at(g, 2, 1)) * dist(at(g, 1, 1), at(g, 1, 2)));

const area = (g: Grid) => {
  const c = [at(g, 0, 0), at(g, 3, 0), at(g, 3, 3), at(g, 0, 3)];
  return Math.abs(c.reduce((s, p, i) => s + p.x * c[(i + 1) % 4].y - c[(i + 1) % 4].x * p.y, 0)) / 2;
};

type Side = "above" | "below" | "left" | "right";
/** Which side of `g` another face's center lies on, in g's own turned grid. */
function sideOf(g: Grid, other: Grid): Side {
  const p = onGrid(g, at(other, 1.5, 1.5));
  const past: [Side, number][] = [
    ["above", -p.y],
    ["below", p.y - 3],
    ["left", -p.x],
    ["right", p.x - 3],
  ];
  return past.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** The grid turned so that row 0 is the edge nearest the top of the frame. */
function upright(g: Grid): Grid {
  let best = g;
  let bestUp = Infinity;
  for (let turn = 0; turn < 4; turn++) {
    const t = { ...g, turn };
    const up = at(t, 1.5, 0).y - at(t, 1.5, 1.5).y; // most negative: row 0 is highest on screen
    if (up < bestUp) [best, bestUp] = [t, up];
  }
  return best;
}

/** The grid turned so that B lies on `side` of it. */
function facing(g: Grid, b: Grid, side: Side): Grid {
  for (let turn = 0; turn < 4; turn++) if (sideOf({ ...g, turn }, b) === side) return { ...g, turn };
  return g;
}

/** Where B lies from each other face, by cube.ts's layout: U's row 0 and D's row 2 touch B, R's col 2 and L's col 0. */
const B_SIDE: Record<Exclude<Face, "B" | "F">, Side> = { U: "above", D: "below", R: "right", L: "left" };
/** Which face lies on each side of B as the camera sees it: the camera faces the cuber, so the cuber's R is on its left. */
const NEIGHBOUR: Record<Side, Exclude<Face, "B" | "F">> = { above: "U", below: "D", left: "R", right: "L" };

/** Names the faces: B faces the camera, the others by where they sit around it (GLOSSARY: Relationships). */
function nameFaces(grids: Grid[]): { face: Face; grid: Grid }[] {
  if (grids.length === 0) return [];
  const up = grids.map(upright);
  // B is the largest face that is not on top of another; U, when seen, is on top of B.
  const onTop = (g: Grid) => up.some((o) => o !== g && sideOf(o, g) === "above");
  const candidates = up.filter((g) => !onTop(g));
  const b = (candidates.length ? candidates : up).reduce((a, g) => (area(g) > area(a) ? g : a));
  const named: { face: Face; grid: Grid }[] = [{ face: "B", grid: b }];
  for (const g of up) {
    if (g === b) continue;
    const face = NEIGHBOUR[sideOf(b, g)];
    const same = named.findIndex((n) => n.face === face);
    const grid = facing(g, b, B_SIDE[face]);
    if (same < 0) named.push({ face, grid });
    else if (area(grid) > area(named[same].grid)) named[same] = { face, grid };
  }
  return named;
}

function readFace(face: Face, g: Grid, points: readonly CubePoint[]): SightedFace {
  const cell = cellSize(g);
  const colors = points.filter((p) => !LANDMARKS.has(p.label));
  const stickers: SightedSticker[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const spot = at(g, col + 0.5, row + 0.5);
      let found: CubePoint | null = null;
      for (const p of colors) if (dist(p, spot) < MATCH * cell && (!found || dist(p, spot) < dist(found, spot))) found = p;
      stickers.push(
        found && found.visibility >= SEEN
          ? { row, col, ...spot, seen: true, color: found.label as StickerColor }
          : { row, col, ...spot, seen: false },
      );
    }
  }
  return {
    face,
    stickers,
    outline: [at(g, 0, 0), at(g, 3, 0), at(g, 3, 3), at(g, 0, 3)],
    lines: [1, 2].flatMap((k) => [
      [at(g, k, 0), at(g, k, 3)] as const,
      [at(g, 0, k), at(g, 3, k)] as const,
    ]),
  };
}

/**
 * Groups the model's points into a Sighting: each face whose middle is in view, named by its place in
 * the cuber's view, with all nine stickers placed on the face's grid. A sticker is seen only where the
 * model found a color on it; otherwise it is hidden, with no color. A face whose middle is covered is
 * left out rather than guessed.
 */
export function buildSighting(points: readonly CubePoint[]): Sighting {
  return { faces: nameFaces(findGrids(points)).map(({ face, grid }) => readFace(face, grid, points)) };
}
