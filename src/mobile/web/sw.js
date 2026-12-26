/* Keeps the whole app on the phone so it opens offline. The build fills in the
   version and the file list. A new version takes over as soon as it is stored:
   iPhones can keep the app alive, so waiting for it to close may never end. */
const CACHE = 'nexanasikh-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // The version before this one stays, for a page that is still open on it.
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('nexanasikh-') && key !== CACHE).slice(0, -1).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((saved) => saved || caches.match(event.request, { ignoreSearch: true }))
      .then((saved) => saved || fetch(event.request)),
  );
});
