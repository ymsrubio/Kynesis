import { describe, expect, it } from "vitest";
import { applyMove, applyMoves, FACE_TURNS, type CubeState, type FaceTurn } from "../src/cube";
import { CAMERA_VIEW, observe, type Observation } from "../src/findMove";
import { SETTLE_MS } from "../src/settle";
import { classOf as cls, standardCube } from "../src/standardColors";
import { createTurnTracker, LOST_MS, type TurnTracker } from "../src/turnTracker";

/** The solved cube held white up, blue toward the camera. */
const SOLVED = standardCube(cls("white"), cls("blue"))!;

/** What live reading gives: only U and B in view, and never a center. */
const camera = (cube: CubeState): Observation => observe(cube, CAMERA_VIEW).map((c, i) => (i % 9 === 4 ? null : c));

/** Feeds the tracker like the video does, a reading every 20 ms. */
function driver() {
  const tracker: TurnTracker = createTurnTracker();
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

  describe("details, for the tracking readout", () => {
    it("has no check before any reading settles, and shows how long the live reading has held", () => {
      const { tracker } = driver();
      expect(tracker.details).toEqual({ settling: null, check: null });
      tracker.push(camera(SOLVED), 0);
      tracker.push(camera(SOLVED), 50);
      expect(tracker.details.settling).toMatchObject({ heldMs: 50, settled: false });
      expect(tracker.details.check).toBeNull();
    });

    it("says when a settled reading is not yet a solved cube to start from", () => {
      const { tracker, hold } = driver();
      hold(camera(applyMove(SOLVED, "R")));
      expect(tracker.details.check).toEqual({ kind: "not-solved" });
      hold(camera(SOLVED));
      expect(tracker.details.check).toEqual({ kind: "solved" });
    });

    it("reports each check on a settled reading", () => {
      const { tracker, hold } = started();
      hold(camera(SOLVED).map((c, i) => (i === 46 ? null : c))); // one sticker hidden: nothing turned
      expect(tracker.details.check).toEqual({ kind: "still" });
      hold(camera(applyMove(SOLVED, "R")));
      expect(tracker.details.check).toEqual({ kind: "move", move: "R" });
      hold(camera(applyMoves(SOLVED, ["R", "U", "F"])));
      expect(tracker.details.check).toEqual({ kind: "pair", moves: ["U", "F"] });
    });

    it("lists the candidates when more than one explanation fits", () => {
      const { tracker, hold } = started();
      hold(observe(SOLVED, ["B"]).map((c, i) => (i % 9 === 4 ? null : c))); // only B in view: a D turn is out of sight
      expect(tracker.details.check).toMatchObject({ kind: "ambiguous" });
      const check = tracker.details.check;
      expect(check?.kind === "ambiguous" && check.candidates).toContain("still");
    });

    it("says when no move or pair explains a reading", () => {
      const { tracker, hold } = started();
      hold(camera(applyMoves(SOLVED, ["R", "U", "R'", "U'"])));
      expect(tracker.details.check).toEqual({ kind: "unexplained" });
    });
  });
});
