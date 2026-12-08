import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { deltaE, rgbToLab, type Rgb } from "../src/calibration";

// Calibration reads colors where the Cube finder says the stickers are, so it needs the converted
// models, which are not committed (npm run models:convert makes them). CI checks the missing case.
const converted = existsSync("public/models/cube-pose.onnx") && existsSync("public/models/cube-box.onnx");
const CLIP = "/?clip=/clips/cube-faces.webm&backend=wasm";
/** The generated clip's faces, in order (scripts/generate-clips.mjs), as standard colors. */
const FACES: Rgb[] = [[255, 255, 255], [0, 158, 96], [196, 30, 58], [0, 81, 186], [255, 88, 0], [255, 213, 0]];
/** Each face slides in for 8 frames and is held for 20, at 15 fps. */
const SEGMENT_S = 28 / 15;
const HELD_S = 1.2;

const parseHex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const slot = (page: Page, i: number) => page.locator(`[data-slot="${i}"]`);
const prompt = (page: Page) => page.locator("#calibration-prompt");

/** Holds the clip still at `seconds`, like a cuber holding the cube still. */
async function holdAt(page: Page, seconds: number) {
  await page.locator("#feed").evaluate((v: HTMLVideoElement, t) => {
    v.pause();
    v.currentTime = t;
  }, seconds);
}
/** Holds face `i` of the clip toward the camera. */
const showFace = (page: Page, i: number) => holdAt(page, i * SEGMENT_S + HELD_S);

async function startCalibration(page: Page) {
  await page.goto(CLIP);
  await expect(page.locator("#status")).toHaveAttribute("data-state", "playing");
  await page.getByRole("button", { name: "Start calibration" }).click();
}

async function learnedColors(page: Page): Promise<Rgb[]> {
  const out: Rgb[] = [];
  for (let i = 0; i < 6; i++) out.push(parseHex((await slot(page, i).getAttribute("data-color"))!));
  return out;
}

/** Shows the faces in `order`, waiting for each capture. */
async function calibrate(page: Page, order: readonly number[]) {
  for (const [n, face] of order.entries()) {
    await showFace(page, face);
    await expect(slot(page, n)).toHaveAttribute("data-color", /#/, { timeout: 150_000 });
  }
  await expect(prompt(page)).toHaveAttribute("data-state", "done");
}

test.describe("Calibration on the Cube finder, from the generated clip", () => {
  test.beforeEach(() => {
    test.skip(!converted, "models not converted");
    test.setTimeout(300_000);
  });

  for (const order of [[0, 1, 2, 3, 4, 5], [3, 0, 5, 1, 4, 2]]) {
    test(`learns six distinct colors, one per face, shown in the order ${order.join("")}`, async ({ page }) => {
      await startCalibration(page);
      await calibrate(page, order);
      const learned = await learnedColors(page);
      learned.forEach((rgb, n) => {
        const d = FACES.map((s) => deltaE(rgbToLab(rgb), rgbToLab(s)));
        expect(d.indexOf(Math.min(...d))).toBe(order[n]); // the color of the face shown, under mild lighting change
        expect(Math.min(...d)).toBeLessThan(35);
      });
    });
  }

  test("asks for faces one at a time", async ({ page }) => {
    await startCalibration(page);
    await expect(prompt(page)).toContainText("Face 1 of 6");
    await showFace(page, 0);
    await expect(prompt(page)).toContainText("Face 2 of 6", { timeout: 150_000 });
    await expect(slot(page, 1)).not.toHaveAttribute("data-color", /#/);
  });

  test("says so when no face is toward the camera", async ({ page }) => {
    await startCalibration(page);
    await holdAt(page, 0); // the first face is still off the left edge
    await expect(page.locator("#calibration-notice")).toContainText("Turn a face toward the camera", { timeout: 150_000 });
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
  });

  test("says so when a face it already has is shown again", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, 2);
    await expect(prompt(page)).toContainText("Face 2 of 6", { timeout: 150_000 });
    await expect(page.locator("#calibration-notice")).toContainText("already captured");
  });

  test("can be redone, and is gone after a reload", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page, [0, 1, 2, 3, 4, 5]);

    await holdAt(page, 0); // a face still held up would be captured again at once
    await page.getByRole("button", { name: "Recalibrate" }).click();
    await expect(prompt(page)).toContainText("Face 1 of 6");
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);

    await page.reload();
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
  });

  test("can be restarted midway, dropping the faces captured so far", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, 0);
    await expect(prompt(page)).toContainText("Face 2 of 6", { timeout: 150_000 });

    await holdAt(page, 0);
    await page.getByRole("button", { name: "Restart" }).click();
    await expect(prompt(page)).toContainText("Face 1 of 6");
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
    await calibrate(page, [5, 4, 3, 2, 1, 0]);
  });

  test("starts the Cube finder, so one click is enough", async ({ page }) => {
    await startCalibration(page);
    await expect(page.getByRole("button", { name: "Start the Cube finder" })).toBeDisabled();
    await expect(page.locator("#finder-speed")).toHaveAttribute("data-state", "running", { timeout: 150_000 });
  });
});

test("says calibration cannot read colors when the Cube finder model is missing", async ({ page }) => {
  test.skip(converted, "models are converted");
  await startCalibration(page);
  await expect(page.locator("#finder-speed")).toHaveAttribute("data-state", "error");
  await expect(page.locator("#calibration-notice")).toContainText("Cube finder is not running");
  await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
});
