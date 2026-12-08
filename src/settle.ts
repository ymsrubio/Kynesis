import type { Observation } from "./findMove";

/**
 * How long every sticker must read the same before a reading counts. A turn in progress changes the
 * colors frame to frame, so only a cube held still between turns reads the same for this long; at
 * 3 turns a second or less there is such a pause after each turn.
 */
export const SETTLE_MS = 200;
/** Fewest readings a settled reading rests on, however slowly frames arrive. */
export const SETTLE_READINGS = 3;

export interface Settled {
  readonly observation: Observation;
  /** How long it has read the same, in milliseconds. */
  readonly heldMs: number;
}

export interface Settler {
  /** The reading once it has held for SETTLE_MS over SETTLE_READINGS readings, and on every push while it still holds; otherwise null. */
  push(observation: Observation, time: number): Settled | null;
}

const same = (a: Observation, b: Observation) => a.length === b.length && a.every((c, i) => c === b[i]);

export function createSettler(): Settler {
  let current: Observation | null = null;
  let since = 0;
  let readings = 0;
  return {
    push(observation, time) {
      if (!current || !same(current, observation)) {
        current = observation;
        since = time;
        readings = 0;
      }
      readings++;
      const heldMs = time - since;
      return heldMs >= SETTLE_MS && readings >= SETTLE_READINGS ? { observation: current, heldMs } : null;
    },
  };
}
