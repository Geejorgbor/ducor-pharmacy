// Ducor app service worker: small app-shell precache, offline fallback,
// stale-while-revalidate for images and the product catalog, capped caches.
// Written in ES2017 (no optional catch binding / optional chaining) so it
// parses on older Android Chrome, Samsung Internet and iOS 11.3+ Safari.
var VERSION = 'v3';
var PREFIX = 'ducor-app-';
var SHELL_CACHE = PREFIX + 'shell-' + VERSION;
var IMAGE_CACHE = PREFIX + 'images-' + VERSION;
var DATA_CACHE = PREFIX + 'data-' + VERSION;
var KEEP = [SHELL_CACHE, IMAGE_CACHE, DATA_CACHE];
var HOME = '/app/';
var OFFLINE = '/app/offline.html';
var SHELL_ASSETS = ['/app/app.css', '/app/app.js', '/app/icons/ducor-64.png'];
var IMAGE_LIMIT = 24;
var CATALOG_PATH = '/assets/shop.js';
var NETWORK_TIMEOUT = 4000;

function isCacheable(response) {
  return !!response && response.ok && response.type === 'basic' && !response.redirected;
}

function readCache(name, key) {
  return caches.open(name).then(function (cache) {
    return cache.match(key).then(function (cached) {
      return { cache: cache, cached: cached };
    });
  }).catch(function () {
    // Blocked or unavailable storage is equivalent to a cache miss online.
    return { cache: null, cached: null };
  });
}

function trimCache(name, limit) {
  return caches.open(name).then(function (cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= limit) return;
      return Promise.all(keys.slice(0, keys.length - limit).map(function (key) { return cache.delete(key); }));
    });
  });
}

self.addEventListener('install', function (event) {
  // 'no-cache' revalidates against the HTTP cache (a 304 when nothing changed),
  // so installing does not download files the page has just loaded again.
  var requests = [HOME, OFFLINE].concat(SHELL_ASSETS).map(function (path) {
    return new Request(path, { credentials: 'omit', redirect: 'error', cache: 'no-cache' });
  });
  event.waitUntil(caches.open(SHELL_CACHE).then(function (cache) {
    return Promise.all(requests.map(function (request) {
      return fetch(request).then(function (response) {
        if (!isCacheable(response)) throw new Error('Bad shell response for ' + request.url);
        return cache.put(request, response);
      });
    }));
  }).catch(function () {
    // Install the network fallback even if the browser cannot save the shell.
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf('ducor-app-') === 0 && KEEP.indexOf(key) === -1;
    }).map(function (key) { return caches.delete(key); }));
  }).catch(function () {}).then(function () { return self.clients.claim(); }));
});

function fetchWithTimeout(request, ms) {
  var controller = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = null;
  return new Promise(function (resolve, reject) {
    timer = setTimeout(function () {
      if (controller) controller.abort();
      reject(new Error('timeout'));
    }, ms);
    fetch(request, controller ? { signal: controller.signal } : undefined).then(resolve, reject);
  }).then(function (response) {
    clearTimeout(timer);
    return response;
  }, function (error) {
    clearTimeout(timer);
    throw error;
  });
}

function offlinePage() {
  return readCache(SHELL_CACHE, OFFLINE).then(function (entry) {
    return entry.cached || Response.error();
  });
}

// Other /app/ pages: network, then the friendly offline page.
function pageResponse(request) {
  return fetch(request).catch(offlinePage);
}

// Home, CSS, JS and the header icon use the network, with a cached fallback.
function shellResponse(event, path) {
  var request = event.request;
  return readCache(SHELL_CACHE, path).then(function (entry) {
    var network = entry.cached ? fetchWithTimeout(request, NETWORK_TIMEOUT) : fetch(request);
    return network.then(function (response) {
      if (entry.cache && isCacheable(response)) {
        event.waitUntil(entry.cache.put(path, response.clone()).catch(function () {}));
      }
      return response.status >= 500 && entry.cached ? entry.cached : response;
    }, function () {
      return entry.cached || (path === HOME ? offlinePage() : Response.error());
    });
  });
}

// Images and the catalog: serve the cached copy at once, refresh it in the background.
function staleWhileRevalidate(event, cacheName, limit, onlyLatestOfPath) {
  var request = event.request;
  return readCache(cacheName, request).then(function (entry) {
    var cache = entry.cache;
    var cached = entry.cached;
    if (!cache) return fetch(request);
    var refresh = fetch(request).then(function (response) {
      if (!isCacheable(response)) return response;
      var copy = response.clone();
      var stored = Promise.resolve();
      if (onlyLatestOfPath) {
        var path = new URL(request.url).pathname;
        stored = cache.keys().then(function (keys) {
          return Promise.all(keys.filter(function (key) {
            return new URL(key.url).pathname === path && key.url !== request.url;
          }).map(function (key) { return cache.delete(key); }));
        });
      }
      stored = stored.then(function () { return cache.put(request, copy); })
        .then(function () { return trimCache(cacheName, limit); });
      event.waitUntil(stored.catch(function () {}));
      return response;
    });
    if (cached) {
      event.waitUntil(refresh.catch(function () {}));
      return cached;
    }
    return refresh;
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  var path = url.pathname;

  if (request.mode === 'navigate') {
    if (path === HOME || path === '/app/index.html') {
      if (!url.search) event.respondWith(shellResponse(event, HOME));
      return;
    }
    if (path.indexOf('/app/') === 0) event.respondWith(pageResponse(request));
    return;
  }
  if (url.search === '' && SHELL_ASSETS.indexOf(path) !== -1) {
    event.respondWith(shellResponse(event, path));
    return;
  }
  if (url.search === '' && path.indexOf('/app/images/') === 0) {
    event.respondWith(staleWhileRevalidate(event, IMAGE_CACHE, IMAGE_LIMIT, false));
    return;
  }
  if (path === CATALOG_PATH) {
    event.respondWith(staleWhileRevalidate(event, DATA_CACHE, 1, true));
  }
});

// The page asks once to keep the images it is already showing for offline use.
// Only this app's own image paths are accepted, and only a few of them.
self.addEventListener('message', function (event) {
  var data = event.data;
  if (!data || data.type !== 'cache-images' || !Array.isArray(data.urls)) return;
  var urls = data.urls.slice(0, 8).filter(function (value) {
    try {
      var url = new URL(value, self.location.origin);
      return url.origin === self.location.origin && url.search === '' && url.pathname.indexOf('/app/images/') === 0;
    } catch (error) {
      return false;
    }
  });
  if (!urls.length) return;
  event.waitUntil(caches.open(IMAGE_CACHE).then(function (cache) {
    return Promise.all(urls.map(function (value) {
      return cache.match(value).then(function (hit) {
        if (hit) return;
        return fetch(new Request(value, { credentials: 'omit', cache: 'no-cache' })).then(function (response) {
          if (isCacheable(response)) return cache.put(value, response);
        });
      }).catch(function () {});
    }));
  }).then(function () { return trimCache(IMAGE_CACHE, IMAGE_LIMIT); }).catch(function () {}));
});
