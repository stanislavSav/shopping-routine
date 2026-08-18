// Service worker for Einkaufsroutine.
//
// Three rules, in the order the fetch handler applies them:
//
// 1. Navigation request  -> network first, with a 1.5 s timeout, then cache.
//    A new deploy renames the hashed asset files, so a cached document would
//    point at files that no longer exist. Network first keeps the document and
//    the assets in step. The timeout keeps the app fast when the connection is
//    poor, which is the normal state inside a store.
//
// 2. data/products.enc   -> network first, then cache.
//    The Product Base changes whenever the Analyzer runs. Fresh data matters,
//    and the cached copy keeps the app usable offline.
//
// 3. Any other same-origin GET -> cache first, fill the cache on a miss.
//    Built assets carry a content hash in the file name, so a cached asset is
//    never stale.
//
// The worker precaches nothing at install time. The first visit fills the cache
// through rule 3, which needs no build-time asset manifest.

const CACHE = 'einkaufsroutine-v1';
const NAVIGATION_TIMEOUT_MS = 1500;

// A server may answer with `Vary: Origin`, and `cache.match` honours `Vary` by
// default. A font is requested in `no-cors` mode and carries no `Origin` header,
// so it would never match the entry stored for it and the app would silently
// fall back to a system font while offline. Ignoring `Vary` fixes the lookup for
// every cached response.
const MATCH = { ignoreVary: true };

// `./` resolves against the worker location, so the scope prefix is correct
// whatever the repository is called.
const START_URL = new URL('./', self.location).href;
const PRODUCT_BASE_PATH = new URL('./data/products.enc', self.location).pathname;

/**
 * Warm the cache at install time.
 *
 * A worker does not intercept the requests of the page that registered it, so
 * without this the first visit caches nothing and the app is offline-ready only
 * from the second visit onwards. Somebody who installs the app and walks into a
 * shop would find it broken.
 *
 * The document is the manifest: it lists the hashed assets, and the stylesheets
 * list the fonts. Thumbnails are left out on purpose, because there are hundreds
 * and they fill the cache on first browse instead.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await warmCache(cache).catch(() => undefined);
      await self.skipWaiting();
    })(),
  );
});

async function warmCache(cache) {
  const response = await fetch(new Request(START_URL, { cache: 'reload' }));
  if (!response.ok) return;

  const html = await response.clone().text();
  await cache.put(START_URL, response);

  const assets = [...html.matchAll(/[^"'()\s]*\/assets\/[^"'()\s]+/g)].map(
    (match) => new URL(match[0], self.location).href,
  );

  // The fonts are referenced from the CSS, not from the document.
  const fromCss = [];
  for (const url of assets.filter((asset) => asset.endsWith('.css'))) {
    const css = await fetch(url)
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => '');
    for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      if (!match[1].startsWith('data:')) fromCss.push(new URL(match[1], url).href);
    }
  }

  const wanted = new Set([...assets, ...fromCss, new URL(PRODUCT_BASE_PATH, self.location).href]);
  // One failure must not abandon the rest, so cache.addAll is not used.
  await Promise.all(
    [...wanted].map((url) =>
      fetch(url)
        .then((asset) => (asset.ok ? cache.put(url, asset) : undefined))
        .catch(() => undefined),
    ),
  );
}

// A build before the Product Base was encrypted served the plaintext
// `data/products.json`, so a phone that ran that build still holds it in the
// cache. Delete it on activation. The file is no longer served, so nothing
// refills it.
const LEGACY_PLAINTEXT = new URL('./data/products.json', self.location).pathname;

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));

      const cache = await caches.open(CACHE);
      for (const request of await cache.keys()) {
        if (new URL(request.url).pathname === LEGACY_PLAINTEXT) await cache.delete(request);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request, event));
    return;
  }
  if (url.pathname === PRODUCT_BASE_PATH) {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function navigationResponse(request, event) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request), NAVIGATION_TIMEOUT_MS);
    if (response.ok) {
      cache.put(START_URL, response.clone());
      // Every deploy renames the hashed assets, so the old file names would
      // stay in the cache for ever. The fresh document lists the assets that
      // are still in use, so the document works as the prune manifest.
      const html = response.clone().text();
      event.waitUntil(html.then((text) => pruneAssets(cache, text)).catch(() => undefined));
    }
    return response;
  } catch {
    // Offline, or the network took too long. The app is a single document, so
    // the cached start URL answers every route.
    const cached =
      (await cache.match(request, MATCH)) ?? (await cache.match(START_URL, MATCH));
    if (cached) return cached;
    throw new Error('Offline and no cached document available');
  }
}

/** Delete cached files under assets/ that the current document does not use. */
async function pruneAssets(cache, documentHtml) {
  const inUse = new Set(
    [...documentHtml.matchAll(/[^"'()\s]*\/assets\/[^"'()\s]+/g)].map(
      (match) => new URL(match[0], self.location).pathname,
    ),
  );
  if (inUse.size === 0) return; // Unexpected document shape. Delete nothing.

  const requests = await cache.keys();
  await Promise.all(
    requests
      .filter((request) => {
        const path = new URL(request.url).pathname;
        return path.includes('/assets/') && !inUse.has(path);
      })
      .map((request) => cache.delete(request)),
  );
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, MATCH);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, MATCH);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

function withTimeout(promise, milliseconds) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), milliseconds);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
