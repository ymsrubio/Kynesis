import { describe, expect, it } from "vitest";
import { backendOrder } from "../src/backend";

describe("backendOrder", () => {
  it("tries WebGPU first, then WASM, when the browser has WebGPU", () => {
    expect(backendOrder("", true)).toEqual(["webgpu", "wasm"]);
  });

  it("goes straight to WASM without WebGPU", () => {
    expect(backendOrder("", false)).toEqual(["wasm"]);
  });

  it("uses only the backend named by ?backend=, so each can be measured", () => {
    expect(backendOrder("?backend=wasm", true)).toEqual(["wasm"]);
    expect(backendOrder("?backend=webgpu", false)).toEqual(["webgpu"]);
  });

  it("ignores an unknown ?backend= value", () => {
    expect(backendOrder("?backend=cuda", true)).toEqual(["webgpu", "wasm"]);
  });
});
