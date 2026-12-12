import { labToRgb, type Calibration } from "./calibration";
import { stickerIndex } from "./cube";
import type { CubePoint, FinderResult, SightedFace } from "./cubeFinder";
import { CLASS_COLORS, COLOR_FILL } from "./standardColors";
import type { StickerReading } from "./stickerReading";

/** The live colors to draw instead of the model's, once there is a Calibration. */
export interface LiveColors {
  readonly reading: StickerReading;
  readonly calibration: Calibration;
  /** Stickers (by `stickerIndex`) to ring in red: those that changed since the last reading. */
  readonly ringed?: readonly number[];
}

const hex = ([r, g, b]: readonly number[]) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Strokes a path twice, black under white, so it shows on any background. */
function outlined(ctx: CanvasRenderingContext2D, line: number, color = "#fff") {
  ctx.strokeStyle = "#000";
  ctx.lineWidth = line + 2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  ctx.stroke();
}

/** The model's raw marks, small, behind the Sighting: square corner, diamond corner-edge, plus corner-edge-center. */
function rawMark(ctx: CanvasRenderingContext2D, p: CubePoint, r: number, line: number) {
  if (p.label in COLOR_FILL) return; // stickers are drawn from the Sighting
  ctx.beginPath();
  if (p.label === "corner") ctx.rect(p.x - r, p.y - r, 2 * r, 2 * r);
  else if (p.label === "corner-edge") {
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
  } else {
    ctx.moveTo(p.x - r, p.y);
    ctx.lineTo(p.x + r, p.y);
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x, p.y + r);
  }
  outlined(ctx, line);
}

function drawFace(ctx: CanvasRenderingContext2D, f: SightedFace, r: number, line: number, live: LiveColors | null) {
  ctx.beginPath();
  f.outline.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  for (const [a, b] of f.lines) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  outlined(ctx, line, "#00e5ff");
  const read = live?.reading.faces.find((rf) => rf.face === f.face)?.stickers;
  f.stickers.forEach((s, i) => {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.8 * r, 0, 2 * Math.PI);
    const got = read?.[i];
    if (got && live?.ringed?.includes(stickerIndex(f.face, got.row, got.col))) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3 * r, 0, 2 * Math.PI);
      outlined(ctx, 2 * line, "#ff2d2d"); // red ring: read differently in the last reading
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.8 * r, 0, 2 * Math.PI);
    }
    if (live && got) {
      if (!got.seen) return outlined(ctx, line, "#ff3df5"); // hollow: hidden, color unknown
      ctx.fillStyle = hex(labToRgb(live.calibration[got.color]));
      ctx.fill();
      outlined(ctx, got.agrees ? line : 2.5 * line, got.agrees ? "#fff" : "#ffb000"); // amber: the model named another color
      label(ctx, CLASS_COLORS[got.color][0].toUpperCase(), s.x, s.y, 2.4 * r, line);
    } else if (s.seen) {
      ctx.fillStyle = COLOR_FILL[s.color];
      ctx.fill();
      outlined(ctx, line);
    } else outlined(ctx, line, "#ff3df5");
  });
  const c = f.stickers[4];
  label(ctx, f.face, c.x, c.y - 4 * r, 4 * r, line);
}

/** White bold text with a black edge, centered on (x, y). */
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, line: number) {
  ctx.font = `bold ${Math.round(size)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = line + 2;
  ctx.strokeStyle = "#000";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = "#fff";
  ctx.fillText(text, x, y);
}

/**
 * Draws what the Cube finder saw over the video: each face of the Sighting (outline, grid, name, and a
 * dot per sticker, filled with its color or hollow when hidden) over the model's raw marks. With
 * `live` colors, each dot shows the calibrated color read in this frame, lettered as the swatches are (W Y G B R O). The
 * canvas matches the video's pixel size and is stretched over it by CSS.
 */
export function drawFinderResult(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  result: FinderResult | null,
  live: LiveColors | null = null,
): void {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);
  const faces = result?.sighting.faces ?? [];
  canvas.dataset.points = String(result?.points.length ?? 0);
  canvas.dataset.faces = faces.map((f) => f.face).join("");
  canvas.dataset.seen = String(faces.reduce((n, f) => n + f.stickers.filter((s) => s.seen).length, 0));
  if (!result) return;
  const r = Math.max(3, Math.min(width, height) / 80);
  const line = Math.max(1.5, r / 3);
  for (const p of result.points) rawMark(ctx, p, r * 0.6, line * 0.6);
  for (const f of faces) drawFace(ctx, f, r, line, live);
}
