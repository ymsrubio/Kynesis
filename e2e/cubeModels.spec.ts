import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The converted models are not committed (npm run models:convert makes them), so CI checks the missing case.
const converted = existsSync("public/models/cube-pose.onnx") && existsSync("public/models/cube-box.onnx");
const CLIP = "/?clip=/clips/cube-faces.webm";

test("runs the Cube finder model on the video and shows its speed", async ({ page }) => {
  test.skip(!converted, "models not converted");
  test.setTimeout(180_000);
  await page.goto(`${CLIP}&backend=wasm`);
  await page.getByRole("button", { name: "Start the Cube finder" }).click();
  const readout = page.locator("#finder-speed");
  await expect(readout).toHaveAttribute("data-state", "running", { timeout: 150_000 });
  await expect(readout).toHaveAttribute("data-backend", "wasm");
  expect(Number(await readout.getAttribute("data-fps"))).toBeGreaterThan(0);
  await expect(readout).toContainText("fps on WASM");
});

test("draws the points it finds over the generated clip's cube face", async ({ page }) => {
  test.skip(!converted, "models not converted");
  test.setTimeout(180_000);
  await page.goto(`${CLIP}&backend=wasm`);
  await page.getByRole("button", { name: "Start the Cube finder" }).click();
  const overlay = page.locator("#finder-overlay");
  // A held face shows 25 points: 9 stickers, 4 corners, 8 corner-edges, 4 corner-edge-centers.
  await expect.poll(async () => Number(await overlay.getAttribute("data-points")), { timeout: 150_000 }).toBeGreaterThanOrEqual(20);
  const size = await overlay.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  const feed = await page.locator("#feed").evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight]);
  expect(size).toEqual(feed);
});

test("does not download the model until the cuber starts the Cube finder", async ({ page }) => {
  const modelRequests: string[] = [];
  page.on("request", (r) => void (r.url().includes("/models/") && modelRequests.push(r.url())));
  await page.goto(CLIP);
  await expect(page.locator("#status")).toHaveAttribute("data-state", "playing");
  expect(modelRequests).toEqual([]);
  await expect(page.locator("#finder-speed")).toBeEmpty();
});

test("says how to get the model when it is missing", async ({ page }) => {
  test.skip(converted, "models are converted");
  await page.goto(CLIP);
  await page.getByRole("button", { name: "Start the Cube finder" }).click();
  const readout = page.locator("#finder-speed");
  await expect(readout).toHaveAttribute("data-state", "error");
  await expect(readout).toContainText("npm run models:convert");
});
