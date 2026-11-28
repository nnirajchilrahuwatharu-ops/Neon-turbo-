const CACHE_NAME = 'neon-turbo-v1';
const urlsToCache = [
  './',
  './index.html',
  // Add other static assets here if needed (e.g., fonts, CSS)
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        if (response) {
          return response;
        }
        return fetch(event.request);
      })
  );
});
