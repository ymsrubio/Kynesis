import { describe, expect, it } from "vitest";
import type { CubePoint } from "../src/modelOutput";
import { buildSighting, type Sighting } from "../src/sighting";
import { render, type Camera, type Scene } from "./sightingFixtures";

/** Each sticker in the Sighting as face/row/col -> color, or "hidden". */
const read = (s: Sighting) =>
  Object.fromEntries(
    s.faces.flatMap((f) => f.stickers.map((st) => [`${f.face}${st.row}${st.col}`, st.seen ? st.color : "hidden"])),
  );
const truth = (scene: Scene, faces: string): Record<string, string> =>
  Object.fromEntries(scene.stickers.filter((s) => faces.includes(s.face)).map((s) => [`${s.face}${s.row}${s.col}`, s.color]));

const FRONT: Camera = { at: [0, 0, -12] };
const ABOVE_LEFT: Camera = { at: [5, 6, -10] }; // above, and to the cuber's right: sees U, R and B
const ABOVE_RIGHT: Camera = { at: [-5, 6, -10] }; // sees U, L and B
const BELOW: Camera = { at: [1, -7, -10] }; // sees the cuber's B and D

describe("buildSighting", () => {
  it("names a face seen straight on B, its stickers in cube.ts order, with their colors", () => {
    const scene = render(FRONT);
    const sighting = buildSighting(scene.points);
    expect(sighting.faces.map((f) => f.face)).toEqual(["B"]);
    expect(read(sighting)).toEqual(truth(scene, "B"));
  });

  it("gives each sticker its place in the frame", () => {
    const scene = render(FRONT);
    const b = buildSighting(scene.points).faces[0];
    for (const st of b.stickers) {
      const expected = scene.stickers.find((s) => s.face === "B" && s.row === st.row && s.col === st.col)!;
      expect(st.x).toBeCloseTo(expected.x, 0);
      expect(st.y).toBeCloseTo(expected.y, 0);
    }
  });

  it("names U above B and R on the camera's left, each read in cube.ts's orientation", () => {
    const scene = render(ABOVE_LEFT);
    const sighting = buildSighting(scene.points);
    expect(sighting.faces.map((f) => f.face).sort()).toEqual(["B", "R", "U"]);
    expect(read(sighting)).toEqual(truth(scene, "URB"));
  });

  it("names L on the camera's right", () => {
    const scene = render(ABOVE_RIGHT);
    const sighting = buildSighting(scene.points);
    expect(sighting.faces.map((f) => f.face).sort()).toEqual(["B", "L", "U"]);
    expect(read(sighting)).toEqual(truth(scene, "ULB"));
  });

  it("reads two faces one above the other as U over B, as the camera usually sees them, even from below", () => {
    // From the picture alone, U over B (camera above) and B over D (camera below) look alike.
    const scene = render(BELOW);
    const sighting = buildSighting(scene.points);
    const top = sighting.faces.reduce((a, f) => (f.stickers[4].y < a.stickers[4].y ? f : a));
    expect(sighting.faces.map((f) => f.face).sort()).toEqual(["B", "U"]);
    expect(top.face).toBe("U");
  });

  it("keeps names and orientation when the camera is tilted", () => {
    const scene = render({ ...ABOVE_LEFT, roll: 25 });
    expect(read(buildSighting(scene.points))).toEqual(truth(scene, "URB"));
  });

  it("does not depend on the order the model lists its points in", () => {
    const scene = render(ABOVE_LEFT);
    expect(read(buildSighting([...scene.points].reverse()))).toEqual(truth(scene, "URB"));
  });

  it("marks stickers hidden where no color was found, and never guesses their color", () => {
    const scene = render(ABOVE_LEFT);
    const covered = scene.stickers.filter((s) => s.face === "B" && s.row === 2); // a finger over B's bottom row
    const points = scene.points.filter((p) => !covered.some((c) => c.x === p.x && c.y === p.y));
    const expected = truth(scene, "URB");
    for (const c of covered) expected[`B2${c.col}`] = "hidden";
    expect(read(buildSighting(points))).toEqual(expected);
  });

  it("still places a hidden sticker where it would be", () => {
    const scene = render(FRONT);
    const corner = scene.stickers.find((s) => s.row === 0 && s.col === 0)!;
    const points = scene.points.filter((p) => p.x !== corner.x || p.y !== corner.y);
    const st = buildSighting(points).faces[0].stickers[0];
    expect(st.seen).toBe(false);
    expect(st.x).toBeCloseTo(corner.x, 0);
    expect(st.y).toBeCloseTo(corner.y, 0);
  });

  it("marks a sticker hidden when the model says its point is covered", () => {
    const scene = render(FRONT);
    const corner = scene.stickers.find((s) => s.row === 2 && s.col === 2)!;
    const points: CubePoint[] = scene.points.map((p) => (p.x === corner.x && p.y === corner.y ? { ...p, visibility: 0.1 } : p));
    expect(read(buildSighting(points)).B22).toBe("hidden");
  });

  it("reports nothing for a face whose middle is covered, rather than guess where it is", () => {
    const scene = render(ABOVE_LEFT);
    const r = scene.stickers.filter((s) => s.face === "R");
    const middle = r.find((s) => s.row === 1 && s.col === 1)!;
    const points = scene.points.filter((p) => Math.hypot(p.x - middle.x, p.y - middle.y) > 1);
    expect(buildSighting(points).faces.map((f) => f.face).sort()).toEqual(["B", "U"]);
  });

  it("is empty when no cube is in view", () => {
    expect(buildSighting([])).toEqual({ faces: [] });
  });
});
