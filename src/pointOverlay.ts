import type { CubePoint, FinderResult, PointLabel, SightedFace } from "./cubeFinder";

/** Fill for each sticker color the model names. */
const STICKER_FILL: Partial<Record<PointLabel, string>> = {
  white: "#f4f4f4",
  yellow: "#ffd500",
  orange: "#ff5800",
  red: "#c41e3a",
  blue: "#0051ba",
  green: "#009e60",
};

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
  if (STICKER_FILL[p.label]) return; // stickers are drawn from the Sighting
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

function drawFace(ctx: CanvasRenderingContext2D, f: SightedFace, r: number, line: number) {
  ctx.beginPath();
  f.outline.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  for (const [a, b] of f.lines) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  outlined(ctx, line, "#00e5ff");
  for (const s of f.stickers) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.8 * r, 0, 2 * Math.PI);
    if (s.seen) {
      ctx.fillStyle = STICKER_FILL[s.color]!;
      ctx.fill();
      outlined(ctx, line);
    } else outlined(ctx, line, "#ff3df5"); // hollow: hidden, color unknown
  }
  const c = f.stickers[4];
  ctx.font = `bold ${Math.round(4 * r)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = line + 2;
  ctx.strokeStyle = "#000";
  ctx.strokeText(f.face, c.x, c.y - 4 * r);
  ctx.fillStyle = "#fff";
  ctx.fillText(f.face, c.x, c.y - 4 * r);
}

/**
 * Draws what the Cube finder saw over the video: each face of the Sighting (outline, grid, name, and a
 * dot per sticker, filled with its color or hollow when hidden) over the model's raw marks. The
 * canvas matches the video's pixel size and is stretched over it by CSS.
 */
export function drawFinderResult(canvas: HTMLCanvasElement, width: number, height: number, result: FinderResult | null): void {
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
  for (const f of faces) drawFace(ctx, f, r, line);
}
