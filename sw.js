/* Statify service worker
   - Pages (navigations) and the app's own files: network-first, so a new deploy is picked up
     on the next load; the cached copy is only used when offline.
   - vendor/ libraries and Google Fonts: cache-first (pinned versions, never change).
   - css/ and js/ are the app's own files: network-first like the page, precached for offline.
   - Spotify API / auth and any non-GET request: never intercepted.
   Bump VERSION when files are added, renamed or removed, so old copies are dropped. */
const VERSION = 'statify-v6';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/00-base.css',
  './css/01-phase2.css',
  './css/02-phase6-share.css',
  './css/03-phase5-gamification.css',
  './css/04-phase4-personality.css',
  './css/05-phase3.css',
  './css/06-phase7-cinematic.css',
  './css/07-phase10-youtube.css',
  './js/00-safety.js',
  './js/01-app-core.js',
  './js/02-spotify-live.js',
  './js/03-phase2-insights.js',
  './js/04-phase3-advanced.js',
  './js/05-phase4-personality.js',
  './js/06-phase5-gamification.js',
  './js/07-phase6-share.js',
  './js/08-phase7-cinematic.js',
  './js/09-phase8-discovery.js',
  './js/10-phase10-youtube.js',
  './js/11-pwa.js',
  './js/12-pip-player.js',
  './js/13-compare-slider.js',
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
