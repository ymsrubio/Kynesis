/** Where ONNX Runtime runs the models: the graphics card (WebGPU) or the processor (WASM). */
export type Backend = "webgpu" | "wasm";

const BACKENDS: readonly Backend[] = ["webgpu", "wasm"];

/** Backends to try in order. `?backend=wasm` or `?backend=webgpu` forces one, to measure it. */
export function backendOrder(search: string, hasWebGpu: boolean): Backend[] {
  const forced = new URLSearchParams(search).get("backend");
  if (BACKENDS.includes(forced as Backend)) return [forced as Backend];
  return hasWebGpu ? ["webgpu", "wasm"] : ["wasm"];
}
