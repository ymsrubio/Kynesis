/** A plane-to-plane perspective mapping, as the 9 entries of a 3x3 matrix in row order. */
export type Homography = readonly number[];

export interface Point {
  readonly x: number;
  readonly y: number;
}

export function applyHomography(h: Homography, x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}

export function invertHomography(h: Homography): Homography {
  const [a, b, c, d, e, f, g, i, j] = h;
  const A = e * j - f * i;
  const B = -(d * j - f * g);
  const C = d * i - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * j - c * i), b * f - c * e, B, a * j - c * g, -(a * f - c * d), C, -(a * i - b * g), a * e - b * d].map(
    (v) => v / det,
  );
}

/** Solves the square system m·x = r by Gaussian elimination; null when it has no single solution. */
function solve(m: number[][], r: number[]): number[] | null {
  const n = r.length;
  const a = m.map((row, i) => [...row, r[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let k = col + 1; k < n; k++) if (Math.abs(a[k][col]) > Math.abs(a[pivot][col])) pivot = k;
    if (Math.abs(a[pivot][col]) < 1e-9) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let k = 0; k < n; k++) {
      if (k === col) continue;
      const factor = a[k][col] / a[col][col];
      for (let c = col; c <= n; c++) a[k][c] -= factor * a[col][c];
    }
  }
  return a.map((row, i) => row[n] / row[i]);
}

/**
 * The homography that best maps each `from` to its `to`, in the least-squares sense; null with
 * fewer than four pairs or when they cannot fix one (all on a line).
 */
export function fitHomography(pairs: readonly { from: Point; to: Point }[]): Homography | null {
  if (pairs.length < 4) return null;
  // Each pair gives two rows of A·h = b, with the last entry of h fixed at 1. Solve the normal equations.
  const ata = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
  const atb = new Array<number>(8).fill(0);
  const add = (row: number[], rhs: number) => {
    for (let i = 0; i < 8; i++) {
      atb[i] += row[i] * rhs;
      for (let k = 0; k < 8; k++) ata[i][k] += row[i] * row[k];
    }
  };
  for (const { from: p, to: q } of pairs) {
    add([p.x, p.y, 1, 0, 0, 0, -p.x * q.x, -p.y * q.x], q.x);
    add([0, 0, 0, p.x, p.y, 1, -p.x * q.y, -p.y * q.y], q.y);
  }
  const h = solve(ata, atb);
  return h && h.every(Number.isFinite) ? [...h, 1] : null;
}
