import type { Face } from "../src/cube";
import type { Rgb } from "../src/calibration";
import type { CubePoint, PointLabel } from "../src/modelOutput";
import type { Frame } from "../src/stickerColor";

// A tiny renderer: places a 3x3 cube in 3D (x to the cuber's R, y to U, z to F, as in cube.ts) and
// projects the points the model would mark, through a pinhole camera.

type Vec = readonly [number, number, number];
const NORMAL: Record<Face, Vec> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
/** cube.ts's sticker layout, extended to fractional rows and columns, on the cube's surface (side 3). */
const SURFACE: Record<Face, (row: number, col: number) => Vec> = {
  U: (r, c) => [c - 1, 1.5, r - 1],
  R: (r, c) => [1.5, 1 - r, 1 - c],
  F: (r, c) => [c - 1, 1 - r, 1.5],
  D: (r, c) => [c - 1, -1.5, 1 - r],
  L: (r, c) => [-1.5, 1 - r, c - 1],
  B: (r, c) => [1 - c, 1 - r, -1.5],
};
const COLORS = ["white", "yellow", "orange", "red", "blue", "green"] as const;
export type Color = (typeof COLORS)[number];
const FACE_ORDER: readonly Face[] = ["U", "R", "F", "D", "L", "B"];

/** A different color pattern on every face, so a face read in the wrong orientation shows up. */
export const colorAt = (face: Face, row: number, col: number): Color =>
  COLORS[(FACE_ORDER.indexOf(face) + row * 3 + col * 2 + (row === 1 && col === 1 ? 1 : 0)) % 6];

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

export interface Camera {
  /** Where the camera is, looking at the cube's center with the world's up (+y) up. */
  readonly at: Vec;
  /** Turns the picture in the image plane by this many degrees clockwise, as if the camera were tilted. */
  readonly roll?: number;
}

export function project(camera: Camera, p: Vec): { x: number; y: number } {
  const f = norm(sub([0, 0, 0], camera.at));
  const right = norm(cross(f, [0, 1, 0]));
  const up = cross(right, f);
  const d = sub(p, camera.at);
  const x = (400 * dot(d, right)) / dot(d, f);
  const y = (-400 * dot(d, up)) / dot(d, f);
  const a = ((camera.roll ?? 0) * Math.PI) / 180;
  return { x: 320 + x * Math.cos(a) - y * Math.sin(a), y: 240 + x * Math.sin(a) + y * Math.cos(a) };
}

/** A sticker's four corners in the image, going round it. */
export const stickerCorners = (camera: Camera, face: Face, row: number, col: number) =>
  [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]].map(([dr, dc]) => project(camera, SURFACE[face](row + dr, col + dc)));

export const visibleFaces = (camera: Camera): Face[] =>
  FACE_ORDER.filter((f) => dot(NORMAL[f], sub(camera.at, SURFACE[f](1, 1))) > 0.05);

export interface Scene {
  readonly points: CubePoint[];
  /** Where each visible sticker's center is in the image, with its color. */
  readonly stickers: { face: Face; row: number; col: number; x: number; y: number; color: Color }[];
}

/** Every point the model would mark on the visible faces, as if it saw them perfectly. */
export function render(camera: Camera): Scene {
  const points: CubePoint[] = [];
  const stickers: Scene["stickers"] = [];
  const seen = new Set<string>();
  for (const face of visibleFaces(camera)) {
    for (let v = 0; v <= 3; v++) {
      for (let u = 0; u <= 3; u++) {
        const edgeU = u === 0 || u === 3;
        const edgeV = v === 0 || v === 3;
        const label: PointLabel = edgeU && edgeV ? "corner" : edgeU || edgeV ? "corner-edge" : "corner-edge-center";
        const at = project(camera, SURFACE[face](v - 0.5, u - 0.5));
        const key = `${Math.round(at.x * 10)},${Math.round(at.y * 10)}`;
        if (label !== "corner-edge-center" && seen.has(key)) continue; // a junction shared by two faces is one point
        seen.add(key);
        points.push({ label, ...at, score: 0.95, visibility: 1 });
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const at = project(camera, SURFACE[face](row, col));
        const color = colorAt(face, row, col);
        points.push({ label: color, ...at, score: 0.95, visibility: 1 });
        stickers.push({ face, row, col, ...at, color });
      }
    }
  }
  return { points, stickers };
}

/** Paints each visible sticker's whole square in its color on a gray 640x480 frame, as the renderer places it. */
export function paintFrame(camera: Camera, colorOf: (s: Scene["stickers"][number]) => Rgb): Frame {
  const width = 640, height = 480;
  const data = new Uint8ClampedArray(width * height * 4).fill(90);
  for (const s of render(camera).stickers) {
    const quad = stickerCorners(camera, s.face, s.row, s.col);
    const inside = (x: number, y: number) =>
      quad.every((a, i) => {
        const b = quad[(i + 1) % 4];
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
      }) ||
      quad.every((a, i) => {
        const b = quad[(i + 1) % 4];
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) <= 0;
      });
    const [r, g, b] = colorOf(s);
    const xs = quad.map((p) => p.x), ys = quad.map((p) => p.y);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(height, Math.max(...ys)); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(width, Math.max(...xs)); x++) {
        if (inside(x + 0.5, y + 0.5)) data.set([r, g, b, 255], (y * width + x) * 4);
      }
    }
  }
  return { data, width, height };
}
