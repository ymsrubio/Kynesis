import type * as Ort from "onnxruntime-web/webgpu";
import type { Backend } from "./backend";
import { fetchModel, openModelCache } from "./modelCache";

/** The converted models (scripts/convert-models.py) and the square input size each was exported at. */
export const MODEL_FILES = {
  /** Finds the whole cube in the frame. */
  box: { url: "/models/cube-box.onnx", size: 640 },
  /** Marks the cube's corners, grid junctions and colored stickers. */
  pose: { url: "/models/cube-pose.onnx", size: 288 },
} as const;

/** One model run's raw output and how long it took. */
export interface ModelOutput {
  readonly data: Float32Array;
  readonly ms: number;
}

export interface CubeModels {
  readonly backend: Backend;
  /** Box model on a 640 px input; output [1, 5, 8400]: x, y, w, h, cube score per candidate. */
  runBox(input: Float32Array): Promise<ModelOutput>;
  /** Pose model on a 288 px input; output [1, 16, 1701]: x, y, w, h, 9 class scores, keypoint x, y, visibility. */
  runPose(input: Float32Array): Promise<ModelOutput>;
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
  // On WASM, run the models in a worker so the page keeps reading colors on every frame between runs.
  // It has to be chosen before the first session; WebGPU runs off the page's thread already.
  if (order[0] === "wasm") ort.env.wasm.proxy = true;
  const cache = await openModelCache();
  const [boxBytes, poseBytes] = await Promise.all([
    fetchModel(MODEL_FILES.box.url, cache),
    fetchModel(MODEL_FILES.pose.url, cache),
  ]);
  let lastError: unknown = new Error("No backend to try");
  for (const backend of order) {
    let box: Ort.InferenceSession | null = null;
    try {
      const options: Ort.InferenceSession.SessionOptions = { executionProviders: [backend] };
      box = await ort.InferenceSession.create(new Uint8Array(boxBytes), options);
      const pose = await ort.InferenceSession.create(new Uint8Array(poseBytes), options);
      const boxSession = box;
      return {
        backend,
        runBox: (input) => runModel(ort, boxSession, input, MODEL_FILES.box.size),
        runPose: (input) => runModel(ort, pose, input, MODEL_FILES.pose.size),
      };
    } catch (err) {
      lastError = err;
      // Free the box model's memory on this backend before trying the next.
      await box?.release().catch(() => undefined);
    }
  }
  throw lastError;
}
