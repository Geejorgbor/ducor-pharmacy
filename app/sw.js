const CACHE_PREFIX = 'ducor-app-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const HOME = '/app/';
const SHELL_ASSETS = new Set([
  '/app/app.css',
  '/app/app.js',
  '/app/icons/ducor-64.png',
]);

self.addEventListener('install', (event) => {
  const shell = [HOME, ...SHELL_ASSETS].map((path) => new Request(path, {
    credentials: 'omit',
    redirect: 'error',
    cache: 'reload',
  }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(shell)));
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

async function shellResponse(request, path) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(path);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = cached && controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const response = await fetch(request, controller ? { signal: controller.signal } : undefined);
    if (response.status < 500 || !cached) return response;
  } catch {
    // Any fallback comes from the fixed public shell installed above.
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  return cached || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search) return;
  const isHome = request.mode === 'navigate' && [HOME, '/app/index.html'].includes(url.pathname);
  if (!isHome && (request.mode === 'navigate' || !SHELL_ASSETS.has(url.pathname))) return;
  event.respondWith(shellResponse(request, isHome ? HOME : url.pathname));
});
