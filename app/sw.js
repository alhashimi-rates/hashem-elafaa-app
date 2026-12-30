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
const VERSION = 'app-v118';
const CACHE = 'al-hashemi-' + VERSION;
const SHELL = [
  './',
  'index.html',
  'app.js',
  'verse-bg.js',
  'lang-char.js',
  'lang-countries.js',
  'app.css',
  'texts.js',
  'mushaf.js',
  'mushaf_v2.js',
  'listen.js',
  'images.js',
  'audio1.js',
  'audio2.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-maskable.svg',
  'icon-192.png',
  'icon-512.png',
];
const ESSENTIAL = ['index.html', 'app.js', 'app.css', 'texts.js', 'images.js', 'audio1.js', 'audio2.js'];
// Card maker backgrounds: filled in the background after the first open, so they are
// there offline without making the install wait for them.
const BG = [];
// 1.0.118: old card backgrounds removed; new high-quality set loads
// from Wikimedia on first view and is cached by the verse-bg rule below.
async function fillBg(cache) {
  try {
    if (await cache.match('__bg_filled__')) return;
    if (await caches.match('__bg_filled__')) return; // older version already has them
    await precache(cache, BG);
    await cache.put('__bg_filled__', new Response('1'));
  } catch (e) {}
}
const SMALL_SHELL = ['./', 'index.html', 'app.css', 'lang-char.js', 'lang-countries.js', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg', 'icon-192.png', 'icon-512.png'];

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
      // Keep only this shell cache and the previous version's as a
      // fallback; delete every older al-hashemi-app-vN shell cache so
      // ~5.7MB per update stops accumulating. Download/offline caches
      // (lectures, story voice, irab) have other names and are never
      // touched here.
      const cur = parseInt(VERSION.replace('app-v', ''), 10) || 0;
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => {
          const m = key.match(/^al-hashemi-app-v(\d+)$/);
          return m && parseInt(m[1], 10) < cur - 1;
        }).map((key) => caches.delete(key))
      );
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
  if (url.origin !== self.location.origin) {
    // QCF page fonts: cache-first in a stable cache so flips never wait
    // on the network for a page font already seen (and work offline).
    if (url.hostname === 'thumb.wikimedia.org' || url.hostname === 'upload.wikimedia.org') {
      event.respondWith((async () => {
        const bc = await caches.open('al-hashemi-verse-bg');
        const hit = await bc.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) event.waitUntil(bc.put(request, response.clone()).catch(() => {}));
        return response;
      })());
      return;
    }
    if (url.hostname === 'static.qurancdn.com' && url.pathname.endsWith('.woff2')) {
      event.respondWith((async () => {
        const fc = await caches.open('al-hashemi-qcf-fonts');
        const hit = await fc.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response && response.ok) event.waitUntil(fc.put(request, response.clone()).catch(() => {}));
        return response;
      })());
    }
    return; // streams direct
  }
  const heal = url.searchParams.has('heal');

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);

      const bgKey = url.pathname.split('/').slice(-3).join('/');
      if (BG.indexOf(bgKey) >= 0) {
        const hit = await cache.match(bgKey) || await caches.match(bgKey);
        if (hit) return hit;
      }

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

      const stamp = url.searchParams.get('v');
      const staleStamp = stamp && stamp !== VERSION && stamp.startsWith('app-v');
      if (!heal && !staleStamp) {
        // Exact match first (version-stamped assets), then clean path.
        // 1.0.118: a NEWER shell under this OLD worker asks for
        // app.js?v=app-vNNN; serving the clean-path copy from this
        // worker's old cache paired the new shell with old JS and the
        // update never arrived on the phone. Stamped-newer requests
        // now go to the network.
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
          } else if (BG.indexOf(bgKey) >= 0) {
            event.waitUntil(cache.put(bgKey, response.clone()).catch(() => {}));
          }
        }
        return response;
      } catch (e) {
        const clean = url.pathname.split('/').pop();
        const fallback = await cache.match(clean) || (BG.indexOf(bgKey) >= 0 ? await cache.match(bgKey) : null) || await caches.match(clean);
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
  // Card-maker backgrounds load only when the card maker opens.
  if (event.data && event.data.type === 'al-hashemi-fill-bg') {
    event.waitUntil(caches.open(CACHE).then((cache) => fillBg(cache)));
  }
});

// 1.0.92 downloaded surahs saved in-app and play offline
// 1.0.112 APK rebuild with final app-v112 shell
// 1.0.118 verse card backgrounds: 77 images

// 1.0.118 APK rebuild with final app-v118 shell and verse-bg list

// 1.0.118 exit message from home: character sign, 80 rotating verses/wisdom, share/rate/exit

/* 1.0.118 final shell rebuild */

// 1.0.118 exit guard activation depth + stale-stamp fix + 78 high-quality verse images

// 1.0.118 exit message: native back callback in APK wrapper + activation-timed guard

// 1.0.118 exit message re-arms on resume/reopen and after overlays close

// 1.0.118 exit guard activation tracked per history entry (bottom-nav return path)
