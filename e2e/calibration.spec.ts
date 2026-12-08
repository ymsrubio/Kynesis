import { expect, test } from "@playwright/test";
import { deltaE, rgbToLab } from "../src/calibration";
import { calibrate, converted, FACES, holdAt, learnedColors, prompt, showFace, slot, startCalibration } from "./cubeClip";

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
