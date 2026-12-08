import { describe, expect, it, vi } from "vitest";
import { fetchModel } from "../src/modelCache";

const fakeCache = () => {
  const store = new Map<string, Response>();
  return {
    match: vi.fn(async (url: string) => store.get(url)?.clone()),
    put: vi.fn(async (url: string, res: Response) => void store.set(url, res)),
  };
};

describe("fetchModel", () => {
  it("downloads a model once, then reads it from the cache", async () => {
    const cache = fakeCache();
    const download = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    const first = await fetchModel("/models/a.onnx", cache, download);
    const second = await fetchModel("/models/a.onnx", cache, download);
    expect([...new Uint8Array(first)]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(second)]).toEqual([1, 2, 3]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("fails with a pointer to the conversion step when the model is missing, and caches nothing", async () => {
    const cache = fakeCache();
    const download = vi.fn(async () => new Response("", { status: 404 }));
    await expect(fetchModel("/models/a.onnx", cache, download)).rejects.toThrow("npm run models:convert");
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("treats a web page served in the model's place as missing, as dev servers do for unknown paths", async () => {
    const cache = fakeCache();
    const download = vi.fn(async () => new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }));
    await expect(fetchModel("/models/a.onnx", cache, download)).rejects.toThrow("npm run models:convert");
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("still loads when the browser offers no cache", async () => {
    const download = vi.fn(async () => new Response(new Uint8Array([7])));
    expect([...new Uint8Array(await fetchModel("/models/a.onnx", null, download))]).toEqual([7]);
  });
});
