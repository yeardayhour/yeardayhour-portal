const CACHE_NAME = 'yeardayhour-portal-v20';
const PORTAL_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/styles.css?v=20.0',
  '/config.js?v=10.0',
  '/script.js?v=20.0',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/pwa-192x192.png',
  '/icons/pwa-512x512.png',
  '/icons/apple-touch-icon.png',
];

const PORTAL_ONLY_PATHS = new Set([
  '/',
  '/index.html',
  '/styles.css',
  '/config.js',
  '/script.js',
  '/manifest.webmanifest',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PORTAL_SHELL_ASSETS)).catch(() => {})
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

  // Never intercept API routes or sub-applications
  const isPortalAsset = PORTAL_ONLY_PATHS.has(url.pathname) || url.pathname.startsWith('/icons/');
  if (!isPortalAsset) return;

  event.respondWith(
    fetch(request)
      .then((networkRes) => {
        if (networkRes && networkRes.ok) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => caches.match(request))
  );
});
