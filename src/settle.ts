import type { Observation } from "./findMove";

/**
 * How long every sticker must read the same before a reading counts. A turn in progress changes the
 * colors frame to frame, so only a cube held still between turns reads the same for this long; at
 * 3 turns a second or less there is such a pause after each turn.
 */
export const SETTLE_MS = 200;
/** Fewest readings a settled reading rests on, however slowly frames arrive. */
export const SETTLE_READINGS = 3;

/** Where the live reading stands on its way to counting. */
export interface Settling {
  /** The reading now. */
  readonly observation: Observation;
  /** How long it has read the same, in milliseconds. */
  readonly heldMs: number;
  /** How many readings in a row it has read the same. */
  readonly readings: number;
  /** Whether it has held for SETTLE_MS over SETTLE_READINGS readings, so it counts. */
  readonly settled: boolean;
  /** The stickers (by `stickerIndex`) that read differently in the previous reading. */
  readonly changed: readonly number[];
}

export interface Settler {
  /** Takes one reading and says how close it is to counting. */
  push(observation: Observation, time: number): Settling;
}

const NONE: readonly number[] = [];

/** The stickers where `a` and `b` read differently. */
function differences(a: Observation, b: Observation): readonly number[] {
  const out: number[] = [];
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) out.push(i);
  return out;
}

export function createSettler(): Settler {
  let current: Observation | null = null;
  let since = 0;
  let readings = 0;
  return {
    push(observation, time) {
      const changed = current ? differences(current, observation) : NONE;
      if (!current || changed.length) {
        current = observation;
        since = time;
        readings = 0;
      }
      readings++;
      const heldMs = time - since;
      const settled = heldMs >= SETTLE_MS && readings >= SETTLE_READINGS;
      return { observation: current, heldMs, readings, settled, changed };
    },
  };
}
