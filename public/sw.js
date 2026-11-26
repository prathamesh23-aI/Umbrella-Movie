const ASSET_CACHE = 'umbrella-assets-v1';
const DATA_CACHE = 'umbrella-catalog-v1';
const SHELL_CACHE = 'umbrella-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([ASSET_CACHE, DATA_CACHE, SHELL_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (validCaches.has(key) ? undefined : caches.delete(key)))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isImmutableBundle(pathname) {
  return (
    pathname.startsWith('/assets/') &&
    !pathname.startsWith('/assets/aistudio/') &&
    /\.(?:js|css|woff2)$/i.test(pathname)
  );
}

function isCacheableStaticData(pathname) {
  return (
    pathname.startsWith('/assets/aistudio/') ||
    pathname === '/api/catalog-meta.json' ||
    /^\/api\/catalog-shard-\d+\.json$/.test(pathname) ||
    /^\/api\/episodes-\d+\.json$/.test(pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/cdn-cgi/')) return;
  if (
    url.pathname.startsWith('/api/') &&
    !isCacheableStaticData(url.pathname)
  ) {
    return;
  }

  // Immutable hashed Vite JS/CSS/font bundles: cache-first
  if (isImmutableBundle(url.pathname)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          void cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Catalog shards and static mascot assets: stale-while-revalidate
  if (isCacheableStaticData(url.pathname)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              void cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // HTML navigations: network-first with offline fallback to cached shell
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname === '/') {
            const copy = response.clone();
            void caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('/')) || Response.error();
        })
    );
  }
});
