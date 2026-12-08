import type * as Ort from "onnxruntime-web/webgpu";
import type { Backend } from "./backend";
import { frameToTensor } from "./frameTensor";
import { fetchModel, openModelCache } from "./modelCache";

/** The converted models (scripts/convert-models.py) and the square input size each was exported at. */
export const MODEL_FILES = {
  /** Finds the whole cube in the frame. */
  box: { url: "/models/cube-box.onnx", size: 640 },
  /** Marks the cube's corners, grid junctions and colored stickers. */
  pose: { url: "/models/cube-pose.onnx", size: 288 },
} as const;

/** What one run of both models returned, and how long each took. */
export interface ModelRun {
  /** Raw box-model output, shape [1, 5, 8400]: x, y, w, h, cube score per candidate. */
  readonly box: Float32Array;
  /** Raw pose-model output, shape [1, 16, 1701]: x, y, w, h, 9 class scores, keypoint x, y, visibility. */
  readonly pose: Float32Array;
  readonly boxMs: number;
  readonly poseMs: number;
}

export interface CubeModels {
  readonly backend: Backend;
  /** Runs both models on the video's current frame. */
  run(video: HTMLVideoElement): Promise<ModelRun>;
}

async function runModel(ort: typeof Ort, session: Ort.InferenceSession, input: Float32Array, size: number) {
  const start = performance.now();
  const feeds = { [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, size, size]) };
  const results = await session.run(feeds);
  const output = results[session.outputNames[0]];
  const data = (await output.getData()) as Float32Array;
  output.dispose();
  return { data, ms: performance.now() - start };
}

/** Loads both models on the first backend in `order` that can run them. */
export async function loadCubeModels(order: readonly Backend[]): Promise<CubeModels> {
  // A separate chunk: ONNX Runtime starts its worker threads from its own script file, which must not be the page's.
  const ort = await import("onnxruntime-web/webgpu");
  const cache = await openModelCache();
  const [boxBytes, poseBytes] = await Promise.all([
    fetchModel(MODEL_FILES.box.url, cache),
    fetchModel(MODEL_FILES.pose.url, cache),
  ]);
  let lastError: unknown = new Error("No backend to try");
  for (const backend of order) {
    try {
      const options: Ort.InferenceSession.SessionOptions = { executionProviders: [backend] };
      const box = await ort.InferenceSession.create(new Uint8Array(boxBytes), options);
      const pose = await ort.InferenceSession.create(new Uint8Array(poseBytes), options);
      const canvas = document.createElement("canvas");
      return {
        backend,
        async run(video) {
          const b = await runModel(ort, box, frameToTensor(video, canvas, MODEL_FILES.box.size), MODEL_FILES.box.size);
          // Until the box is decoded (next step), the pose model sees the whole frame rather than a crop around the cube.
          const p = await runModel(ort, pose, frameToTensor(video, canvas, MODEL_FILES.pose.size), MODEL_FILES.pose.size);
          return { box: b.data, pose: p.data, boxMs: b.ms, poseMs: p.ms };
        },
      };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
