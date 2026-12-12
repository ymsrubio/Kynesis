import type { ColorClass } from "./calibration";
import { applyMoves, stickerIndex, type CubeState, type Face, type FaceTurn } from "./cube";
import { findMove, findTwoMoves, type Finding, type Observation } from "./findMove";
import { createSettler, type Settling } from "./settle";
import { standardCube } from "./standardColors";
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
  | "lost";

export interface TrackerState {
  readonly status: TrackerStatus;
  readonly log: readonly LogEntry[];
}

/** What the tracker made of the last settled reading it checked. */
export type Check =
  /** Waiting: the reading was not a solved cube with its top and the face toward the camera in view. */
  | { readonly kind: "not-solved" }
  /** Waiting: the reading was the solved cube, so tracking started from it. */
  | { readonly kind: "solved" }
  /** Tracking: what `findMove` found. */
  | Finding
  /** Tracking: no single turn fit, but one pair of quick turns did. */
  | { readonly kind: "pair"; readonly moves: readonly [FaceTurn, FaceTurn] }
  /** Tracking: no single turn fit, and pairs that leave different cubes both fit. */
  | { readonly kind: "pair-ambiguous" };

/** Why a turn was or wasn't recorded, for the tracking readout. */
export interface TrackerDetails {
  /** Where the latest reading stands on its way to settling; null before any reading. */
  readonly settling: Settling | null;
  /** The last check on a settled reading; null before any. "unexplained" means neither one turn nor a pair fit. */
  readonly check: Check | null;
}

export interface TurnTracker {
  /** One live reading; returns the new state, the same object when nothing changed. */
  push(observation: Observation, time: number): TrackerState;
  readonly state: TrackerState;
  readonly details: TrackerDetails;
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
export function createTurnTracker(): TurnTracker {
  const settler = createSettler();
  let state: TrackerState = { status: "waiting", log: [] };
  let cube: CubeState | null = null;
  let evaluated: Observation | null = null;
  let unexplained = false;
  let settling: Settling | null = null;
  let check: Check | null = null;

  const update = (status: TrackerStatus, moves: readonly LogEntry[] = []) => {
    if (status !== state.status || moves.length) state = { status, log: [...state.log, ...moves] };
    return state;
  };

  const start = (observation: Observation) => {
    const [top, front] = [solvedFace(observation, "U"), solvedFace(observation, "B")];
    const solved = top !== null && front !== null ? standardCube(top, front) : null;
    check = { kind: solved ? "solved" : "not-solved" };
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
    get details() {
      return { settling, check };
    },
    push(observation, time) {
      const settled = (settling = settler.push(observation, time));
      if (!settled.settled) return state;
      const fresh = settled.observation !== evaluated;
      evaluated = settled.observation;
      if (!cube) return fresh ? start(settled.observation) : state;

      if (fresh) {
        unexplained = false;
        const single = (check = findMove(cube, settled.observation));
        if (single.kind === "move") return follow([single.move]);
        if (single.kind !== "unexplained") return state;
        const pair = findTwoMoves(cube, settled.observation);
        check = pair.kind === "moves" ? { kind: "pair", moves: pair.moves } : pair.kind === "ambiguous" ? { kind: "pair-ambiguous" } : pair;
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
