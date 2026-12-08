import { inFrame, type Region } from "./frameTensor";

// Both models lay their output out as one row per value and one column per candidate, so value `row`
// of candidate `i` is at out[row * count + i].

/** What the pose model can label a point as, in the model's class order. */
export const POINT_LABELS = [
  "corner",
  "corner-edge",
  "corner-edge-center",
  "white",
  "yellow",
  "orange",
  "red",
  "blue",
  "green",
] as const;
export type PointLabel = (typeof POINT_LABELS)[number];

/** One thing the pose model marked in a frame: a cube corner, a grid junction, or a sticker's center and color. */
export interface CubePoint {
  readonly label: PointLabel;
  /** Position in video-frame pixels. */
  readonly x: number;
  readonly y: number;
  /** How sure the model is of the label, 0 to 1. */
  readonly score: number;
  /** How sure the model is the point itself is in view rather than covered, 0 to 1. */
  readonly visibility: number;
}

/** Where the box model found the cube: its center and size in video-frame pixels. */
export interface CubeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly score: number;
}

/** Lowest score that counts as a find, for both models. Ultralytics' own default. */
export const MIN_SCORE = 0.25;
/** Candidates with the same label overlapping more than this (intersection over union) are one find. Ultralytics' own default. */
export const MAX_OVERLAP = 0.7;
/** The pose model sees the cube's box plus this fraction of its longer side on every side. */
export const CROP_MARGIN = 0.2;

const BOX_ROWS = 5; // x, y, w, h, cube score
const POSE_ROWS = 4 + POINT_LABELS.length + 3; // x, y, w, h, class scores, keypoint x, y, visibility

/** The box model's most confident cube, or null when none reaches MIN_SCORE. `region` is the square it saw at `size` px. */
export function decodeCubeBox(out: Float32Array, region: Region, size: number): CubeBox | null {
  const n = out.length / BOX_ROWS;
  let best = -1;
  for (let i = 0; i < n; i++) if (out[4 * n + i] >= MIN_SCORE && (best < 0 || out[4 * n + i] > out[4 * n + best])) best = i;
  if (best < 0) return null;
  const center = inFrame(region, size, out[best], out[n + best]);
  const scale = region.side / size;
  return { ...center, width: out[2 * n + best] * scale, height: out[3 * n + best] * scale, score: out[4 * n + best] };
}

/** The square the pose model should look at: centred on the cube, its longer side plus CROP_MARGIN each way. */
export function cropAround(box: CubeBox): Region {
  const side = Math.max(box.width, box.height) * (1 + 2 * CROP_MARGIN);
  return { x: box.x - side / 2, y: box.y - side / 2, side };
}

interface Candidate {
  readonly point: CubePoint;
  readonly box: readonly [number, number, number, number]; // left, top, right, bottom in model pixels
}

const overlap = (a: Candidate["box"], b: Candidate["box"]) => {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = w * h;
  const area = (r: Candidate["box"]) => (r[2] - r[0]) * (r[3] - r[1]);
  return inter / (area(a) + area(b) - inter);
};

/**
 * The pose model's points, in video-frame pixels. `region` is the square it saw at `size` px. Each
 * candidate takes its most confident label; those below MIN_SCORE are dropped, and of candidates
 * with the same label that overlap, only the most confident is kept.
 */
export function decodePoints(out: Float32Array, region: Region, size: number): CubePoint[] {
  const n = out.length / POSE_ROWS;
  const at = (row: number, i: number) => out[row * n + i];
  const candidates: Candidate[] = [];
  for (let i = 0; i < n; i++) {
    let k = 0;
    for (let c = 1; c < POINT_LABELS.length; c++) if (at(4 + c, i) > at(4 + k, i)) k = c;
    const score = at(4 + k, i);
    if (score < MIN_SCORE) continue;
    const kp = 4 + POINT_LABELS.length;
    const { x, y } = inFrame(region, size, at(kp, i), at(kp + 1, i));
    const [cx, cy, w, h] = [at(0, i), at(1, i), at(2, i), at(3, i)];
    candidates.push({
      point: { label: POINT_LABELS[k], x, y, score, visibility: at(kp + 2, i) },
      box: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2],
    });
  }
  candidates.sort((a, b) => b.point.score - a.point.score);
  const kept: Candidate[] = [];
  for (const c of candidates) {
    if (!kept.some((k) => k.point.label === c.point.label && overlap(k.box, c.box) > MAX_OVERLAP)) kept.push(c);
  }
  return kept.map((c) => c.point);
}
