const CACHE_NAME = 'trilingual-reader-pilot-v33';

const APP_SHELL = [
  './',
  './index.html',
  './config.js',
  './manifest.webmanifest',
  './css/styles.css',
  './js/auth.js',
  './js/stem-motion.js',
  './js/app.js',
  './data/catalog.json',
  './data/story.json',
  './data/books/book-02-colours-and-shapes/story.json',
  './data/books/book-03-friendly-pharmacist/story.json',
  './data/books/book-04-how-plants-drink/story.json',
  './data/books/book-05-market-maths-rm/story.json',
  './data/books/book-06-light-and-rainbows/story.json',
  './data/hanzi-strokes.json',
  './assets/icons/tigatales-logo.svg',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/audio/bedtime-lullaby.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only cache same-origin public PWA assets; never intercept Supabase, archive, admin, or teacher paths
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.includes('/archive/') ||
    url.pathname.includes('/supabase/') ||
    url.pathname.includes('admin.html') ||
    url.pathname.includes('/js/admin.js') ||
    url.pathname.includes('/css/admin.css') ||
    url.pathname.includes('teacher.html') ||
    url.pathname.includes('/js/teacher.js') ||
    url.pathname.includes('/css/teacher.css')
  ) {
    return;
  }

  // Bypass service worker for downloadable PDF workbooks so native download/print sheets work cleanly
  if (/\.pdf$/i.test(url.pathname)) return;

  // Pass Range requests (iOS Safari MP3 playback) straight to network
  if (request.headers.has('range')) {
    event.respondWith(fetch(request));
    return;
  }

  // Immutable media (WebP, MP3, PNG): Cache-First for instant mobile reading
  const isMedia = /\.(webp|gif|mp3|png|jpg|jpeg|svg|woff2?)$/i.test(url.pathname);
  if (isMedia) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // App shell (HTML, JS, CSS, JSON): Network-First so auth & story updates arrive immediately
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
