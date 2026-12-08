import type { ColorClass } from "./calibration";
import { applyMoves, stickerIndex, type CubeState, type Face, type FaceTurn } from "./cube";
import { findMove, findTwoMoves, type Observation } from "./findMove";
import { createSettler } from "./settle";
import type { StickerColor } from "./sighting";
import { hasStandardColors, standardCube } from "./standardColors";
import { MIN_OUTER_SEEN } from "./stickerColor";

/**
 * How long a reading no turn explains must hold before Kynesis gives up on the remembered cube. A
 * reading caught mid-turn or misread for a moment is shorter; a cuber pausing after Kynesis missed
 * a turn is longer.
 */
export const LOST_MS = 1000;

/** One Move log entry: a Face turn, or "?" where Kynesis lost track of the cube. */
export type LogEntry = FaceTurn | "?";

export type TrackerStatus =
  /** No remembered cube yet: waiting to see the solved cube's top and the face toward the camera. */
  | "waiting"
  | "tracking"
  /** Lost track of the cube; waiting for it to be solved again. */
  | "lost"
  /** Calibration's colors are not the standard six, so the hidden faces can't be placed. */
  | "unknown-colors";

export interface TrackerState {
  readonly status: TrackerStatus;
  readonly log: readonly LogEntry[];
}

export interface TurnTracker {
  /** One live reading; returns the new state, the same object when nothing changed. */
  push(observation: Observation, time: number): TrackerState;
  readonly state: TrackerState;
}

const OUTER = [0, 1, 2, 3, 5, 6, 7, 8];

/** The one color every seen outer sticker of `face` shows, if at least MIN_OUTER_SEEN are seen. */
function solvedFace(observation: Observation, face: Face): ColorClass | null {
  const seen = OUTER.map((i) => observation[stickerIndex(face, Math.floor(i / 3), i % 3)]).filter((c) => c !== null);
  return seen.length >= MIN_OUTER_SEEN && seen.every((c) => c === seen[0]) ? seen[0] : null;
}

/**
 * Remembers the whole cube and finds each Face turn by comparing it with settled live readings (#4).
 * It starts from the solved cube once it sees its top and the face toward the camera, placing the
 * other four faces by the standard color scheme. When no turn or pair of quick turns explains a
 * reading that holds for LOST_MS, it logs "?" rather than guess, and starts over the next time it
 * sees a solved cube, which happens at the end of every solve.
 */
export function createTurnTracker(names: readonly (StickerColor | null)[]): TurnTracker {
  const settler = createSettler();
  let state: TrackerState = { status: "waiting", log: [] };
  let cube: CubeState | null = null;
  let evaluated: Observation | null = null;
  let unexplained = false;

  const update = (status: TrackerStatus, moves: readonly LogEntry[] = []) => {
    if (status !== state.status || moves.length) state = { status, log: [...state.log, ...moves] };
    return state;
  };

  const start = (observation: Observation) => {
    const [top, front] = [solvedFace(observation, "U"), solvedFace(observation, "B")];
    if (top === null || front === null) return state;
    if (!hasStandardColors(names)) return update("unknown-colors");
    const solved = standardCube(names, top, front);
    if (!solved) return state;
    cube = solved;
    return update("tracking");
  };

  const follow = (moves: readonly FaceTurn[]) => {
    cube = applyMoves(cube!, moves);
    return update("tracking", moves);
  };

  return {
    get state() {
      return state;
    },
    push(observation, time) {
      const settled = settler.push(observation, time);
      if (!settled || state.status === "unknown-colors") return state;
      const fresh = settled.observation !== evaluated;
      evaluated = settled.observation;
      if (!cube) return fresh ? start(settled.observation) : state;

      if (fresh) {
        unexplained = false;
        const single = findMove(cube, settled.observation);
        if (single.kind === "move") return follow([single.move]);
        if (single.kind !== "unexplained") return state;
        const pair = findTwoMoves(cube, settled.observation);
        if (pair.kind === "moves") return follow(pair.moves);
        unexplained = pair.kind === "unexplained";
      }
      if (unexplained && settled.heldMs >= LOST_MS) {
        cube = null;
        unexplained = false;
        return update("lost", ["?"]);
      }
      return state;
    },
  };
}
