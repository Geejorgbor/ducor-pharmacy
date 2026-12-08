const CACHE_PREFIX = 'ducor-app-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const HOME = '/app/';
const SHELL = [
  HOME,
  '/app/app.css',
  '/app/app.js',
  '/app/manifest.webmanifest',
  '/app/icons/ducor-192.png',
  '/app/icons/ducor-512.png',
  '/assets/hero-photo-real.jpg',
  '/assets/product-prescription.jpg',
  '/assets/product-otc.jpg',
  '/assets/product-vitamins.jpg',
  '/assets/inter-latin-400-normal-C38fXH4l.woff2',
  '/assets/inter-latin-600-normal-LgqL8muc.woff2',
  '/assets/playfair-display-latin-400-normal-CFtfchNt.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(
    SHELL.map((path) => new Request(path, { cache: 'reload' })),
  )));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search) return;

  const isHome = request.mode === 'navigate' && [HOME, '/app/index.html'].includes(url.pathname);
  if (!isHome && !SHELL.includes(url.pathname)) return;

  event.respondWith((async () => {
    if (isHome) {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
      } catch {
        // Fall back to the installed shell when the connection is unavailable.
      }
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(HOME)) || Response.error();
    }

    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(url.pathname)) || fetch(request);
  })());
});
