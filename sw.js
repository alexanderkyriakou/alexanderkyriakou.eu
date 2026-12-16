// Service worker for /ak/online-epub-reader. Hand-written: no Workbox, no build
// step beyond the BUILD_ID that tools/build.mjs stamps in below.
//
// Two caches, both named with BUILD_ID so a new build is a new pair and the old
// pair is deleted on activate:
//
//   shell  the page document, the three stylesheets, seven font files, the glue
//          module and the WASM at its versioned URL, the manifest and the icons.
//          Precached on install. Never evicted to make room for a book.
//   books  bundled .epub files, their covers, the local voice model. Cache-first
//          once fetched, and bounded (§7.1): under pressure the least recently
//          used covers go first, then books.
//
// The shell cache is the reader's: its own code is answered for whatever asked, and the
// site's shared furniture — fonts, footer art, the site's page scripts — only when a reader
// document asked for it. This worker's scope is the whole site, so without that rule it
// would quietly keep other pages' photographs for as long as the build lasts (§I3 gap 3).
//
// A build does not take over under a visitor's feet: this worker waits until the
// page asks it to, through the message below, which only a click sends.

const BUILD_ID = "202612161301"; // rewritten by tools/build.mjs
const SHELL_CACHE = `oer-shell-${BUILD_ID}`;
const BOOK_CACHE = `oer-books-${BUILD_ID}`;

// Kept in the books cache under this key: the order things were last used, so
// eviction can pick the least recently used cover or book without another store.
const ORDER_KEY = "/__oer-cache-order";

const DOCUMENT = "/ak/online-epub-reader.html";

// The worker's scope is the whole site, because it is served from the root. It
// answers for the reader's own URLs and for nothing else: every other navigation
// goes to the network, so the homepage and the rest of the site are untouched.
const READER_PATHS = ["/ak/online-epub-reader", "/ak/online-epub-reader.html"];

// §2.1 and §I2: an EPUB shared from a phone's share sheet arrives as a POST to the
// reader's own URL — the manifest's `share_target` — and this worker is what receives it.
// The file is handed over through Cache Storage, because a worker cannot return a File to
// a page: one entry, under a key nothing else uses, read and deleted by the page it lands
// on. It is only ever written by this route.
const SHARE_CACHE = `oer-share-${BUILD_ID}`;
const SHARE_KEY = "/__oer-shared-epub";
const SHARE_LANDING = "/ak/online-epub-reader?shared=1";

/** A module or the WASM: served immutable, so the URL carries the build. */
const versioned = (path) => `${path}?v=${BUILD_ID}`;

/**
 * §18's runtime, at a first-party path and at the place its bytes really are.
 *
 * ONNX Runtime loads its thread proxy and its `.wasm` relative to the module's own URL.
 * A `blob:` URL cannot satisfy that, so the pack's runtime is fetched from the bucket and
 * kept under `ORT_PREFIX` — and this worker answers that path out of the cache, offline
 * included, with nothing reaching the network.
 */
const ORT_PREFIX = "/assets/js/online-epub-reader/tts/ort/";
const ORT_SOURCE = "https://models.alexanderkyriakou.eu/tts/ort/";

/**
 * The reader's own worker script — the one the page starts for the local voice.
 *
 * Named here because it is a response that needs COEP, and because a copy of it cached
 * before `_headers` said so is the case where the browser refuses to start it. It is
 * precached below for the same reason: an install is the one moment this worker can put a
 * fresh, correctly-headed copy into a cache that an older worker is still serving from.
 */
const READER_WORKER = "/assets/js/online-epub-reader/tts/worker.js";

const SHELL = [
  DOCUMENT,
  "/assets/css/main.css",
  "/assets/css/thoughts.css",
  "/assets/css/online-epub-reader.css",
  // The three weights the page preloads, and the four faces the reading surface
  // names: body, italic, the reader's title weight, and its italic.
  "/assets/fonts/commissioner-regular-400.woff2",
  "/assets/fonts/commissioner-medium-500.woff2",
  "/assets/fonts/commissioner-semibold-600.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-regular.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-italic.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-500.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-500italic.woff2",
  // The shipped copies the page itself asks for (`tools/minify.mjs` writes them from
  // the readable modules beside them), not the sources: the worker has to hold exactly
  // the URLs a reader fetches, or a first visit offline would be missing its own page.
  "/assets/js/online-epub-reader/app.min.js",
  "/assets/js/online-epub-reader/platform.min.js",
  "/assets/js/online-epub-reader/annotations.min.js",
  "/assets/js/online-epub-reader/tts.min.js",
  // §D1: the dictionary's own module, so the menu's book glyph works on a first
  // visit offline. The dictionary's data is not precached: it is downloaded once,
  // on the reader's asking, and lives in the books cache from then on.
  "/assets/js/online-epub-reader/dictionary.min.js",
  // The local voice's worker script: 4 KB, and the one script an isolated document may not
  // start without a COEP header of its own. Precached so an install repairs a copy a
  // previous build cached without one (§`isolated`).
  READER_WORKER,
  // §V1: the icon sprite, one file for every glyph in the reader chrome.
  "/assets/images/thoughts/online-epub-reader/icons/matita-sprite.svg",
  // §D1: the dictionary's book glyph, one symbol in a file of its own.
  "/assets/images/thoughts/online-epub-reader/icons/dictionary.svg",
  versioned("/assets/js/online-epub-reader/online_epub_reader.js"),
  versioned("/assets/js/online-epub-reader/online_epub_reader_bg.wasm"),
  "/manifest.webmanifest",
  "/assets/images/thoughts/online-epub-reader/app-icons/icon-192.png",
  "/assets/images/thoughts/online-epub-reader/app-icons/icon-512.png",
  "/assets/images/thoughts/online-epub-reader/app-icons/icon-512-maskable.png",
  "/assets/images/thoughts/online-epub-reader/app-icons/apple-touch-icon.png",
  // §11d: the logo the four icons are rendered from — the manifest names it as an
  // icon too, so it is precached rather than fetched when an install asks for it.
  "/assets/images/thoughts/online-epub-reader/app-icons/online-epub-reader-logo.svg",
  // §I3: the page's own footer furniture, precached rather than cached on first use.
  // All six are `loading="lazy"` and below the fold, so a person who installs the app,
  // reads a chapter and then goes offline has never scrolled to them and nothing was
  // ever fetched — the footer then reads as a broken app rather than a missing
  // illustration. The whole set is 1.37 MB, and the two animated illustrations are
  // nine tenths of it: that is the price of §13's "the page is complete, footer
  // illustrations included", and it is paid once, at install, not on a first visit.
  // The render stays lazy; this is only about the cache.
  "/assets/images/footer_bg.webp",
  "/assets/images/footer_bg-mobile.png",
  "/assets/images/calvin-hobbes-transparent.webp",
  "/assets/images/calvin-baloon.webp",
  "/assets/images/mf-bicycle.webp",
  "/assets/images/city-cyclist.gif",
];

// Fetched only if the page or a stylesheet asks for them, then cached on first
// use: the faces that are not precached (the page's bold STIX pair, the light
// Commissioner weights thoughts.css names), the site's shared footer art and
// favicons, and the site's own page scripts. Precaching those would spend a
// visitor's bandwidth on decoration before they have read a word; leaving them
// uncached altogether would be a hole, so they are cached the first time they are
// actually used and read from the cache afterwards.
const RUNTIME_PREFIXES = [
  // The reader's own code, and its local voice's: 183 KB of model reader and
  // phonemizer that a visitor who never chooses that voice should not be sent on the
  // first visit. Nothing else on this site reads these files, and a dedicated worker's
  // own module imports arrive with the worker as their client rather than with the
  // document — so these are answered whatever asked for them, or a voice already
  // downloaded could not speak with the network off.
  "/assets/js/online-epub-reader/",
];

// The site's shared furniture: the faces the reader's stylesheets name, and the footer
// art. The whole site uses them, so they are the reader's to cache only when a reader
// document asked for them (§I3 gap 3) — otherwise this worker's scope, which is the whole
// site, quietly fills the shell cache with photographs from other pages.
const SITE_PREFIXES = ["/assets/fonts/", "/assets/images/"];
const SITE_EXACT = ["/assets/js/main.js", "/assets/js/balloon-pop.js", "/favicon.ico"];

// A model's URL carries its SHA-256, so one version is not another: a cached copy
// is only an answer to a request for the same bytes, and `ignoreSearch` is for the
// books and covers whose URLs are fixed.
const EXACT_ONLY = [".gguf"];

// Cached first, then network: these grow and are worth keeping.
const BOOK_PREFIXES = [
  "/assets/data/online-epub-reader/",
];

/**
 * The one file under the books prefix that is not cache-first (§B2).
 *
 * The catalogue is the index of everything else — which books exist, how long each one
 * is, where its cover is — and it was answered from Cache Storage for the life of a build,
 * or for ever, because `activate` carries the books cache forward. A corrected EPUB, a
 * new book or a replaced cover therefore never reached anyone who had visited before.
 * It is 4 KB gzipped: the network is asked first, the cached copy answers when the network
 * cannot, and a fresh one is kept for the next offline visit.
 */
const CATALOGUE = "/assets/data/online-epub-reader/catalog.json";

/**
 * A voice pack is the page's to keep, not the worker's.
 *
 * Every pack file carries its version as `?v=`, and every pack has a manifest
 * (§8.6). The page writes those bytes itself, once, after checking them against the
 * hash the manifest declares — so a cancelled or failed download leaves nothing, and
 * a half-written file can never read as a whole one. If the worker cached them as
 * they streamed, a rollback could delete a file that the worker put straight back,
 * and a re-uploaded manifest at the same path would never be seen again.
 *
 * Three shapes identify a pack whatever base it uses: a `?v=`, the `?oer-pack=1`
 * marker the page asks for a manifest with, and a path ending in `/manifest.json`.
 * Both reply paths consult this — `bookReply` for the books prefix and `shellReply`
 * for everything else, including the runtime prefixes under `/assets/`, which is
 * where a same-origin development pack sits.
 */
function isPackRequest(request) {
  const url = new URL(request.url);
  return (
    url.searchParams.has("v") ||
    url.searchParams.has("oer-pack") ||
    url.pathname.endsWith("/manifest.json")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const missing = [];
      // Four at a time, and through the browser's own cache: the page has just fetched
      // most of these, so asking again from the network would double a first visit's
      // transfer for no gain. One at a time made the install 33 round trips end to end
      // (§B4); four keeps the report per file — a file that fails is still named, and an
      // install that half-succeeds still fails — while the fetch overlaps.
      const queue = [...SHELL];
      const installer = async () => {
        for (;;) {
          const url = queue.shift();
          if (!url) return;
          try {
            const response = await fetch(url);
            if (response.ok) await cache.put(url, response);
            else missing.push(`${url} (${response.status})`);
          } catch {
            missing.push(url);
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, installer));
      // An install that quietly half-succeeds would promise an offline page it
      // cannot deliver. Fail instead, and the page then claims nothing.
      if (missing.length) throw new Error(`precache incomplete: ${missing.join(", ")}`);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const oldBooks = names.filter(
        (name) => name.startsWith("oer-books-") && name !== BOOK_CACHE,
      );

      // The books a visitor has already downloaded are not a build artefact: they
      // are their offline shelf. Carry them into this build's cache before the old
      // one goes, so taking an update on a train does not empty it.
      if (oldBooks.length) {
        const target = await caches.open(BOOK_CACHE);
        for (const name of oldBooks) {
          const source = await caches.open(name);
          for (const request of await source.keys()) {
            if (await target.match(request, { ignoreSearch: true })) continue;
            const hit = await source.match(request);
            if (hit) await target.put(request, hit);
          }
        }
      }

      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith("oer-") &&
              name !== SHELL_CACHE &&
              name !== BOOK_CACHE &&
              name !== SHARE_CACHE,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/**
 * The page asks for this when the visitor clicks the new-version line, and only
 * then: a worker that skips waiting on its own would reload a reader mid-chapter.
 */
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "skip-waiting") self.skipWaiting();
});

// ---------------------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------------------

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // A share arrives as a POST before anything is a document: it is answered here, or
  // not at all — the site is static, so no server of ours would see it.
  if (request.method === "POST") {
    const shared = new URL(request.url);
    if (shared.origin === self.location.origin && READER_PATHS.includes(shared.pathname)) {
      event.respondWith(shareReply(request));
    }
    return;
  }
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(navigationReply(request));
    return;
  }
  // `respondWith` has to be called before this listener returns, so the reply is chosen
  // when its promise settles — and part of that decision is which document asked.
  event.respondWith(replyFor(event, url));
});

/**
 * The share sheet's EPUB, taken from the POST and given to the page through the cache.
 *
 * The answer is a redirect either way, and it says which case it was in the query, so a
 * share that carried no file does not look like a share that worked: `?shared=1` means a
 * file is waiting, `?shared=none` means the POST held nothing this worker could read.
 * Nothing is left behind when the copy fails — a half-written entry would be imported as a
 * book that cannot open.
 */
async function shareReply(request) {
  let file = null;
  try {
    const form = await request.formData();
    for (const [, value] of form) {
      if (value && typeof value === "object" && typeof value.arrayBuffer === "function") {
        file = value;
        break;
      }
    }
  } catch {
    // Not a multipart form, so not a share this worker can read.
  }
  if (!file) {
    return Response.redirect(new URL("/ak/online-epub-reader?shared=none", self.location.origin), 303);
  }
  try {
    const cache = await caches.open(SHARE_CACHE);
    await cache.put(
      SHARE_KEY,
      new Response(file, {
        headers: {
          "content-type": file.type || "application/epub+zip",
          // The name is the only thing the page cannot recover from the bytes, and a header
          // has to be ASCII, so it travels encoded and is decoded there.
          "x-oer-filename": encodeURIComponent(file.name || "shared.epub"),
        },
      }),
    );
  } catch {
    return Response.redirect(new URL("/ak/online-epub-reader?shared=none", self.location.origin), 303);
  }
  return Response.redirect(new URL(SHARE_LANDING, self.location.origin), 303);
}

/**
 * The isolation pair, stated by this worker on responses it answers out of a cache.
 *
 * `_headers` covers the network. It cannot cover a copy that was cached before it said
 * anything, and a Cache Storage entry keeps the headers it was stored with: a returning
 * reader's shell was stored by a build whose `_headers` sent no COOP and no COEP, and
 * `navigationReply` serves that copy as it is. The page is then not cross-origin isolated,
 * `kitten.js` asks for one thread, and the four-thread speed-up reaches only visitors
 * arriving with an empty cache. The same is true of `tts/worker.js`, which was cached on
 * first use — and there the cost is the whole voice, because Chrome refuses to start a
 * worker whose script response carries no COEP.
 *
 * So the three responses that need the pair state it themselves, whichever cache they come
 * from: the document (both), the worker script (COEP), and the runtime (`ortReply`, COEP).
 * Scoped to those three and to nothing else — the rest of the site keeps whatever the edge
 * sends it.
 */
function isolated(response, { document = false } = {}) {
  const headers = new Headers(response.headers);
  headers.set("cross-origin-embedder-policy", "require-corp");
  if (document) headers.set("cross-origin-opener-policy", "same-origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * The reply for one same-origin request, once its document is known.
 *
 * The shell cache is the reader's own furniture — its stylesheets, its fonts, the site's
 * footer art. This worker's scope is the whole site, so without the question above the same
 * prefixes answer for `/thoughts/`'s photographs and keep them in a cache documented as
 * never evicted, which is §I3's third gap. A request from any other page, or from no page,
 * is handed straight to the network and this worker keeps no copy of it.
 */
async function replyFor(event, url) {
  const request = event.request;
  if (url.pathname === CATALOGUE) return catalogReply(event, request);
  if (BOOK_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return bookReply(event, request);
  }
  // §18: the ONNX runtime is fetched from the bucket and kept under a path on this
  // origin, because ONNX Runtime resolves its own thread proxy and its `.wasm` relative
  // to the module's URL — and a `blob:` URL cannot answer that, which is a runtime that
  // reports "no available backend found". These bytes are the pack's, already hashed by
  // the page; this route only puts them back under a URL the runtime can resolve.
  if (url.pathname.startsWith(ORT_PREFIX)) return ortReply(url);
  // The reader's own worker script, and only it: the page starts it with
  // `new Worker(new URL("./worker.js", import.meta.url))`, and a copy cached before
  // `_headers` named this path would otherwise be served without COEP — which an isolated
  // document may not start, leaving every local voice with no worker at all.
  if (url.pathname === READER_WORKER) {
    return isolated(await shellReply(request, { fill: true }));
  }
  if (RUNTIME_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return shellReply(request, { fill: true });
  }
  // From here the answer depends on who asked: the site's shared furniture and the rest
  // of the shell belong to the reader's documents.
  if (!(await cameFromReader(event))) return fetch(request);
  if (
    SITE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    SITE_EXACT.includes(url.pathname)
  ) {
    return shellReply(request, { fill: true });
  }
  return shellReply(request, { fill: false });
}

/**
 * The first-party path the ONNX runtime is served from, and where its bytes really live.
 *
 * `parse` asks for `…/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`, this answers with the
 * entry the store kept under the bucket's URL of the same name. Nothing is fetched here:
 * if the file is not in the cache the runtime was not installed, and a 404 is the honest
 * answer — the page then falls back to the device voice.
 */
async function ortReply(url) {
  // This worker is the server for these three files, so it states what it is serving: a
  // cached copy keeps the headers it arrived with, and a module imported with a type that
  // is not JavaScript is refused by the browser before a byte of it runs.
  //
  // The COEP line is the same rule for a different gate. `ort-wasm-simd-threaded.mjs` is not
  // only a module: the threaded runtime starts its pthreads with
  // `new Worker(new URL(import.meta.url))`, and an isolated page may not start a worker whose
  // script response carries no COEP — the same refusal `_headers` answers for `tts/worker.js`.
  // A copy came from the bucket, which has none, so it is set here; without it four threads
  // are not four slower threads, they are a session that never opens.
  const typed = (hit, name) => {
    const type = name.endsWith(".wasm")
      ? "application/wasm"
      : name.endsWith(".mjs")
        ? "text/javascript"
        : "application/octet-stream";
    const headers = new Headers(hit.headers);
    headers.set("content-type", type);
    return isolated(new Response(hit.body, { status: 200, statusText: "OK", headers }));
  };
  // The store keeps these bytes under this very path (`packFiles` uses the path as the
  // cache key and `from` only as where to fetch), so the direct match is the usual one.
  for (const cacheName of await caches.keys()) {
    const cache = await caches.open(cacheName);
    const direct = await cache.match(url.href.split("?")[0]);
    if (direct) return typed(direct, url.pathname);
    // An install that kept the runtime under the bucket's own URL, which is what packs
    // written before this route existed did.
    const file = url.pathname.slice(ORT_PREFIX.length);
    const canonical = await cache.match(`${ORT_SOURCE}${file}`);
    if (canonical) return typed(canonical, url.pathname);
  }
  return new Response("", { status: 404, statusText: "the voice runtime is not downloaded" });
}

/** Whether a URL is one of the reader's two addresses, with or without its `.html`. */
function isReaderPath(pathname) {
  return READER_PATHS.includes(pathname) || pathname === `${READER_PATHS[0]}/`;
}

/**
 * Whether the request was made by a reader document.
 *
 * `clientId` names the document that asked, which is what a fetch event can see and a path
 * cannot: the same `/assets/images/city-cyclist.gif` is the reader's footer on one page and
 * another page's decoration on another. A client this worker cannot find — one that has
 * gone, or a request no document made — is not answered for: the network is the honest
 * reply, and the reader's own loads always have a live document behind them. Books, covers
 * and the voice come first through `bookReply`, so a book opened from the shelf keeps its
 * offline promise whatever this answers.
 */
async function cameFromReader(event) {
  if (!event.clientId) return false;
  try {
    const client = await self.clients.get(event.clientId);
    if (!client?.url) return false;
    return isReaderPath(new URL(client.url).pathname);
  } catch {
    return false;
  }
}

/**
 * A navigation while offline has to land on the document that was cached, even
 * though the visitor may have typed a URL with no `.html` on it.
 */
async function navigationReply(request) {
  const url = new URL(request.url);
  const isTheReader = isReaderPath(url.pathname);

  if (!isTheReader) {
    // Another page on this site. It is not cached here and this worker has no
    // business answering for it: an offline navigation to it fails as it should,
    // rather than being handed the reader over the homepage.
    try {
      return await fetch(request);
    } catch {
      return offline();
    }
  }

  const cache = await caches.open(SHELL_CACHE);
  // Every one of these is the reader document, so every one of them carries the pair —
  // a cached copy because it has to (§`isolated`), a fresh one because restating what
  // `_headers` already said costs nothing.
  const exact = await cache.match(request);
  if (exact) return isolated(exact, { document: true });
  const document = await cache.match(DOCUMENT);
  if (document) return isolated(document, { document: true });
  try {
    return isolated(await fetch(request), { document: true });
  } catch {
    return offline();
  }
}

/** Precached shell: cache first. Runtime fonts: cache first, then network. */
async function shellReply(request, { fill }) {
  const cache = await caches.open(SHELL_CACHE);
  // A pack's own request is neither filled here nor matched with `ignoreSearch`, for
  // the same two reasons `bookReply` does the same. The runtime prefixes include
  // `/assets/js/online-epub-reader/tts/`, which is exactly where a development pack
  // would sit, so a refused or cancelled install would otherwise leave its bytes in
  // the shell cache; and `?v=` is the only thing that separates one version of a file
  // from the next, so a planted `?v=old` must not answer a request for `?v=new`.
  const pack = isPackRequest(request);
  const hit = await cache.match(request, { ignoreSearch: !fill && !pack });
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (fill && !pack && response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return offline();
  }
}

/**
 * The catalogue: network first, cache as the answer when there is none (§B2).
 *
 * A failed fetch is not a failed visit: a reader on a train still gets the copy this
 * device last saw, which is what makes the shelf work offline at all.
 */
async function catalogReply(event, request) {
  const cache = await caches.open(BOOK_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      return response;
    }
    const hit = await cache.match(request, { ignoreSearch: true });
    return hit ?? response;
  } catch {
    const hit = await cache.match(request, { ignoreSearch: true });
    return hit ?? offline();
  }
}

/**
 * Books, covers and the model. Cache first, because these are the files a reader
 * opens twice; a fetch fills the cache and records the order it was used in.
 */
async function bookReply(event, request) {
  const cache = await caches.open(BOOK_CACHE);
  // A pack's own request is matched exactly, never with `ignoreSearch`. The page asks
  // for a manifest as `?oer-pack=1`, so an older build's copy under the bare path — a
  // manifest kept by the worker before it knew not to — would otherwise answer the
  // request for ever, and a re-uploaded manifest would never be seen. A pack's bytes
  // are the page's to fetch and hash, so nothing is lost by asking the network.
  const exact =
    isPackRequest(request) ||
    EXACT_ONLY.some((suffix) => new URL(request.url).pathname.endsWith(suffix));
  const hit = exact
    ? await cache.match(request)
    : await cache.match(request, { ignoreSearch: true });
  if (hit) {
    event.waitUntil(remember(request.url));
    return hit;
  }
  try {
    const response = await fetch(request);
    // The copy is written from a clone without holding the reply behind it. An
    // 8 MB model with a progress figure needs the body as it arrives: awaiting
    // the cache write first would hand the page one chunk at the end and turn a
    // figure the visitor watches into a figure that jumps from 0 to 100.
    // A model is written by the page, once, after the bytes have been checked
    // against their hash — so a download the visitor cancels leaves nothing here,
    // and a half-written file cannot read as "already downloaded".
    if (response.ok && !exact && !isPackRequest(request)) {
      event.waitUntil(fill(cache, request, response.clone()));
    }
    return response;
  } catch {
    return offline();
  }
}

/** Store one books-and-model response, and bound the cache afterwards. */
async function fill(cache, request, response) {
  try {
    await cache.put(request, response);
    await remember(request.url);
    await boundTheCache(cache);
  } catch {
    // A cache that refuses the copy is not a reason to fail a reply the page has
    // already been given.
  }
}

/** 504, so the page can tell "not downloaded" from "broken". */
function offline() {
  return new Response("", { status: 504, statusText: "Offline" });
}

// ---------------------------------------------------------------------------
// Bounding the books cache
// ---------------------------------------------------------------------------

async function readOrder(cache) {
  const record = await cache.match(ORDER_KEY);
  if (!record) return [];
  try {
    const value = await record.json();
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

async function remember(url) {
  const cache = await caches.open(BOOK_CACHE);
  const order = (await readOrder(cache)).filter((entry) => entry !== url);
  order.push(url);
  await cache.put(
    ORDER_KEY,
    new Response(JSON.stringify(order.slice(-500)), {
      headers: { "content-type": "application/json" },
    }),
  );
}

/**
 * Evict least-recently-used covers, then books, when this origin is close to its
 * quota. The shell cache is never touched: losing the page would be worse than
 * losing a book the visitor can fetch again.
 */
async function boundTheCache(cache) {
  let estimate = null;
  try {
    estimate = await navigator.storage.estimate();
  } catch {
    return;
  }
  if (!estimate || !estimate.quota) return;
  if (estimate.usage / estimate.quota < 0.85) return;

  const order = await readOrder(cache);
  const keys = (await cache.keys()).map((request) => request.url);
  const evictable = order.filter((url) => keys.includes(url));
  const covers = evictable.filter((url) => url.includes("/covers/"));
  const books = evictable.filter((url) => url.endsWith(".epub"));

  for (const url of [...covers, ...books]) {
    await cache.delete(url, { ignoreSearch: true });
    const next = (await readOrder(cache)).filter((entry) => entry !== url);
    await cache.put(
      ORDER_KEY,
      new Response(JSON.stringify(next), { headers: { "content-type": "application/json" } }),
    );
    try {
      const after = await navigator.storage.estimate();
      if (after.usage / after.quota < 0.7) return;
    } catch {
      return;
    }
  }
}
