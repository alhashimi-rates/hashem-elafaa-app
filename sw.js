// ꧁ الهاشمي ꧂ service worker: serve cache instantly, update in background
// (stale-while-revalidate) so the app opens fast even on slow data.
// Downloaded surahs live in their own cache and are never touched here.
// Story voice (استمع للقصة): Google TTS chunks are cached cache-first in
// 'mktbty-tts-v1' (opaque responses; the endpoint sends no CORS header),
// so a listened/downloaded story replays fully offline. This cache is
// never deleted on activate. Every TTS request MUST go out with
// referrerPolicy 'no-referrer': Google answers 404 when the Referer is
// the github.io site (verified 2026-12-13), 200 MP3 with no Referer.
const CACHE = 'al-hashemi-v9';
const TTS_CACHE = 'mktbty-tts-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('al-hashemi-') && key !== CACHE)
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
          try { await cache.put(request.url, response.clone()); } catch (e) { /* quota: play anyway */ }
        }
        return response;
      })
    );
    return;
  }
  if (url.origin !== self.location.origin) return; // audio/video streams go direct
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached);
      // Instant from cache when we have it; fresh copy lands for next open.
      return cached || network;
    })
  );
});
