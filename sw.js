// ꧁ الهاشمي ꧂ service worker: the app must open WITHOUT internet, fast.
// On install the ENTIRE app shell is precached, so an offline open never
// waits on the network. Shell files are served cache-first (instant) and
// refreshed in the background when online; the fresh copy is used on the
// next open, never blocking the current one. Navigation requests fall
// back to the cached index.html offline.
// Downloaded surahs / lectures / story voice live in their own caches
// (and IndexedDB) and are NEVER deleted here — activate only removes
// old 'al-hashemi-*' shell caches, plus the one poisoned v1 TTS cache (see below).
// Story voice (استمع للقصة) does NOT pass through this worker at all
// (2026-12-13, 4th fix): fetch() from inside the SW reached Google
// with the site Referer, Google answered 404 (1,724 B HTML), the
// app's size gate rejected every chunk and the download counter
// stayed at 0 forever. The page now fetches chunks itself
// (no-cors + no-referrer), verifies each one, and stores verified
// blobs in IndexedDB ('mktbty-tts-audio'), playing from blob URLs.
// Activate deletes the old v1/v2 TTS caches; badges reset honestly.
const CACHE = 'al-hashemi-v25';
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
      // Sequential precache (2026-12-13 freeze fix): fetching + writing
      // the whole ~13MB shell in parallel saturated slow phones right
      // after an update and the home screen felt frozen. One file at a
      // time; cache:'reload' so a new version never precaches stale
      // files. One missing file must not fail the whole install.
      .then(async (cache) => {
        for (const path of SHELL) {
          try {
            const response = await fetch(path, { cache: 'reload' });
            if (response && response.ok) await cache.put(path, response);
          } catch (e) { /* runtime caching fills any gap */ }
        }
      })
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
            key === 'mktbty-tts-v1' || key === 'mktbty-tts-v2' // old TTS caches: v1 poisoned 404s; v2 superseded by verified IndexedDB blobs (SW fetch carried the site Referer -> Google 404 -> size gate rejected every chunk, download counter stuck at 0)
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
  if (url.origin !== self.location.origin) return; // audio/video streams go direct
  // Fast start (2026-12-13): cache-first with NO background refresh.
  // The old handler re-downloaded and re-wrote the whole ~13MB shell
  // on every open, competing with startup. Shell files are immutable
  // per version: a new publish bumps CACHE above, the new worker
  // precaches fresh files (cache:'reload') and activate deletes the
  // old shell — so updates still arrive, just never mid-open.
  // PUBLISH RULE: every publish MUST bump CACHE or phones keep the
  // old shell. Downloaded lectures/surahs/story voice (IndexedDB +
  // their own caches) are never touched here.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached; // instant, online or offline
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        }
        return response;
      } catch (e) {
        if (request.mode === 'navigate') {
          const shell = await cache.match('index.html') || await cache.match('./');
          if (shell) return shell;
        }
        throw e;
      }
    })
  );
});
