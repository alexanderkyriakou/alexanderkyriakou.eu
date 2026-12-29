const BUILD_ID = "202612291142";
const SHELL_CACHE = `oer-shell-${BUILD_ID}`;
const BOOK_CACHE = `oer-books-${BUILD_ID}`;

const ORDER_KEY = "/__oer-cache-order";

const DOCUMENT = "/ak/epub-reader";

const READER_PATHS = ["/ak/epub-reader", "/ak/epub-reader.html"];

const SHARE_CACHE = `oer-share-${BUILD_ID}`;
const SHARE_KEY = "/__oer-shared-epub";
const SHARE_LANDING = "/ak/epub-reader?shared=1";

const versioned = (path) => `${path}?v=${BUILD_ID}`;

const ORT_PREFIX = "/assets/js/epub-reader/tts/ort/";
const ORT_SOURCE = "https://models.alexanderkyriakou.eu/tts/ort/";

const READER_WORKER = "/assets/js/epub-reader/tts/worker.js";

const SHELL = [
  DOCUMENT,
  "/assets/css/main.css",
  "/assets/css/thoughts.css",
  "/assets/css/epub-reader.css",

  "/assets/fonts/commissioner-regular-400.woff2",
  "/assets/fonts/commissioner-medium-500.woff2",
  "/assets/fonts/commissioner-semibold-600.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-regular.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-italic.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-500.woff2",
  "/assets/fonts/stix-two-text-v12-greek_latin-500italic.woff2",

  "/assets/js/epub-reader/app.min.js",
  "/assets/js/epub-reader/platform.min.js",
  "/assets/js/epub-reader/annotations.min.js",
  "/assets/js/epub-reader/tts.min.js",

  "/assets/js/epub-reader/dictionary.min.js",

  READER_WORKER,
  "/assets/js/epub-reader/tts/neutts.js",
  "/assets/js/epub-reader/tts/packs/neutts-runtime.js",

  "/assets/images/thoughts/epub-reader/icons/matita-sprite.svg",

  "/assets/images/thoughts/epub-reader/icons/dictionary.svg",
  versioned("/assets/js/epub-reader/epub_reader.js"),
  versioned("/assets/js/epub-reader/epub_reader_bg.wasm"),
  "/manifest.webmanifest",
  "/assets/images/thoughts/epub-reader/app-icons/icon-192.png",
  "/assets/images/thoughts/epub-reader/app-icons/icon-512.png",
  "/assets/images/thoughts/epub-reader/app-icons/icon-512-maskable.png",
  "/assets/images/thoughts/epub-reader/app-icons/apple-touch-icon.png",

  "/assets/images/thoughts/epub-reader/app-icons/epub-reader-logo.svg",

  "/assets/images/footer_bg.webp",
  "/assets/images/footer_bg-mobile.png",
  "/assets/images/calvin-hobbes-transparent.webp",
  "/assets/images/calvin-baloon.webp",
  "/assets/images/mf-bicycle.webp",
  "/assets/images/city-cyclist.gif",
];

const RUNTIME_PREFIXES = [

  "/assets/js/epub-reader/",
];

const SITE_PREFIXES = ["/assets/fonts/", "/assets/images/"];
const SITE_EXACT = ["/assets/js/main.js", "/assets/js/balloon-pop.js", "/favicon.ico"];

const EXACT_ONLY = [".gguf"];
const SAMPLE_PREFIX = "/assets/data/epub-reader/samples/";

const BOOK_PREFIXES = [
  "/assets/data/epub-reader/",
];

const CATALOGUE = "/assets/data/epub-reader/catalog.json";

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

      const queue = [...SHELL];
      const installer = async () => {
        for (;;) {
          const url = queue.shift();
          if (!url) return;
          try {
            const response = await fetch(url, { cache: "no-cache" });

            if (response.redirected) {
              missing.push(`${url} (redirected to ${new URL(response.url).pathname})`);
            } else if (response.ok) {
              await cache.put(url, response);
            } else {
              missing.push(`${url} (${response.status})`);
            }
          } catch {
            missing.push(url);
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, installer));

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

      if (oldBooks.length) {
        const target = await caches.open(BOOK_CACHE);
        for (const name of oldBooks) {
          const source = await caches.open(name);
          for (const request of await source.keys()) {
            const sample = new URL(request.url).pathname.startsWith(SAMPLE_PREFIX);
            if (await target.match(request, { ignoreSearch: !sample })) continue;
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

              !name.startsWith("oer-share-") &&
              name !== SHELL_CACHE &&
              name !== BOOK_CACHE,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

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

  event.respondWith(replyFor(event, url));
});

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

  }
  if (!file) {
    return Response.redirect(new URL("/ak/epub-reader?shared=none", self.location.origin), 303);
  }
  try {
    const cache = await caches.open(SHARE_CACHE);
    await cache.put(
      SHARE_KEY,
      new Response(file, {
        headers: {
          "content-type": file.type || "application/epub+zip",

          "x-oer-filename": encodeURIComponent(file.name || "shared.epub"),
        },
      }),
    );
  } catch {
    return Response.redirect(new URL("/ak/epub-reader?shared=none", self.location.origin), 303);
  }
  return Response.redirect(new URL(SHARE_LANDING, self.location.origin), 303);
}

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

async function replyFor(event, url) {
  const request = event.request;
  if (url.pathname === CATALOGUE) return catalogReply(event, request);
  if (BOOK_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return bookReply(event, request);
  }

  if (url.pathname.startsWith(ORT_PREFIX)) return ortReply(url);

  if (url.pathname === READER_WORKER) {
    return isolated(await shellReply(request, { fill: true }));
  }
  if (RUNTIME_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return shellReply(request, { fill: true });
  }

  if (!(await cameFromReader(event))) return fetch(request);
  if (
    SITE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    SITE_EXACT.includes(url.pathname)
  ) {
    return shellReply(request, { fill: true });
  }
  return shellReply(request, { fill: false });
}

async function ortReply(url) {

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

  for (const cacheName of await caches.keys()) {
    const cache = await caches.open(cacheName);
    const direct = await cache.match(url.href.split("?")[0]);
    if (direct) return typed(direct, url.pathname);

    const file = url.pathname.slice(ORT_PREFIX.length);
    const canonical = await cache.match(`${ORT_SOURCE}${file}`);
    if (canonical) return typed(canonical, url.pathname);
  }
  return new Response("", { status: 404, statusText: "the voice runtime is not downloaded" });
}

function isReaderPath(pathname) {
  return READER_PATHS.includes(pathname) || pathname === `${READER_PATHS[0]}/`;
}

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

async function navigationReply(request) {
  const url = new URL(request.url);
  const isTheReader = isReaderPath(url.pathname);

  if (!isTheReader) {

    try {
      return await fetch(request);
    } catch {
      return offline();
    }
  }

  const cache = await caches.open(SHELL_CACHE);

  const isDocument = (response) => {
    try {
      return READER_PATHS.includes(new URL(response.url).pathname);
    } catch {
      return false;
    }
  };
  const exact = await cache.match(request);
  if (isDocument(exact)) return isolated(exact, { document: true });
  const document = await cache.match(DOCUMENT);
  if (isDocument(document)) return isolated(document, { document: true });
  try {
    return isolated(await fetch(request), { document: true });
  } catch {
    return offline();
  }
}

async function shellReply(request, { fill }) {
  const cache = await caches.open(SHELL_CACHE);

  const pack = isPackRequest(request);
  const hit = await cache.match(request, { ignoreSearch: !fill && !pack });
  if (hit) return hit;
  try {

    const { pathname } = new URL(request.url);
    const voiceModule = pathname.startsWith("/assets/js/epub-reader/tts/") && pathname.endsWith(".js");
    const response = await fetch(request, voiceModule ? { cache: "no-cache" } : undefined);
    if (fill && !pack && response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return offline();
  }
}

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

async function bookReply(event, request) {
  const cache = await caches.open(BOOK_CACHE);

  const exact =
    isPackRequest(request) ||
    EXACT_ONLY.some((suffix) => new URL(request.url).pathname.endsWith(suffix));

  const sample = new URL(request.url).pathname.startsWith(SAMPLE_PREFIX);
  const hit = await cache.match(request, { ignoreSearch: !exact && !sample });
  if (hit) {
    event.waitUntil(remember(request.url));
    return hit;
  }
  try {
    const response = await fetch(request);

    if (response.ok && !exact && !isPackRequest(request)) {
      event.waitUntil(fill(cache, request, response.clone()));
    }
    return response;
  } catch {
    return offline();
  }
}

async function fill(cache, request, response) {
  try {
    await cache.put(request, response);
    await remember(request.url);
    await boundTheCache(cache);
  } catch {

  }
}

function offline() {
  return new Response("", { status: 504, statusText: "Offline" });
}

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
