# Kynesis

Watches a cuber turn a speedcube through the webcam and logs the moves. All video processing stays in the browser (ADR 0001).

- `npm run dev` / `npm run build`
- `npm test` runs unit (Vitest) and browser (Playwright) tests
- Replay a recorded clip (same-origin path only) instead of the camera: `/?clip=/clips/test-pattern.webm`
- `npm run clips:generate` regenerates the committed test clip (`scripts/generate-clips.mjs`). It needs `npx playwright install chromium` first, and reproduces the clip's content, not identical bytes.

## Cube finder model

The Cube finder runs the MIT-licensed [`joongpa/you-only-cube-once`](https://huggingface.co/joongpa/you-only-cube-once) models in the browser with ONNX Runtime Web (ADR 0004). The model files are not committed.

- `npm run models:convert` downloads both weights from Hugging Face at a pinned revision, checks their SHA-256, and exports them to ONNX in `public/models/` (git ignores it). It needs [uv](https://docs.astral.sh/uv/); `scripts/convert-models.py.lock` pins every Python package.
- Click **Start the Cube finder** on the page. It downloads the models once (about 95 MB; the browser caches them after that), then shows how many frames per second they reach.
- It uses WebGPU when the browser has it and falls back to WASM. Add `?backend=wasm` or `?backend=webgpu` to the URL to measure one.

| File | Hugging Face weights | ONNX | Input |
| --- | --- | --- | --- |
| `cube-pose.onnx` (corners, grid junctions, sticker colors) | `best.pt`, 47.6 MB | 85.0 MB | 288 px |
| `cube-box.onnx` (the whole cube) | `500ExamplesWeights.pt`, 5.5 MB | 10.6 MB | 640 px |
