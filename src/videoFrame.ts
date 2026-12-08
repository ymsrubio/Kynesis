import type { Frame } from "./stickerColor";

/** The video's current frame as RGBA pixels, drawn through `canvas`. */
export function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): Frame {
  const { videoWidth: width, videoHeight: height } = video;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}
