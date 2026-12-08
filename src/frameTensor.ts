/** A square part of the video frame, in frame pixels, that a model looks at. It may reach past the frame's edges. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly side: number;
}

/** The square around the whole frame, centred, so the frame fits without stretching. */
export function wholeFrame(width: number, height: number): Region {
  const side = Math.max(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

/** Where a point at (`px`, `py`) in a `size` px model input showing `region` sits in the video frame. */
export function inFrame(region: Region, size: number, px: number, py: number): { x: number; y: number } {
  const scale = region.side / size;
  return { x: region.x + px * scale, y: region.y + py * scale };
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

/** Grey the models were trained with where the picture has no content. */
const PAD = "rgb(114,114,114)";

/** Draws `region` of the current video frame into a `size` square, grey past the frame's edges, and returns it as model input. */
export function regionToTensor(video: HTMLVideoElement, canvas: HTMLCanvasElement, region: Region, size: number): Float32Array {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const scale = size / region.side;
  ctx.fillStyle = PAD;
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(video, -region.x * scale, -region.y * scale, video.videoWidth * scale, video.videoHeight * scale);
  return rgbaToTensor(ctx.getImageData(0, 0, size, size).data);
}
