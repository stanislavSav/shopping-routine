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
// 2. data/products.json  -> network first, then cache.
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

// `./` resolves against the worker location, so the scope prefix is correct
// whatever the repository is called.
const START_URL = new URL('./', self.location).href;
const PRODUCT_BASE_PATH = new URL('./data/products.json', self.location).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // The start URL is the one document the app must always be able to open.
      await cache.add(new Request(START_URL, { cache: 'reload' })).catch(() => undefined);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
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
    const cached = (await cache.match(request)) ?? (await cache.match(START_URL));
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
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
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
