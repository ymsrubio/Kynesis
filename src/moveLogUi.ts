import { calibrationStore, type LearnedColors } from "./calibrationStore";
import type { Observation } from "./findMove";
import { createTurnTracker, type TrackerState, type TrackerStatus, type TurnTracker } from "./turnTracker";

const MESSAGES: Record<TrackerStatus, string> = {
  waiting: "Hold the solved cube so the camera sees its top and the face toward it. Moves are recorded from there.",
  tracking: "Recording moves.",
  lost: "Lost track of the cube (marked ? below). Moves will be recorded again once the camera sees the cube solved.",
  "unknown-colors":
    "These colors don't match the standard color scheme (white opposite yellow, red opposite orange, blue opposite green), so moves can't be followed. Try recalibrating in brighter light.",
};

export interface MoveLogElements {
  list: HTMLOListElement;
  empty: HTMLElement;
  status: HTMLElement;
}

/**
 * The Move log: feeds each live reading to a turn tracker and shows what it finds. A new Calibration
 * starts a new Move log (GLOSSARY: one Calibration covers every Move log until recalibration).
 * Returns the function that takes each reading.
 */
export function mountMoveLog(els: MoveLogElements): (observation: Observation, time: number) => void {
  let learned: LearnedColors | null = null;
  let tracker: TurnTracker | null = null;
  let shown: TrackerState | null = null;

  const render = (state: TrackerState) => {
    for (const entry of state.log.slice(els.list.children.length)) {
      const item = document.createElement("li");
      item.textContent = entry;
      if (entry === "?") item.className = "lost";
      els.list.append(item);
    }
    els.empty.hidden = state.log.length > 0;
    els.status.textContent = MESSAGES[state.status];
    els.status.dataset.state = state.status;
  };

  return (observation, time) => {
    const current = calibrationStore.get();
    if (current !== learned) {
      learned = current;
      tracker = current && createTurnTracker(current.names);
      els.list.replaceChildren();
      shown = null;
      if (tracker) render(tracker.state);
    }
    if (!tracker) return;
    const state = tracker.push(observation, time);
    if (state !== shown) render((shown = state));
  };
}
