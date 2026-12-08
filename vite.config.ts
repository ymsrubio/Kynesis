import { defineConfig } from "vitest/config";

// Cross-origin isolation lets ONNX Runtime's WASM backend use several threads.
const isolated = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

export default defineConfig({
  server: { headers: isolated },
  preview: { headers: isolated },
  // Vite's prebundling breaks how onnxruntime-web finds its .wasm files.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  test: { include: ["tests/**/*.test.ts"] },
});
