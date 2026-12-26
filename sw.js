// sw.js — CareRoute v3 Service Worker (/pawfund-lite/ scope)
const CACHE_NAME = 'careroute-v3-shell-v1';
const CORE_ASSETS = [
  '/pawfund-lite/',
  '/pawfund-lite/index.html',
  '/pawfund-lite/manifest.webmanifest',
  '/pawfund-lite/css/tokens.css',
  '/pawfund-lite/css/app.css',
  '/pawfund-lite/js/state.js',
  '/pawfund-lite/js/router.js',
  '/pawfund-lite/js/poster.js',
  '/pawfund-lite/js/chat.js',
  '/pawfund-lite/js/model.js',
  '/pawfund-lite/js/photoCoach.js',
  '/pawfund-lite/js/fundraiser.js',
  '/pawfund-lite/js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('.json') && url.pathname.includes('careroute_v2')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res.ok && url.pathname.startsWith('/pawfund-lite/')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
