import { existsSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import type { Rgb } from "../src/calibration";
import type { StickerColor } from "../src/sighting";
import { CLASS_COLORS } from "../src/standardColors";

// Helpers for the generated clip public/clips/cube-faces.webm, which shows one face after another.

// Everything that reads colors needs the Cube finder's converted models, which are not committed
// (npm run models:convert makes them), so those tests skip in CI.
export const converted = existsSync("public/models/cube-pose.onnx") && existsSync("public/models/cube-box.onnx");
export const CLIP = "/?clip=/clips/cube-faces.webm&backend=wasm";
/** The generated clip's faces, in order (scripts/generate-clips.mjs), as standard colors. */
export const FACES: Rgb[] = [[255, 255, 255], [0, 158, 96], [196, 30, 58], [0, 81, 186], [255, 88, 0], [255, 213, 0]];
/** The color of each of the clip's faces, in clip order. */
export const FACE_COLORS: StickerColor[] = ["white", "green", "red", "blue", "orange", "yellow"];
/** Which of the clip's faces has `color`. */
export const faceOf = (color: StickerColor) => FACE_COLORS.indexOf(color);
/** Each face slides in for 8 frames and is held for 20, at 15 fps. */
export const SEGMENT_S = 28 / 15;
export const HELD_S = 1.2;

const parseHex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const slot = (page: Page, i: number) => page.locator(`[data-slot="${i}"]`);
export const prompt = (page: Page) => page.locator("#calibration-prompt");

/** Holds the clip still at `seconds`, like a cuber holding the cube still. */
export async function holdAt(page: Page, seconds: number) {
  await page.locator("#feed").evaluate((v: HTMLVideoElement, t) => {
    v.pause();
    v.currentTime = t;
  }, seconds);
}
/** Holds face `i` of the clip toward the camera. */
export const showFace = (page: Page, i: number) => holdAt(page, i * SEGMENT_S + HELD_S);

export async function startCalibration(page: Page) {
  await page.goto(CLIP);
  await expect(page.locator("#status")).toHaveAttribute("data-state", "playing");
  await page.getByRole("button", { name: "Start calibration" }).click();
}

export async function learnedColors(page: Page): Promise<Rgb[]> {
  const out: Rgb[] = [];
  for (let i = 0; i < 6; i++) out.push(parseHex((await slot(page, i).getAttribute("data-color"))!));
  return out;
}

/** Shows each face as Calibration asks for it, waiting for each capture. */
export async function calibrate(page: Page) {
  for (const [n, color] of CLASS_COLORS.entries()) {
    await expect(prompt(page)).toHaveAttribute("data-asking", color, { timeout: 150_000 });
    await showFace(page, faceOf(color));
    await expect(slot(page, n)).toHaveAttribute("data-color", /#/, { timeout: 150_000 });
  }
  await expect(prompt(page)).toHaveAttribute("data-state", "done");
}
