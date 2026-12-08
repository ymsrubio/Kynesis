import { expect, test } from "@playwright/test";
import { calibrate, converted, showFace, startCalibration } from "./cubeClip";

// The generated clip shows one face at a time toward the camera and never turns a layer, so here
// the Move log can only be checked for staying empty. Turns are checked in tests/turnTracker.test.ts;
// replaying the owner's recorded turning clips waits on #25.
test.describe("Move log, from the generated clip", () => {
  test.beforeEach(() => {
    test.skip(!converted, "models not converted");
    test.setTimeout(300_000);
  });

  test("after calibration, asks for the solved cube's top and front, and adds nothing while the cube is held still", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page, [0, 1, 2, 3, 4, 5]);
    const status = page.locator("#moves-status");
    // The clip shows only the face toward the camera, never the top, so Kynesis keeps waiting.
    await expect(status).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
    await expect(status).toHaveText(/top and the face toward it/);
    for (const face of [2, 4]) {
      await showFace(page, face);
      await page.waitForTimeout(2000);
    }
    await expect(status).toHaveAttribute("data-state", "waiting");
    await expect(page.getByTestId("move-log").locator("li")).toHaveCount(0);
  });
});
