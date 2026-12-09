/* Statify service worker
   - Pages (navigations) and the app's own files: network-first, so a new deploy is picked up
     on the next load; the cached copy is only used when offline.
   - vendor/ libraries and Google Fonts: cache-first (pinned versions, never change).
   - Spotify API / auth and any non-GET request: never intercepted.
   Bump VERSION when vendor/ files change, so old copies are dropped. */
const VERSION = 'statify-v5';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './vendor/gsap.min.js',
  './vendor/ScrollTrigger.min.js',
  './vendor/chart.umd.min.js',
  './vendor/html2canvas.min.js',
  './vendor/jszip.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
    }
    return res;
  }));
}

function networkFirst(req) {
  return fetch(req).then(res => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
    }
    return res;
  }).catch(() => caches.match(req).then(hit => {
    if (hit) return hit;
    if (req.mode === 'navigate') return caches.match('./index.html');
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Live Spotify data and OAuth must always go straight to the network
  if (url.hostname.endsWith('spotify.com') || url.hostname.endsWith('scdn.co')) return;

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // OAuth callback (?code=…) must never be answered from cache
  if (url.searchParams.has('code') || url.searchParams.has('error')) return;

  if (url.pathname.includes('/vendor/')) {
    e.respondWith(cacheFirst(req));
    return;
  }

  e.respondWith(networkFirst(req));
});
