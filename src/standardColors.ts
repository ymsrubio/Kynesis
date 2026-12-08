import type { ColorClass } from "./calibration";
import { FACES, type CubeState, type Face } from "./cube";
import type { StickerColor } from "./sighting";

/**
 * The standard color scheme, held white up and green toward the cuber: white opposite yellow, red
 * opposite orange, blue opposite green. Nearly every speedcube is colored this way.
 */
const STANDARD: Record<Face, StickerColor> = { U: "white", F: "green", R: "red", D: "yellow", L: "orange", B: "blue" };

type Layout = Record<Face, StickerColor>;
/** Whole-cube turns as moves of colors between faces: x turns like R, y like U. */
const x = (c: Layout): Layout => ({ ...c, U: c.F, B: c.U, D: c.B, F: c.D });
const y = (c: Layout): Layout => ({ ...c, F: c.R, L: c.F, B: c.L, R: c.B });

/** The scheme in all 24 ways a cube can be held. */
const HOLDS: readonly Layout[] = (() => {
  const found = new Map<string, Layout>();
  const queue = [STANDARD];
  while (queue.length) {
    const layout = queue.pop()!;
    const id = FACES.map((f) => layout[f]).join();
    if (found.has(id)) continue;
    found.set(id, layout);
    queue.push(x(layout), y(layout));
  }
  return [...found.values()];
})();

/** Whether Calibration's model names are the six standard colors, one per color class. */
export function hasStandardColors(names: readonly (StickerColor | null)[]): boolean {
  return new Set(names).size === 6 && Object.values(STANDARD).every((n) => names.includes(n));
}

/**
 * The solved cube in Calibration's color classes, held with class `top` on U and class `front` on B
 * (toward the camera). The camera sees only those two faces; the standard scheme places the other
 * four. Null if the names are not the standard six, or if no way of holding the cube puts those two
 * colors there (they are opposite or the same).
 */
export function standardCube(names: readonly (StickerColor | null)[], top: ColorClass, front: ColorClass): CubeState | null {
  if (!hasStandardColors(names)) return null;
  const hold = HOLDS.find((h) => h.U === names[top] && h.B === names[front]);
  if (!hold) return null;
  return FACES.flatMap((f) => Array<ColorClass>(9).fill(names.indexOf(hold[f]) as ColorClass));
}
