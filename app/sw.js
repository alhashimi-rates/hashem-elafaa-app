// ꧁ الهاشمي ꧂ service worker v26: self-healing boot.
// Rapid publishes + CDN lag left phones with mixed-version shell files
// (new index + old/missing app.js) and the pink boot-error page while
// ONLINE. Rules now:
//  - Install precaches sequentially with cache-bust + retries and
//    records completeness; activate deletes old shell caches ONLY if
//    the new precache is complete (otherwise old cache stays as a
//    fallback source, never deleted under a broken new shell).
//  - Navigation is network-first (short timeout) with cache fallback
//    only when the network fails/times out (truly offline).
//  - Shell assets are version-stamped (?v=26 in index.html): a mixed
//    cache simply misses and fetches fresh from network.
//  - ?heal= requests bypass cache entirely (boot self-heal reload).
// Downloaded surahs/lectures/story voice live in their own caches and
// IndexedDB and are NEVER deleted here.
const VERSION = 'app-v10';
const CACHE = 'al-hashemi-' + VERSION;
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
const ESSENTIAL = ['index.html', 'app.js', 'app.css', 'texts.js', 'images.js', 'audio1.js', 'audio2.js'];
const SMALL_SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg'];

async function precache(cache, list) {
  let complete = true;
  for (const path of (list || SHELL)) {
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const bust = path + (path.includes('?') ? '&' : '?') + 'v=' + VERSION + '&r=' + attempt;
        const response = await fetch(bust, { cache: 'reload' });
        if (response && response.ok) {
          await cache.put(path, response);
          ok = true;
        }
      } catch (e) { /* retry */ }
    }
    if (!ok && ESSENTIAL.includes(path)) complete = false;
  }
  try {
    await cache.put('__shell_version__', new Response(
      JSON.stringify({ version: VERSION, complete }),
      { headers: { 'Content-Type': 'application/json' } }
    ));
  } catch (e) {}
  return complete;
}

async function shellComplete(cache) {
  try {
    const meta = await cache.match('__shell_version__');
    if (meta) {
      const data = await meta.clone().json();
      if (data && data.complete) return true;
    }
  } catch (e) {}
  for (const path of ESSENTIAL) {
    if (!(await cache.match(path))) return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => precache(cache, SMALL_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const complete = await shellComplete(cache);
      if (complete) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) =>
              (key.startsWith('al-hashemi-') && key !== CACHE) ||
              key === 'mktbty-tts-v1' || key === 'mktbty-tts-v2'
            )
            .map((key) => caches.delete(key))
        );
      }
      // Incomplete new shell: keep old caches as fallback; the fetch
      // handler searches them and the page self-heals online.
      await self.clients.claim();
    })()
  );
});

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // streams direct
  const heal = url.searchParams.has('heal');

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);

      if (request.mode === 'navigate') {
        // Network-first: a fresh index can never pair with a stale
        // shell unnoticed; cache only when network truly fails.
        try {
          const response = await withTimeout(
            fetch(request, { cache: heal ? 'reload' : 'no-cache' }), 3500);
          if (response && response.ok) {
            event.waitUntil(cache.put('index.html', response.clone()).catch(() => {}));
          }
          return response;
        } catch (e) {
          const shell = await cache.match('index.html') || await cache.match('./') ||
            await caches.match('index.html');
          if (shell) return shell;
          throw e;
        }
      }

      if (!heal) {
        // Exact match first (version-stamped assets), then clean path
        // in this cache, then any older shell cache (mixed-version
        // fallback instead of a boot failure).
        const exact = await cache.match(request);
        if (exact) return exact;
        const clean = url.pathname.split('/').pop() || 'index.html';
        if (SHELL.includes(clean)) {
          // Current cache is per-version, so a clean-path hit is this
          // version's file even when the request is version-stamped.
          // (Before: stamped requests always missed -> 13MB re-download
          // on every open, deadly on slow connections.)
          const byPath = await cache.match(clean);
          if (byPath) return byPath;
          if (!url.searchParams.has('v')) {
            const anyCache = await caches.match(clean);
            if (anyCache) return anyCache;
          }
        }
      }

      try {
        const response = await fetch(request, heal ? { cache: 'reload' } : undefined);
        if (response && response.ok) {
          const clean = url.pathname.split('/').pop();
          if (SHELL.includes(clean)) {
            event.waitUntil(cache.put(clean, response.clone()).catch(() => {}));
          }
        }
        return response;
      } catch (e) {
        const clean = url.pathname.split('/').pop();
        const fallback = await cache.match(clean) || await caches.match(clean);
        if (fallback) return fallback;
        throw e;
      }
    })()
  );
});

// Page asks us to rebuild the shell cache from network (self-heal).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'al-hashemi-rebuild-shell') {
    event.waitUntil(caches.open(CACHE).then((cache) => precache(cache)));
  }
});
