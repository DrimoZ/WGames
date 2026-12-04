// Keeps the app shell so the game opens without network. Game data always comes from the API.
const CACHE = 'wgames-shell-v1';

// Built files carry a content hash in their name (main-AB12CD34.js): a cached copy never goes stale.
const HASHED = /-[A-Z0-9]{8}\.\w+$/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The API and share previews are not the app: caching one of them under '/' would replace it offline.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/s/')) return;

  if (HASHED.test(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fromNetwork(request)));
    return;
  }

  // Pages, translations and icons: the network first so updates show at once, the cache when offline.
  // Every page is the same app shell, kept under '/'.
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith(fromNetwork(request, key).catch(() => caches.match(key)));
});

function fromNetwork(request, key = request) {
  return fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(key, copy));
    }
    return response;
  });
}
