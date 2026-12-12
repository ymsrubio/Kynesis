import { FACES } from "./cube";
import { SETTLE_MS, SETTLE_READINGS } from "./settle";
import { LOST_MS, type Check, type TrackerDetails, type TrackerStatus } from "./turnTracker";

/** A sticker by its face and its place 1 to 9, row by row as `stickerIndex` numbers them: "B6". */
export const stickerName = (index: number) => `${FACES[Math.floor(index / 9)]}${(index % 9) + 1}`;

/** Most changed stickers named on the Changing line; more would only blur it. */
const NAMED = 8;

const STATUS: Record<TrackerStatus, string> = {
  waiting: "waiting for the solved cube",
  tracking: "tracking (recording moves)",
  lost: "lost (waiting for the solved cube again)",
};

function checkText(check: Check | null): string {
  if (!check) return "none yet";
  switch (check.kind) {
    case "not-solved":
      return "not the solved cube with its top and front in view";
    case "solved":
      return "solved cube seen, started tracking";
    case "still":
      return "still (nothing turned)";
    case "move":
      return `move ${check.move}`;
    case "ambiguous":
      return `ambiguous: ${check.candidates.join(", ")}`;
    case "pair":
      return `pair ${check.moves.join(" ")}`;
    case "pair-ambiguous":
      return "unexplained by one move; several pairs fit";
    case "unexplained":
      return "unexplained (no move or pair fits)";
  }
}

export interface ReadoutLine {
  readonly label: string;
  readonly text: string;
}

/**
 * The tracking readout in words: why a turn was or wasn't recorded. Still for and Changing show the
 * live reading on its way to settling (a sticker that keeps changing keeps it from ever settling);
 * Last check shows what the tracker made of the last settled reading.
 */
export function describeTracking(status: TrackerStatus, { settling, check }: TrackerDetails): ReadoutLine[] {
  let still = "no reading yet";
  let changing = "no reading yet";
  let seen = "no reading yet";
  let last = checkText(check);
  if (settling) {
    const held = Math.round(settling.heldMs);
    const short = held >= SETTLE_MS && settling.readings < SETTLE_READINGS ? ` (${settling.readings} of ${SETTLE_READINGS} readings)` : "";
    still = settling.settled ? `${held} ms, settled (needs ${SETTLE_MS} ms)` : `${held} of ${SETTLE_MS} ms, not settled${short}`;

    const n = settling.changed.length;
    const names = settling.changed.slice(0, NAMED).map(stickerName).join(" ") + (n > NAMED ? " …" : "");
    changing = n ? `${n} sticker${n > 1 ? "s" : ""}: ${names}` : "none";

    const perFace = FACES.map((face, f) => [face, settling.observation.slice(9 * f, 9 * f + 9).filter((c) => c !== null).length] as const);
    const total = perFace.reduce((sum, [, k]) => sum + k, 0);
    const faces = perFace.filter(([, k]) => k > 0).map(([face, k]) => `${face} ${k} of 8`);
    seen = total ? `${total} sticker${total > 1 ? "s" : ""} (${faces.join(", ")})` : "no stickers";

    if (status === "tracking" && check?.kind === "unexplained" && settling.settled) last += `, held ${held} of ${LOST_MS} ms before giving up`;
  }
  return [
    { label: "Still for", text: still },
    { label: "Changing", text: changing },
    { label: "Tracker", text: STATUS[status] },
    { label: "Last check", text: last },
    { label: "Seen", text: seen },
  ];
}

export interface TrackingReadoutElements {
  /** Shows or hides the readout, and the rings on changing stickers. */
  toggle: HTMLInputElement;
  /** Holds one line per fact; each line's data-line attribute is its label. */
  list: HTMLElement;
}

export interface TrackingReadout {
  /** Shows the tracker's latest details; returns the stickers to ring on the overlay (none while hidden). */
  show(status: TrackerStatus, details: TrackerDetails): readonly number[];
  /** Clears the readout, as before any reading. */
  clear(): void;
}

/** The tracking readout under the video. Writes a line only when its text changes, so it stays cheap at the video's frame rate. */
export function mountTrackingReadout({ toggle, list }: TrackingReadoutElements): TrackingReadout {
  const rows = new Map<string, HTMLElement>();
  const write = (lines: ReadoutLine[]) => {
    for (const { label, text } of lines) {
      let value = rows.get(label);
      if (!value) {
        const row = document.createElement("div");
        row.dataset.line = label;
        const name = document.createElement("dt");
        name.textContent = label;
        value = document.createElement("dd");
        row.append(name, value);
        list.append(row);
        rows.set(label, value);
      }
      if (value.textContent !== text) value.textContent = text;
    }
  };
  const sync = () => (list.hidden = !toggle.checked);
  toggle.addEventListener("change", sync);
  sync();
  return {
    show(status, details) {
      if (!toggle.checked) return [];
      write(describeTracking(status, details));
      return details.settling?.changed ?? [];
    },
    clear() {
      write(describeTracking("waiting", { settling: null, check: null }));
    },
  };
}
