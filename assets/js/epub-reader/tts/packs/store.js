const FALLBACK_CACHE = "oer-books-voice";

async function openCache(name) {
  if (typeof caches === "undefined") return null;
  try {
    return await caches.open(name || FALLBACK_CACHE);
  } catch {
    return null;
  }
}

async function cacheNames(cacheName) {
  const names = new Set([cacheName || FALLBACK_CACHE]);
  try {
    if (typeof caches !== "undefined") for (const name of await caches.keys()) names.add(name);
  } catch {

  }
  return names;
}

export function packFiles(pack) {
  if (!pack) return [];
  const base = pack.base ?? "";
  return (pack.files ?? []).map((file) => {
    const path = String(file.path ?? "");

    const shared = /^(https?:)?\/\//i.test(path) || path.startsWith("/");
    const query = pack.version && !shared ? `?v=${pack.version}` : "";
    const href = shared ? path : `${base}${path}${query}`;
    const url = new URL(href, globalThis.location?.href ?? "http://localhost/").href;

    const source = file.from
      ? new URL(String(file.from), globalThis.location?.href ?? "http://localhost/").href
      : url;
    return {
      path,
      url,
      source,

      shared,
      bytes: Number(file.bytes) || 0,
      sha256: file.sha256 ?? pack.sha256 ?? "",
    };
  });
}

export function modelUrl(pack) {
  return packFiles(pack)[0]?.url ?? "";
}

export function packBytes(pack) {
  return packFiles(pack).reduce((sum, file) => sum + file.bytes, 0);
}

async function hashHex(buffer) {
  try {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {

    return "";
  }
}

function assertDeclared(files) {
  for (const file of files) {
    if (!file.sha256) throw new Error(`the pack declares no SHA-256 for ${file.path}`);
    if (!(file.bytes > 0)) throw new Error(`the pack declares no size for ${file.path}`);
  }
}

function assertVersion(pack) {
  if (!pack.version) throw new Error(`the pack ${pack.id || "(no id)"} declares no version`);

  if (!pack.id) throw new Error("the pack declares no id");
}

async function matches(file, buffer) {
  if (buffer.byteLength !== file.bytes) return false;
  if (!file.sha256) return false;
  const hash = await hashHex(buffer);
  if (!hash) throw new Error("the voice file could not be verified on this origin");
  return hash === file.sha256;
}

async function cachedBytes(file, cacheName) {
  const cache = await openCache(cacheName);
  if (!cache) return null;
  try {
    const hit = await cache.match(file.url);
    if (!hit) return null;
    const buffer = await hit.arrayBuffer();
    if (await matches(file, buffer)) return buffer;

    await cache.delete(file.url).catch(() => {});
    return null;
  } catch {
    return null;
  }
}

async function storeBytes(file, cacheName, buffer) {
  const cache = await openCache(cacheName);
  if (!cache) throw new Error("this browser has no cache to keep the voice in");
  try {
    await cache.put(
      file.url,
      new Response(buffer, {
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(buffer.byteLength),
        },
      }),
    );
  } catch (error) {

    throw new Error(
      /quota/i.test(String(error?.message ?? ""))
        ? "there is not enough space on this device for the voice"
        : "the voice file could not be kept on this device",
    );
  }
}

export async function packPresence(pack, cacheName) {
  const files = packFiles(pack);
  const cache = await openCache(cacheName);
  const out = [];
  for (const file of files) {
    let present = false;
    if (cache) {
      try {

        const hit = await cache.match(file.url);
        present = Boolean(hit) && Number(hit.headers.get("content-length") || 0) === file.bytes;
      } catch {
        present = false;
      }
    }
    out.push({ path: file.path, present });
  }
  return { total: files.length, present: out.filter((file) => file.present).length, files: out };
}

export async function listPacks(packs, cacheName) {
  const out = [];
  for (const pack of packs) {
    const presence = await packPresence(pack, cacheName);
    out.push({
      ...pack,
      stored: presence.total > 0 && presence.present === presence.total,
      filesHere: presence.present,
      filesTotal: presence.total,
    });
  }
  return out;
}

export async function installPack(pack, { cacheName, onProgress, signal, stallMs = 30000 } = {}) {
  const files = packFiles(pack);
  if (!files.length) throw new Error("this voice pack declares no files");
  assertDeclared(files);
  assertVersion(pack);
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  let fetched = 0;

  const written = [];

  const inner = new AbortController();
  let stalled = false;
  let timer = 0;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      inner.abort();
    }, stallMs);
  };

  const disarm = () => clearTimeout(timer);
  const forward = () => inner.abort();
  if (signal) {
    if (signal.aborted) inner.abort();
    else signal.addEventListener("abort", forward, { once: true });
  }
  arm();

  try {
    const result = await installFiles({
      files,
      total,
      cacheName,
      written,
      arm,
      disarm,
      signal: inner.signal,
      onProgress: (info) => {

        if (!info.keeping) arm();
        onProgress?.(info);
      },
    });
    fetched = result.fetched;
  } catch (error) {
    await rollback(written, cacheName);
    throw stalled ? new Error("the voice download stalled") : error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forward);
  }

  return { files: files.length, bytes: total, fetched, source: fetched ? "network" : "cache" };
}

async function rollback(written, cacheName) {
  if (!written.length) return;
  const cache = await openCache(cacheName);
  if (!cache) return;
  for (const url of written) {
    try {
      await cache.delete(url);
    } catch {

    }
  }
}

const LARGEST_FILE = 512 * 1024 * 1024;

function allocate(file) {
  if (file.bytes > LARGEST_FILE) {
    throw new Error(`the voice file ${file.path} is larger than this page can hold in memory`);
  }
  try {
    return new Uint8Array(file.bytes);
  } catch {
    throw new Error(`there is not enough memory to check the voice file ${file.path}`);
  }
}

async function installFiles({ files, total, cacheName, onProgress, signal, written, arm, disarm }) {
  let loaded = 0;
  let fetched = 0;

  const cancelled = () => {
    if (!signal?.aborted) return;
    const error = new Error("the voice download was cancelled");
    error.name = "AbortError";
    throw error;
  };

  for (const [index, file] of files.entries()) {
    const here = await cachedBytes(file, cacheName);
    if (here) {
      loaded += here.byteLength || file.bytes;
      onProgress?.({ loaded, total, cached: true, file: file.path, index, files: files.length });
      continue;
    }

    const response = await fetch(file.source ?? file.url, { signal });
    if (!response.ok) throw new Error(`the voice download failed (${response.status})`);
    const declared = Number(response.headers.get("content-length")) || file.bytes;
    if (declared && file.bytes && declared !== file.bytes) {
      throw new Error(`the voice file ${file.path} was not the size the pack declares`);
    }

    const base = loaded;
    let buffer;

    let arrived = 0;
    const reader = response.body?.getReader?.();
    if (!reader) {
      const body = await response.arrayBuffer();
      buffer = body;
      arrived = body.byteLength;
      onProgress?.({
        loaded: base + body.byteLength,
        total,
        cached: false,
        file: file.path,
        index,
        files: files.length,
      });
    } else {

      const target = allocate(file);
      let read = 0;
      for (;;) {
        const step = await reader.read();
        if (step.done) break;
        if (read + step.value.byteLength > target.byteLength) {
          throw new Error(`the voice file ${file.path} was larger than the pack declares`);
        }
        target.set(step.value, read);
        read += step.value.byteLength;
        onProgress?.({ loaded: base + read, total, cached: false, file: file.path, index, files: files.length });
      }
      if (read !== file.bytes) {
        throw new Error(`the voice file ${file.path} was not the size the pack declares`);
      }
      buffer = target.buffer;
      arrived = read;
    }

    disarm();
    const heartbeat = setInterval(() => {
      onProgress?.({
        loaded: base + arrived,
        total,
        cached: false,
        keeping: true,
        file: file.path,
        index,
        files: files.length,
      });
    }, 5000);
    try {
      cancelled();
      if (!(await matches(file, buffer))) {
        throw new Error(`the voice file ${file.path} did not match its SHA-256`);
      }

      cancelled();
      await storeBytes(file, cacheName, buffer);

      written.push(file.url);
      cancelled();
    } finally {
      clearInterval(heartbeat);
    }
    fetched += 1;

    loaded = base + file.bytes;
    onProgress?.({ loaded, total, cached: false, file: file.path, index, files: files.length });
    arm();
  }

  return { fetched };
}

export async function readFile(pack, path, cacheName) {
  const file = packFiles(pack).find((entry) => entry.path === path);
  if (!file) return null;
  return cachedBytes(file, cacheName);
}

export async function removePack(pack, cacheName, { keep = [] } = {}) {
  const files = packFiles(pack);
  if (!files.length) return false;
  const keepSet = new Set(keep);

  const marker = pack.id ? `/${pack.id}/` : "";
  const at = marker ? (pack.base ?? "").lastIndexOf(marker) : -1;
  const directory = at >= 0 ? pack.base.slice(0, at + marker.length) : "";
  let removed = false;
  for (const name of await cacheNames(cacheName)) {
    const cache = await openCache(name);
    if (!cache) continue;
    for (const file of files) {
      if (keepSet.has(file.url)) continue;
      try {
        if (await cache.delete(file.url)) removed = true;

        if (await cache.delete(file.url, { ignoreSearch: true })) removed = true;
      } catch {

      }
    }
    if (!directory) continue;
    try {

      for (const request of await cache.keys()) {
        if (!request.url.startsWith(directory)) continue;
        if (await cache.delete(request)) removed = true;
      }
    } catch {

    }
  }
  return removed;
}

export async function readManifest(url, { signal } = {}) {
  const asked = new URL(url, globalThis.location?.href ?? "http://localhost/");

  const fetched = new URL(asked.href);
  fetched.searchParams.set("oer-pack", "1");
  const response = await fetch(fetched.href, { signal });
  if (!response.ok) throw new Error(`the voice manifest could not be read (${response.status})`);
  const manifest = await response.json();
  const base = asked.href.slice(0, asked.href.lastIndexOf("/") + 1);
  return packFromManifest(manifest, { base, manifestUrl: asked.href });
}

export function packFromManifest(manifest, { base, manifestUrl } = {}) {
  const files = Array.isArray(manifest.files) ? manifest.files : [];

  assertDeclared(
    files.map((file) => ({
      path: String(file.path ?? ""),
      bytes: Number(file.bytes) || 0,
      sha256: String(file.sha256 ?? ""),
    })),
  );
  assertVersion({ id: manifest.id, version: manifest.version });
  return {
    id: String(manifest.id ?? ""),
    label: String(manifest.label ?? manifest.id ?? ""),
    version: String(manifest.version ?? ""),
    base: base ?? manifest.base ?? "",
    manifestUrl: manifestUrl ?? manifest.manifestUrl ?? "",
    bytes: files.reduce((sum, file) => sum + (Number(file.bytes) || 0), 0),
    sha256: files[0]?.sha256 ?? "",

    files: files.map((file) => ({
      path: String(file.path ?? ""),
      from: file.from ? String(file.from) : "",
      bytes: Number(file.bytes) || 0,
      sha256: String(file.sha256 ?? ""),
    })),
    sampleRate: Number(manifest.sampleRate) || 24000,
    voices: Array.isArray(manifest.voices) ? manifest.voices : [],
    runtime: String(manifest.runtime ?? ""),

    engine: String(manifest.engine ?? ""),
    styleWidth: Number(manifest.styleWidth) || 0,
    speed: String(manifest.speed ?? ""),
    licence: manifest.licence ?? null,
    upstream: manifest.upstream ?? "",
    gpl: Boolean(manifest.gpl),
  };
}
