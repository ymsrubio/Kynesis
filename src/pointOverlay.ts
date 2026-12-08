import type { CubePoint, FinderResult, PointLabel } from "./cubeFinder";

/** Fill for each sticker color the model names. */
const STICKER_FILL: Partial<Record<PointLabel, string>> = {
  white: "#f4f4f4",
  yellow: "#ffd500",
  orange: "#ff5800",
  red: "#c41e3a",
  blue: "#0051ba",
  green: "#009e60",
};

/** Below this visibility the model thinks the point is covered, so its marker is drawn hollow. */
const SEEN = 0.5;

function marker(ctx: CanvasRenderingContext2D, p: CubePoint, r: number) {
  ctx.beginPath();
  switch (p.label) {
    case "corner": // square
      ctx.rect(p.x - r, p.y - r, 2 * r, 2 * r);
      break;
    case "corner-edge": // diamond
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r, p.y);
      ctx.lineTo(p.x, p.y + r);
      ctx.lineTo(p.x - r, p.y);
      ctx.closePath();
      break;
    case "corner-edge-center": // plus
      ctx.moveTo(p.x - r, p.y);
      ctx.lineTo(p.x + r, p.y);
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x, p.y + r);
      break;
    default: // sticker: a dot in its color
      ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
  }
}

/**
 * Draws what the Cube finder saw over the video: the cube's box (dashed) and every point, marked by
 * its label. The canvas matches the video's pixel size and is stretched over it by CSS.
 */
export function drawFinderResult(canvas: HTMLCanvasElement, width: number, height: number, result: FinderResult | null): void {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);
  canvas.dataset.points = String(result?.points.length ?? 0);
  if (!result) return;
  const r = Math.max(3, Math.min(width, height) / 80);
  const line = Math.max(1.5, r / 3);
  ctx.lineWidth = line;
  if (result.cube) {
    const { x, y, width: w, height: h } = result.cube;
    ctx.setLineDash([2 * r, r]);
    ctx.strokeStyle = "#00e5ff";
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.setLineDash([]);
  }
  for (const p of result.points) {
    const fill = STICKER_FILL[p.label];
    marker(ctx, p, fill ? 1.8 * r : r);
    const seen = p.visibility >= SEEN;
    if (fill && seen) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = "#000";
    ctx.lineWidth = line + 2;
    ctx.stroke();
    ctx.strokeStyle = fill && !seen ? fill : "#fff";
    ctx.lineWidth = line;
    ctx.stroke();
  }
}
