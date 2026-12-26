/* Keeps the whole app on the phone so it opens offline. The build fills in the
   version and the file list. A new version takes over as soon as it is stored:
   iPhones can keep the app alive, so waiting for it to close may never end. */
const CACHE = 'nexanasikh-79c290458131';
const FILES = ["./","apple-touch-icon.png","assets/mobile-BRmO_915.js","assets/mobile-DZBLsTgH.css","assets/web-C1FzfxdG.js","assets/web-yWHQ0WJK.js","fonts/KawkabMono-Bold.ttf","fonts/KawkabMono-Regular.ttf","fonts/NotoKufiArabic-Bold.ttf","fonts/NotoKufiArabic-Regular.ttf","fonts/NotoNaskhArabic-Bold.ttf","fonts/NotoNaskhArabic-Regular.ttf","fonts/NotoNastaliqUrdu-Regular.ttf","fonts/NotoSansSyriacEastern-Regular.ttf","fonts/NotoSansSyriacEstrangela-Regular.ttf","fonts/NotoSansSyriacWestern-Regular.ttf","fonts/NotoSerif-Bold.ttf","fonts/NotoSerif-Regular.ttf","fonts/Scheherazade-Bold.ttf","fonts/Scheherazade-Regular.ttf","fonts/Thabit-Bold.ttf","fonts/Thabit.ttf","fonts/amiri-bold.ttf","fonts/amiri-regular.ttf","fonts/amiritypewriter-bold.ttf","fonts/amiritypewriter-regular.ttf","icon-192.png","icon-256.png","icon-512.png","icon.png","language/LGPL-2.1.txt","language/NOTICE.md","language/bi-01.tsv.txt","language/bi-02.tsv.txt","language/bi-03.tsv.txt","language/bi-04.tsv.txt","language/bi-05.tsv.txt","language/curated.json.txt","language/dakshina-01.tsv.txt","language/dakshina-02.tsv.txt","language/dakshina-03.tsv.txt","language/dakshina-04.tsv.txt","language/indiccorp-01.tsv.txt","language/translit.tsv.txt","language/tri-01.tsv.txt","language/tri-02.tsv.txt","language/tri-03.tsv.txt","language/uni-01.tsv.txt","language/ur.dic.txt","language/urdu_frequency.txt","licenses/OFL-1.1.txt","licenses/THIRD-PARTY-NOTICES.md","manifest.webmanifest"];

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
