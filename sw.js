// ꧁ الهاشمي ꧂ service worker: the app must open WITHOUT internet, fast.
// On install the ENTIRE app shell is precached, so an offline open never
// waits on the network. Shell files are served cache-first (instant) and
// refreshed in the background when online; the fresh copy is used on the
// next open, never blocking the current one. Navigation requests fall
// back to the cached index.html offline.
// Downloaded surahs / lectures / story voice live in their own caches
// (and IndexedDB) and are NEVER deleted here — activate only removes
// old 'al-hashemi-*' shell caches, plus the one poisoned v1 TTS cache (see below).
// Story voice (استمع للقصة): Google TTS chunks are cached cache-first in
// 'mktbty-tts-v2' (opaque responses; the endpoint sends no CORS header),
// so a listened/downloaded story replays fully offline. Every TTS
// request MUST go out with referrerPolicy 'no-referrer': Google answers
// 404 when the Referer is the github.io site (verified 2026-12-13),
// 200 MP3 with no Referer. The old v1 TTS cache holds those
// 404 HTML pages stored as if they were audio ("downloaded but
// silent"), so activate deletes it explicitly and the app now reads
// only v2 — download badges reset honestly and stories re-download
// as real, verified MP3. A response smaller than 4096 bytes is never
// cached (shortest real chunk MP3 observed 15,360 B; the error page
// is 1,724 B), so an error response can never poison v2.
const CACHE = 'al-hashemi-v11';
const TTS_CACHE = 'mktbty-tts-v2';
// Everything needed to open and use the app offline. Keep in sync with
// the split files index.html loads (see publish notes in al-hashimi-work).
const SHELL = [
  './',
  'index.html',
  'app.js',
  'app.css',
  'texts.js',
  'images.js',
  'audio1.js',
  'audio2.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(
        SHELL.map((path) =>
          // cache:'reload' so a new version never precaches stale files
          // from the browser HTTP cache. One missing file must not fail
          // the whole install — runtime caching will fill any gap.
          fetch(path, { cache: 'reload' })
            .then((response) => {
              if (response && response.ok) return cache.put(path, response);
              return undefined;
            })
            .catch(() => undefined)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) =>
            (key.startsWith('al-hashemi-') && key !== CACHE) ||
            key === 'mktbty-tts-v1' // poisoned: 404 HTML stored as audio
          )
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'translate.google.com' && url.pathname === '/translate_tts') {
    event.respondWith(
      caches.open(TTS_CACHE).then(async (cache) => {
        const cached = await cache.match(request.url);
        if (cached) return cached;
        const response = await fetch(request.url, { mode: 'no-cors', referrerPolicy: 'no-referrer' });
        if (response && (response.ok || response.type === 'opaque')) {
          // Size gate: opaque hides the status, so a 404/429 error page
          // looks like success. Real chunk MP3s are >= 15,360 B; error
          // pages are ~1,724 B. Never cache anything under 4096 B — the
          // audio element errors instead and the app evicts/retries.
          let bigEnough = true;
          try {
            const blob = await response.clone().blob();
            if (blob && blob.size < 4096) bigEnough = false;
          } catch (e) { /* size unavailable: app-side verify still guards */ }
          if (bigEnough) {
            try { await cache.put(request.url, response.clone()); } catch (e) { /* quota: play anyway */ }
          }
        }
        return response;
      })
    );
    return;
  }
  if (url.origin !== self.location.origin) return; // audio/video streams go direct
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            // waitUntil so the worker is not killed before the (large)
            // shell files finish landing in the cache.
            event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
          }
          return response;
        })
        .catch(() => cached);
      if (cached) return cached; // instant open, online or offline
      try {
        return await network;
      } catch (e) {
        // Offline navigation with nothing cached for this URL: serve the
        // app shell so the program still opens instead of hanging.
        if (request.mode === 'navigate') {
          const shell = await cache.match('index.html') || await cache.match('./');
          if (shell) return shell;
        }
        throw e;
      }
    })
  );
});
