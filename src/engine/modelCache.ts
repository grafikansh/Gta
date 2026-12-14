const CACHE_NAME = 'nexus-district-models-v1';
const memoryBufferCache = new Map<string, ArrayBuffer>();

export interface DownloadProgress {
  loaded: number;
  total: number;
  pct: number;
}

export async function fetchModelBufferWithProgress(
  url: string,
  onProgress?: (p: DownloadProgress) => void,
  retries = 2,
): Promise<ArrayBuffer> {
  if (memoryBufferCache.has(url)) {
    const cached = memoryBufferCache.get(url)!;
    onProgress?.({ loaded: cached.byteLength, total: cached.byteLength, pct: 100 });
    return cached.slice(0);
  }

  // Try Cache Storage API first
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cachedResp = await cache.match(url);
      if (cachedResp && cachedResp.ok) {
        const buf = await cachedResp.arrayBuffer();
        memoryBufferCache.set(url, buf);
        onProgress?.({ loaded: buf.byteLength, total: buf.byteLength, pct: 100 });
        return buf.slice(0);
      }
    } catch {
      // Cache API unavailable in restricted context; proceed to network fetch
    }
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} while downloading model`);
      }

      const contentLength = Number(resp.headers.get('Content-Length') || 0);
      if (!resp.body) {
        const buf = await resp.arrayBuffer();
        memoryBufferCache.set(url, buf);
        onProgress?.({ loaded: buf.byteLength, total: buf.byteLength, pct: 100 });
        return buf.slice(0);
      }

      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const total = contentLength > 0 ? contentLength : received;
          const pct = contentLength > 0 ? Math.min(99, Math.round((received / total) * 100)) : 50;
          onProgress?.({ loaded: received, total, pct });
        }
      }

      const combined = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const buffer = combined.buffer;
      memoryBufferCache.set(url, buffer);

      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(
            url,
            new Response(buffer.slice(0), {
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(buffer.byteLength),
              },
            }),
          );
        } catch {
          // ignore quota error
        }
      }

      onProgress?.({ loaded: received, total: received, pct: 100 });
      return buffer.slice(0);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
  }

  throw lastError || new Error('Failed to download model file');
}

export function isModelCachedInMemory(url: string): boolean {
  return memoryBufferCache.has(url);
}

export function clearModelCache(url?: string) {
  if (url) {
    memoryBufferCache.delete(url);
    if (typeof caches !== 'undefined') {
      caches.open(CACHE_NAME).then((c) => c.delete(url)).catch(() => {});
    }
  } else {
    memoryBufferCache.clear();
  }
}
