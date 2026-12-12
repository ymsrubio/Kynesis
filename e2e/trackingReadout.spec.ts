import { expect, test } from "@playwright/test";
import { calibrate, converted, startCalibration } from "./cubeClip";

test.describe("Tracking details, from the generated clip", () => {
  test.beforeEach(() => {
    test.skip(!converted, "models not converted");
    test.setTimeout(300_000);
  });

  test("after calibration, shows live why turns are or aren't recorded, and hides on request", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page);
    const details = page.getByTestId("tracking-details");
    const line = (label: string) => details.locator(`[data-line="${label}"] dd`);
    await expect(details).toBeVisible();
    await expect(line("Still for")).toHaveText(/ ms, (settled|not settled)/, { timeout: 60_000 });
    await expect(line("Changing")).toHaveText(/none|sticker/);
    await expect(line("Tracker")).toHaveText("waiting for the solved cube");
    await expect(line("Seen")).toHaveText(/sticker/);
    // The clip shows only the face toward the camera, never the top, so the settled reading is no solved cube to start from.
    await expect(line("Last check")).toHaveText("not the solved cube with its top and front in view", { timeout: 60_000 });

    await page.getByLabel("Show tracking details").uncheck();
    await expect(details).toBeHidden();
  });
});
