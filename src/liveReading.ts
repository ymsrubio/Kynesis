import { calibrationStore } from "./calibrationStore";
import type { FinderResult } from "./cubeFinder";
import type { FinderRunner } from "./finderUi";
import { createDarkWatch, isTooDark } from "./lighting";
import { drawFinderResult } from "./pointOverlay";
import type { Observation } from "./findMove";
import { readStickers, toObservation } from "./stickerReading";
import { grabFrame } from "./videoFrame";

/**
 * Draws the Cube finder's latest Sighting over the video on every display frame. Once there is a
 * Calibration, it also reads every seen sticker's color from that frame (ADR 0004: the model is
 * slower than the video, so colors are read at the last known places between its runs) and shows it.
 *
 * The overlay's data-observation attribute holds the reading as the move engine takes it: 54
 * characters in cube.ts order, the color class 0-5 or "." for a sticker not seen (and for every
 * center, which the move engine never needs). data-disagree
 * counts the stickers where the model named another color; data-reads counts frames read.
 * `onObservation` gets each frame's reading, with the time it was read, and may return stickers (by
 * `stickerIndex`) to ring on the overlay. `onDark` hears, on every display frame, whether to show the
 * too-dark notice: once the seen stickers have stayed too dark to read for a moment (never without a Calibration).
 */
export function mountLiveReading(
  video: HTMLVideoElement,
  overlay: HTMLCanvasElement,
  finder: FinderRunner,
  onObservation: (observation: Observation, time: number) => readonly number[] | void = () => {},
  onDark: (dark: boolean) => void = () => {},
): void {
  const canvas = document.createElement("canvas");
  let latest: FinderResult | null = null;
  let drawn: FinderResult | null | undefined;
  let reads = 0;
  const darkWatch = createDarkWatch();
  finder.listen((status) => {
    latest = status.state === "running" ? status.result : null;
  });

  const frame = () => {
    requestAnimationFrame(frame);
    const calibration = calibrationStore.get();
    const ready = video.readyState >= 2 && video.videoWidth > 0;
    if (!calibration || !latest || !ready) {
      delete overlay.dataset.observation;
      if (drawn !== latest) drawFinderResult(overlay, video.videoWidth, video.videoHeight, latest);
      drawn = latest;
      // Nothing can be read: no Calibration, the Cube finder stopped, or no video. Not a lighting problem.
      darkWatch.reset();
      onDark(false);
      return;
    }
    const reading = readStickers(latest.sighting, grabFrame(video, canvas), calibration);
    const seen = reading.faces.flatMap((f) => f.stickers.flatMap((s) => (s.seen ? [s.rgb] : [])));
    onDark(darkWatch.push(seen.length ? isTooDark(seen) : null, performance.now()));
    const observation = toObservation(reading);
    const ringed = onObservation(observation, performance.now()) ?? [];
    drawFinderResult(overlay, video.videoWidth, video.videoHeight, latest, { reading, calibration, ringed });
    drawn = undefined; // redraw from the model alone once the Calibration is gone
    overlay.dataset.observation = observation.map((c) => (c === null ? "." : String(c))).join("");
    overlay.dataset.disagree = String(reading.faces.reduce((n, f) => n + f.stickers.filter((s) => s.seen && !s.agrees).length, 0));
    overlay.dataset.reads = String(++reads);
  };
  requestAnimationFrame(frame);
}
