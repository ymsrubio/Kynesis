import { describe, expect, it } from "vitest";
import type { ColorClass } from "../src/calibration";
import { applyMove, applyMoves, FACE_TURNS, type CubeState, type FaceTurn } from "../src/cube";
import { CAMERA_VIEW, observe, type Observation } from "../src/findMove";
import { SETTLE_MS } from "../src/settle";
import type { StickerColor } from "../src/sighting";
import { standardCube } from "../src/standardColors";
import { createTurnTracker, LOST_MS, type TurnTracker } from "../src/turnTracker";

const NAMES: StickerColor[] = ["white", "green", "red", "blue", "orange", "yellow"];
const cls = (n: StickerColor) => NAMES.indexOf(n) as ColorClass;
/** The solved cube held white up, blue toward the camera. */
const SOLVED = standardCube(NAMES, cls("white"), cls("blue"))!;

/** What live reading gives: only U and B in view, and never a center. */
const camera = (cube: CubeState): Observation => observe(cube, CAMERA_VIEW).map((c, i) => (i % 9 === 4 ? null : c));

/** Feeds the tracker like the video does, a reading every 20 ms. */
function driver(names: readonly (StickerColor | null)[] = NAMES) {
  const tracker: TurnTracker = createTurnTracker(names);
  let t = 0;
  const hold = (obs: Observation, ms = SETTLE_MS + 100) => {
    for (const end = t + ms; t <= end; t += 20) tracker.push(obs, t);
    return tracker.state;
  };
  return { tracker, hold };
}

function started() {
  const d = driver();
  d.hold(camera(SOLVED));
  return d;
}

describe("createTurnTracker", () => {
  it("waits for the solved cube with its top and the face toward the camera in view", () => {
    const { tracker, hold } = driver();
    expect(tracker.state).toEqual({ status: "waiting", log: [] });
    hold(observe(SOLVED, ["B"])); // only B: not enough to place the other colors
    expect(tracker.state.status).toBe("waiting");
    expect(hold(camera(SOLVED))).toEqual({ status: "tracking", log: [] });
  });

  it("refuses colors that are not the standard six", () => {
    const { hold } = driver(["white", "green", "red", "blue", "red", "yellow"]);
    expect(hold(camera(SOLVED))).toEqual({ status: "unknown-colors", log: [] });
  });

  it("adds nothing for a held-still cube", () => {
    const { hold } = started();
    expect(hold(camera(SOLVED), 5000).log).toEqual([]);
  });

  it("logs each of the 18 face turns, done slowly, and remembers the cube it leaves", () => {
    const { hold } = started();
    let cube = SOLVED;
    for (const move of FACE_TURNS) {
      cube = applyMove(cube, move);
      hold(camera(cube));
    }
    expect(hold(camera(cube)).log).toEqual(FACE_TURNS);
    // Still right afterwards: the remembered cube followed every turn, including the hidden faces.
    for (const move of ["D", "F'", "L2"] as FaceTurn[]) hold(camera((cube = applyMove(cube, move))));
    expect(hold(camera(cube)).log.slice(-3)).toEqual(["D", "F'", "L2"]);
  });

  it("never counts a half-finished turn that doesn't hold still", () => {
    const { hold } = started();
    const turning = camera(SOLVED).map((c, i) => (i >= 45 && i < 48 ? cls("orange") : c)); // B's top row mid-turn
    hold(turning, SETTLE_MS / 2);
    expect(hold(camera(applyMove(SOLVED, "U"))).log).toEqual(["U"]);
  });

  it("logs two quick turns that never held still between them", () => {
    const { hold } = started();
    expect(hold(camera(applyMoves(SOLVED, ["R", "U"]))).log).toEqual(["R", "U"]);
  });

  it("ignores a brief reading no turn explains, then carries on", () => {
    const { hold } = started();
    const misread = camera(SOLVED).map((c, i) => (i === 46 ? cls("green") : c));
    hold(misread, SETTLE_MS + 100);
    expect(hold(camera(applyMove(SOLVED, "R"))).log).toEqual(["R"]);
  });

  it("marks where it lost track, adds nothing more, and picks up again on a solved cube", () => {
    const { hold } = started();
    const lost = applyMoves(SOLVED, ["R", "U", "R'", "U'"]);
    hold(camera(lost), LOST_MS + 200);
    expect(hold(camera(lost))).toEqual({ status: "lost", log: ["?"] });
    hold(camera(applyMove(lost, "U")));
    expect(hold(camera(SOLVED))).toEqual({ status: "tracking", log: ["?"] });
    expect(hold(camera(applyMove(SOLVED, "F"))).log).toEqual(["?", "F"]);
  });

  it("keeps the same state object while nothing changes", () => {
    const { tracker, hold } = started();
    const before = tracker.state;
    hold(camera(SOLVED));
    expect(tracker.state).toBe(before);
  });
});
