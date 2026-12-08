import type { ColorClass } from "./calibration";
import { FACES, type CubeState, type Face } from "./cube";
import type { StickerColor } from "./sighting";

/**
 * The standard color each color class always stands for, in the order Calibration asks for them:
 * class 0 is white, 1 yellow, and so on.
 */
export const CLASS_COLORS = ["white", "yellow", "green", "blue", "red", "orange"] as const satisfies readonly StickerColor[];

/** The color class that stands for a standard color. */
export const classOf = (color: StickerColor): ColorClass => CLASS_COLORS.indexOf(color) as ColorClass;

/** A plain fill for each standard color, to draw it before its lit color is known. */
export const COLOR_FILL: Record<StickerColor, string> = {
  white: "#f4f4f4",
  yellow: "#ffd500",
  orange: "#ff5800",
  red: "#c41e3a",
  blue: "#0051ba",
  green: "#009e60",
};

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

/**
 * The solved cube held with class `top` on U and class `front` on B (toward the camera). The camera
 * sees only those two faces; the standard scheme places the other four. Null if no way of holding
 * the cube puts those two colors there (they are opposite or the same).
 */
export function standardCube(top: ColorClass, front: ColorClass): CubeState | null {
  const hold = HOLDS.find((h) => h.U === CLASS_COLORS[top] && h.B === CLASS_COLORS[front]);
  if (!hold) return null;
  return FACES.flatMap((f) => Array<ColorClass>(9).fill(classOf(hold[f])));
}
