/** The part of the browser's Cache API that fetchModel needs. */
export interface ModelCache {
  match(url: string): Promise<Response | undefined>;
  put(url: string, response: Response): Promise<void>;
}

/** Bump when the files under public/models change, so browsers drop the old copies. */
export const MODEL_CACHE_NAME = "kynesis-models-v1";

/**
 * The bytes of a model file, downloaded on the first visit and read from `cache` after that, so the
 * large files cross the network once. Works without a cache, downloading every time.
 */
export async function fetchModel(
  url: string,
  cache: ModelCache | null,
  download: (url: string) => Promise<Response> = fetch,
): Promise<ArrayBuffer> {
  const cached = await cache?.match(url);
  if (cached) return cached.arrayBuffer();
  const response = await download(url);
  // Dev servers answer an unknown path with the page itself, so an HTML reply also means the file is missing.
  if (!response.ok || response.headers.get("Content-Type")?.startsWith("text/html")) {
    throw new Error(`Model file ${url} is missing. Run npm run models:convert first.`);
  }
  await cache?.put(url, response.clone());
  return response.arrayBuffer();
}

/** The browser's model cache, or null where the Cache API is unavailable (e.g. an insecure origin). */
export async function openModelCache(): Promise<ModelCache | null> {
  try {
    return "caches" in globalThis ? await caches.open(MODEL_CACHE_NAME) : null;
  } catch {
    return null;
  }
}
