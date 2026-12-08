import { expect, test } from "@playwright/test";
import { deltaE, rgbToLab } from "../src/calibration";
import { CLASS_COLORS } from "../src/standardColors";
import { calibrate, converted, faceOf, FACES, holdAt, learnedColors, prompt, showFace, slot, startCalibration } from "./cubeClip";

const notice = (page: import("@playwright/test").Page) => page.locator("#calibration-notice");

test.describe("Calibration on the Cube finder, from the generated clip", () => {
  test.beforeEach(() => {
    test.skip(!converted, "models not converted");
    test.setTimeout(300_000);
  });

  test("learns six distinct colors, each in the swatch of the color it asked for", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page);
    const learned = await learnedColors(page);
    learned.forEach((rgb, n) => {
      const d = FACES.map((s) => deltaE(rgbToLab(rgb), rgbToLab(s)));
      expect(d.indexOf(Math.min(...d))).toBe(faceOf(CLASS_COLORS[n])); // under mild lighting change
      expect(Math.min(...d)).toBeLessThan(35);
    });
  });

  test("asks for each color by name, one at a time, with lettered swatches", async ({ page }) => {
    await startCalibration(page);
    await expect(prompt(page)).toHaveAttribute("data-asking", "white");
    await expect(prompt(page)).toContainText("Show the WHITE face");
    await expect(page.getByRole("listitem", { name: "White" })).toHaveText("W");
    await showFace(page, faceOf("white"));
    await expect(prompt(page)).toHaveAttribute("data-asking", "yellow", { timeout: 150_000 });
    await expect(prompt(page)).toContainText("Show the YELLOW face");
    await expect(slot(page, 1)).not.toHaveAttribute("data-color", /#/);
  });

  test("says what it sees when another face is shown, and only uses it if held still for a few more seconds", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, faceOf("red")); // asked for white
    await expect(notice(page)).toContainText("That looks like red. Show the white face.", { timeout: 150_000 });
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
    // The fallback for a model that misnames colors in odd light: holding still uses the face anyway.
    await expect(slot(page, 0)).toHaveAttribute("data-color", /#/, { timeout: 60_000 });
    await expect(prompt(page)).toHaveAttribute("data-asking", "yellow");
  });

  test("says so when no face is toward the camera", async ({ page }) => {
    await startCalibration(page);
    await holdAt(page, 0); // the first face is still off the left edge
    await expect(notice(page)).toContainText("Turn a face toward the camera", { timeout: 150_000 });
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
  });

  test("never captures a face it already has, however long it is held", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, faceOf("white"));
    await expect(prompt(page)).toHaveAttribute("data-asking", "yellow", { timeout: 150_000 });
    await expect(notice(page)).toContainText("That looks like white. Show the yellow face.");
    await expect(notice(page)).toContainText("already captured", { timeout: 60_000 });
    await expect(slot(page, 1)).not.toHaveAttribute("data-color", /#/);
  });

  test("can be redone, and is gone after a reload", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page);

    await holdAt(page, 0); // a face still held up would be captured again at once
    await page.getByRole("button", { name: "Recalibrate" }).click();
    await expect(prompt(page)).toHaveAttribute("data-asking", "white");
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);

    await page.reload();
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
  });

  test("can be restarted midway, dropping the faces captured so far", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, faceOf("white"));
    await expect(prompt(page)).toHaveAttribute("data-asking", "yellow", { timeout: 150_000 });

    await holdAt(page, 0);
    await page.getByRole("button", { name: "Restart" }).click();
    await expect(prompt(page)).toHaveAttribute("data-asking", "white");
    await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
    await calibrate(page);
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
  await expect(notice(page)).toContainText("Cube finder is not running");
  await expect(slot(page, 0)).not.toHaveAttribute("data-color", /#/);
});
