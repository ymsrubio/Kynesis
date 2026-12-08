import { expect, test } from "@playwright/test";
import { stickerIndex } from "../src/cube";
import { classOf } from "../src/standardColors";
import { calibrate, converted, FACE_COLORS, holdAt, showFace, startCalibration } from "./cubeClip";

const overlay = (page: import("@playwright/test").Page) => page.locator("#finder-overlay");
/** The nine B entries of the overlay's Observation string. */
const faceB = (obs: string) => obs.slice(stickerIndex("B", 0, 0), stickerIndex("B", 0, 0) + 9);

test.describe("Live sticker reading, from the generated clip", () => {
  test.beforeEach(() => {
    test.skip(!converted, "models not converted");
    test.setTimeout(300_000);
  });

  test("reads nothing until calibrated", async ({ page }) => {
    await startCalibration(page);
    await showFace(page, 0);
    await expect(overlay(page)).toHaveAttribute("data-faces", "B", { timeout: 150_000 });
    await expect(overlay(page)).not.toHaveAttribute("data-observation", /./);
  });

  test("reads every outer sticker of the face toward the camera as its calibrated color, agreeing with the model", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page);
    for (const face of [2, 4, 0]) {
      const cls = classOf(FACE_COLORS[face]);
      await showFace(page, face);
      // The clip's cube is solved: all eight outer stickers read as the face's class. The center is left out.
      await expect.poll(async () => faceB((await overlay(page).getAttribute("data-observation")) ?? ""), { timeout: 60_000 })
        .toBe(`${cls}`.repeat(4) + "." + `${cls}`.repeat(4));
      // Until the model runs on the new face, its names are the old face's, so wait for it to catch up.
      // Face 0 is white with a logo on its center: the overlay may flag that one sticker, never more.
      await expect
        .poll(async () => Number(await overlay(page).getAttribute("data-disagree")), { timeout: 60_000 })
        .toBeLessThanOrEqual(face === 0 ? 1 : 0);
      const obs = (await overlay(page).getAttribute("data-observation"))!;
      expect(obs.replace(faceB(obs), "")).toMatch(/^\.+$/); // only B is in view
    }
  });

  test("reads colors on frames where the model did not run", async ({ page }) => {
    await startCalibration(page);
    await calibrate(page);
    await holdAt(page, 2 * 28 / 15 + 1.2);
    const reads = async () => Number(await overlay(page).getAttribute("data-reads"));
    const r0 = await reads();
    await page.waitForTimeout(2000);
    const perSecond = ((await reads()) - r0) / 2;
    const finderFps = Number(await page.locator("#finder-speed").getAttribute("data-fps"));
    expect(perSecond).toBeGreaterThan(2 * finderFps);
  });
});
