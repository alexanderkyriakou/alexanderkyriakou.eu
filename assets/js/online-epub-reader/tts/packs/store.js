// A pack, as files: one manifest, one download, one figure, one place on disk.
//
// §8.6 says a pack is `{ id, label, bytes, licence, runtime, files[], voices[] }`
// and that the reader knows only that interface, so a bigger voice later is a
// registry entry and a download rather than a rewrite. This file is that claim
// made true: every pack is a list of files with a size and a SHA-256 each, whether
// it holds one 8 MB GGUF served from this origin or an ONNX model, its weights and
// a runtime fetched from the bucket on `models.alexanderkyriakou.eu`.
//
// Two rules it keeps, both of them promises the page has already made:
//
//   * nothing is stored until its bytes match the size and hash the pack declares,
//     so a cached copy cannot be a partial or stale one — the page writes after the
//     check, and the service worker never stores pack bytes itself;
//   * nothing is fetched before the visitor chooses the entry that names the cost.

/** The cache a pack lives in. The books cache, because it is the one with room. */
const FALLBACK_CACHE = "oer-books-voice";

async function openCache(name) {
  if (typeof caches === "undefined") return null;
  try {
    return await caches.open(name || FALLBACK_CACHE);
  } catch {
    return null;
  }
}

/** Every cache name in this browser, so a removal reaches an older build's copy. */
async function cacheNames(cacheName) {
  const names = new Set([cacheName || FALLBACK_CACHE]);
  try {
    if (typeof caches !== "undefined") for (const name of await caches.keys()) names.add(name);
  } catch {
    // No cache storage at all: nothing to search, and nothing to fail.
  }
  return names;
}

/**
 * Where a pack's files are, each with what it must weigh.
 *
 * The `?v=` prefix is the version, so a pack that changes gets new URLs and an old
 * copy can never be mistaken for the new one. A pack served from the bucket and a
 * pack committed here differ only in `base`.
 */
export function packFiles(pack) {
  if (!pack) return [];
  const base = pack.base ?? "";
  return (pack.files ?? []).map((file) => {
    const path = String(file.path ?? "");
    // A path may be absolute — `https://…` or `/…` — for a file the pack does not own.
    // §18.3 shares one ONNX Runtime between every ONNX pack, and the sharing only works
    // if both manifests name the *same URL*: an absolute path is taken as it stands, with
    // no `base` in front and no `?v=` after, because two packs at two versions would
    // otherwise name two copies of one file and download it twice.
    const shared = /^(https?:)?\/\//i.test(path) || path.startsWith("/");
    const query = pack.version && !shared ? `?v=${pack.version}` : "";
    const href = shared ? path : `${base}${path}${query}`;
    const url = new URL(href, globalThis.location?.href ?? "http://localhost/").href;
    // Fetched from one place, kept under another. §18 needs both: ONNX Runtime resolves
    // its own worker and its binary relative to the module's URL, and a `blob:` URL
    // cannot answer that, so the runtime is fetched from the bucket and kept under a
    // path on this origin that the service worker serves out of the cache.
    const source = file.from
      ? new URL(String(file.from), globalThis.location?.href ?? "http://localhost/").href
      : url;
    return {
      path,
      url,
      source,
      // Whether the pack owns this file or merely names it: the runtime, and now Kokoro's
      // CMU dictionary, are absolute paths another pack's directory already serves.
      shared,
      bytes: Number(file.bytes) || 0,
      sha256: file.sha256 ?? pack.sha256 ?? "",
    };
  });
}

/** The pack's first file, which is the model for every pack so far. */
export function modelUrl(pack) {
  return packFiles(pack)[0]?.url ?? "";
}

/** How many bytes the whole pack weighs, from its own declarations. */
export function packBytes(pack) {
  return packFiles(pack).reduce((sum, file) => sum + file.bytes, 0);
}

async function hashHex(buffer) {
  try {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    // An origin without `crypto.subtle` cannot check a file, and the visitor
    // consented to specific bytes: that is a failure, not a pass.
    return "";
  }
}

/**
 * The pack's own statement of a file, enforced.
 *
 * §8.6 has every pack declare a size and a SHA-256 per file, and the visitor's
 * consent is to those bytes. A file with neither is not a promise anyone can keep,
 * so it is refused before a byte is fetched rather than accepted on trust.
 */
function assertDeclared(files) {
  for (const file of files) {
    if (!file.sha256) throw new Error(`the pack declares no SHA-256 for ${file.path}`);
    if (!(file.bytes > 0)) throw new Error(`the pack declares no size for ${file.path}`);
  }
}

/**
 * A pack without a version is refused, and this is not bookkeeping.
 *
 * The version is what puts `?v=` on every file's URL, and that query string is how the
 * service worker knows to leave a pack's bytes to the page (the other half is the
 * manifest's name). A pack with no version would have its files cached by the worker
 * while they streamed, so a cancelled download would leave bytes behind, and a
 * rollback could delete a file the worker put straight back.
 */
function assertVersion(pack) {
  if (!pack.version) throw new Error(`the pack ${pack.id || "(no id)"} declares no version`);
  // The id is not decoration either: it is the directory a pack's files live under, so
  // removal can find an earlier version of this pack and nothing else.
  if (!pack.id) throw new Error("the pack declares no id");
}

/** True when these bytes are the file the pack named. */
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
    // A copy that is not this file is dropped here rather than decoded into noise.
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
    // A refused write is the failure that matters most for a 92 MB pack: the bytes
    // arrive, the cache says no, and a download reported as finished would be a
    // voice that disappears on the next press. It is an error here, and the caller
    // falls back and says so.
    throw new Error(
      /quota/i.test(String(error?.message ?? ""))
        ? "there is not enough space on this device for the voice"
        : "the voice file could not be kept on this device",
    );
  }
}

/** The files of this pack that are already here, for a picker that paints at once. */
export async function packPresence(pack, cacheName) {
  const files = packFiles(pack);
  const cache = await openCache(cacheName);
  const out = [];
  for (const file of files) {
    let present = false;
    if (cache) {
      try {
        // Exact URL, not `ignoreSearch`: the URL carries the version, so a copy
        // under another version is a different file and must not read as "here".
        // And the body is weighed: an entry of the wrong length is not this pack,
        // whatever key it sits under. The hash is checked when the file is read, so
        // a picker that says "on this device" tells a number the pack declared.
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

/**
 * Every pack with whether it is complete on this device.
 *
 * A pack is "here" only when every one of its files is here: an ONNX pack is a
 * model, its weights and its runtime, and half of it is not a voice.
 */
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

/**
 * Bring a pack onto this device: fetch what is missing, check it, then keep it.
 *
 * The figure is the whole pack, not one file, because that is the number the
 * visitor consented to: `loaded` climbs across the files in order. A file that does
 * not match its hash is an error and is not stored — and the files this call did
 * store are taken back out again, so a failed or cancelled download leaves the
 * device as it was.
 *
 * Two things a large pack needs and an 8 MB one did not. A download that stops
 * moving fails after `stallMs` of nothing (a file that never finishes is otherwise a
 * promise that never settles), and each file is held in memory once, not twice,
 * while it is hashed — WebCrypto cannot hash a stream, so a 64 MB file costs 64 MB
 * for the moments the hash takes. The rollback is what keeps that affordable: there
 * is never a second, verified copy of the whole pack.
 */
export async function installPack(pack, { cacheName, onProgress, signal, stallMs = 30000 } = {}) {
  const files = packFiles(pack);
  if (!files.length) throw new Error("this voice pack declares no files");
  assertDeclared(files);
  assertVersion(pack);
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  let fetched = 0;
  // What this call wrote, so a failure half way through can put it back.
  const written = [];

  // The visitor's cancel and the stall timer both end in the same abort, and the
  // fetches below only ever see the inner signal.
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
  // Hashing and writing are the disk's work: the timer is stopped for them and armed
  // again for the next file's network read, so a slow write is never a stalled line.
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
        // A "keeping it" tick is the disk reporting in, not the network: it refreshes
        // the caller's guard and must not re-arm the network timer, or a write longer
        // than the guard would be the very stall the tick exists to disprove.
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

/** Take back the files a failed or cancelled install had already written. */
async function rollback(written, cacheName) {
  if (!written.length) return;
  const cache = await openCache(cacheName);
  if (!cache) return;
  for (const url of written) {
    try {
      await cache.delete(url);
    } catch {
      // A cache that will not delete is reported by the picker's own count.
    }
  }
}

/** The biggest file this page will hold in memory at once. A 92 MB pack is the largest. */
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

  // A cancel that arrives while the disk is working. `fetch` is the only thing that
  // ever listened to this signal, so once a body has arrived nothing observed a cancel
  // any more — and a visitor who pressed cancel at 100% kept the voice and heard it
  // start. An AbortError, so the page's own catch reads it as a cancel rather than as
  // a refusal, and thrown before the write where it can be, so the bytes are never
  // stored at all.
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
    // How much of this file has arrived, for the heartbeat below: the streamed branch
    // and the one-shot branch both set it.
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
      // The buffer is the size the pack declares, allocated once and filled as the
      // bytes arrive: a 64 MB file costs 64 MB and a chunk, not two copies of the
      // whole thing. A body longer or shorter than the declaration is refused rather
      // than resized, because the declared size is what the visitor consented to.
      // A manifest could declare a size this device cannot hold; the declaration is
      // checked against a ceiling before the allocation is attempted, and an
      // allocation that fails anyway is a readable line rather than a crash.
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

    // The bytes have all arrived, so the network timer stops here: what follows is
    // hashing and a write. Both are the disk's work, and both can outlive a guard set
    // for a network that has stalled — so while they run, the figure keeps reporting
    // that work is happening. The percentage does not move (the file is all here), so
    // the bar does not repaint; the page's guard, which watches for progress, does.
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
      // Hashing is seconds of work on a large file, and a cancel during it means the
      // visitor does not want the bytes stored at all.
      cancelled();
      await storeBytes(file, cacheName, buffer);
      // Written, so it is the rollback's to take back: recorded before the last check,
      // which is the one a cancel during the write lands on, so the file this install
      // just wrote is deleted with the rest.
      written.push(file.url);
      cancelled();
    } finally {
      clearInterval(heartbeat);
    }
    fetched += 1;
    // The running figure moves with the file: without this the next file would start
    // again from where the previous one began, and the bar would count backwards.
    loaded = base + file.bytes;
    onProgress?.({ loaded, total, cached: false, file: file.path, index, files: files.length });
    arm();
  }

  return { fetched };
}

/** One file's bytes, from the cache, or null when it is not here. */
export async function readFile(pack, path, cacheName) {
  const file = packFiles(pack).find((entry) => entry.path === path);
  if (!file) return null;
  return cachedBytes(file, cacheName);
}

/**
 * Take a pack off this device, from every cache rather than only this build's.
 *
 * Three sweeps, because a pack leaves three kinds of copy behind: this version's
 * files under their exact URLs; the same paths under another `?v=`; and — with the
 * bucket's `packs/<id>/<version>/` layout — a whole earlier version, whose paths
 * differ and whose bytes are just as much wasted space. A pack's files are expected
 * to live under a path naming its id, which is what §8.6's layout does and what the
 * registry's local entries do too.
 *
 * A pack may also name a file it does not own: §18.3's ONNX Runtime is one URL in
 * every ONNX pack's manifest, so removing one pack must not take the other's runtime
 * away. `keep` is the URLs other packs still declare, and they are left where they are.
 */
export async function removePack(pack, cacheName, { keep = [] } = {}) {
  const files = packFiles(pack);
  if (!files.length) return false;
  const keepSet = new Set(keep);
  // The pack's own directory, derived from its base: `…/packs/<id>/<version>/` gives
  // `…/packs/<id>/`, which is where an earlier version of *this* pack lives. A base
  // that does not name the id — the one-file pack served from this origin — gets no
  // third sweep, and nothing outside the pack's own directory is ever touched: a path
  // that merely contains the id somewhere else is not this pack's.
  // No id, no sweep: `"/" + "" + "/"` is `"//"`, which `indexOf` finds in `http://`
  // and which would turn every cached URL into this pack's. `lastIndexOf` takes the
  // innermost occurrence, so a base that names the id twice still sweeps only the
  // pack's own directory.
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
        // An older build's copy of the same file, under another `?v=`, goes too.
        if (await cache.delete(file.url, { ignoreSearch: true })) removed = true;
      } catch {
        // A cache that will not delete is reported by the label the picker shows.
      }
    }
    if (!directory) continue;
    try {
      // An earlier version of this pack, under the same id directory.
      for (const request of await cache.keys()) {
        if (!request.url.startsWith(directory)) continue;
        if (await cache.delete(request)) removed = true;
      }
    } catch {
      // A cache that will not list itself leaves its files to the size check.
    }
  }
  return removed;
}

/**
 * A pack described by a `manifest.json`, as §8.6 asks the bucket to hold one.
 *
 * The manifest is the pack's own statement of what it contains: id, version,
 * sample rate, voices, licence, the speed figure it has measured, and a size and
 * SHA-256 per file. Reading it is the first fetch of a download, and its own
 * location is the pack's base, so nothing about a pack has to be written into the
 * page before the pack exists.
 */
export async function readManifest(url, { signal } = {}) {
  const asked = new URL(url, globalThis.location?.href ?? "http://localhost/");
  // A marker in the query, because the service worker has to know this is a pack's own
  // manifest without being told what a manifest is called. Without it, a manifest at
  // any name but `manifest.json` was cached by the worker and then answered from its
  // cache for ever — including after a re-upload at the same path.
  const fetched = new URL(asked.href);
  fetched.searchParams.set("oer-pack", "1");
  const response = await fetch(fetched.href, { signal });
  if (!response.ok) throw new Error(`the voice manifest could not be read (${response.status})`);
  const manifest = await response.json();
  const base = asked.href.slice(0, asked.href.lastIndexOf("/") + 1);
  return packFromManifest(manifest, { base, manifestUrl: asked.href });
}

/** Turn a manifest into the pack object the rest of the page understands. */
export function packFromManifest(manifest, { base, manifestUrl } = {}) {
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  // A manifest that does not say how big its files are, what they hash to, and which
  // version they are is not a pack this page can install, and it fails here rather
  // than after 64 MB.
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
    // `from` travels with the file: a manifest may say where a file is fetched and where
    // it is kept (§18.3), and dropping that here would install the ONNX runtime under the
    // bucket's URL, where nothing serves it and no sweep would find it.
    files: files.map((file) => ({
      path: String(file.path ?? ""),
      from: file.from ? String(file.from) : "",
      bytes: Number(file.bytes) || 0,
      sha256: String(file.sha256 ?? ""),
    })),
    sampleRate: Number(manifest.sampleRate) || 24000,
    voices: Array.isArray(manifest.voices) ? manifest.voices : [],
    runtime: String(manifest.runtime ?? ""),
    // Which engine speaks this pack, and how wide one style row is: both are the pack's
    // to declare, and a manifest read at first use knows no more about the page than the
    // registry does.
    engine: String(manifest.engine ?? ""),
    styleWidth: Number(manifest.styleWidth) || 0,
    speed: String(manifest.speed ?? ""),
    licence: manifest.licence ?? null,
    upstream: manifest.upstream ?? "",
    gpl: Boolean(manifest.gpl),
  };
}
