/** Where a frame lands inside a square model input after scaling it to fit without stretching. */
export interface Letterbox {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Scales a `srcW` x `srcH` frame to fit a `size` square, centred, leaving bars on the short side. */
export function letterbox(srcW: number, srcH: number, size: number): Letterbox {
  const scale = Math.min(size / srcW, size / srcH);
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);
  return { scale, x: Math.floor((size - width) / 2), y: Math.floor((size - height) / 2), width, height };
}

/** RGBA pixels to the model's input layout: a red plane, then green, then blue, each scaled to 0..1. */
export function rgbaToTensor(rgba: ArrayLike<number>): Float32Array {
  const n = rgba.length / 4;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i] = rgba[i * 4] / 255;
    out[n + i] = rgba[i * 4 + 1] / 255;
    out[2 * n + i] = rgba[i * 4 + 2] / 255;
  }
  return out;
}

/** Grey the models were trained with in the letterbox bars. */
const PAD = "rgb(114,114,114)";

/** Draws the current video frame letterboxed into a `size` square and returns it as model input. */
export function frameToTensor(video: HTMLVideoElement, canvas: HTMLCanvasElement, size: number): Float32Array {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const box = letterbox(video.videoWidth, video.videoHeight, size);
  ctx.fillStyle = PAD;
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(video, box.x, box.y, box.width, box.height);
  return rgbaToTensor(ctx.getImageData(0, 0, size, size).data);
}
