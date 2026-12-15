// ꧁ الهاشمي ꧂ service worker — v3 (2026-12-13).
//
// What was wrong before (v2 and earlier): the page gave up after 12s (30s
// after a heal), wiped every al-hashemi-* cache and reloaded with ?heal=,
// which forced a full re-download of the ~13MB shell. On any phone whose
// connection needs more than 12s for 13MB that is an endless loop: splash →
// «جارٍ إصلاح التطبيق وتحديثه» → splash. The shell cache also served
// clean-path hits, so a fresh index.html could pair with a stale app.js.
//
// Rules now:
//  - Shell entries are cached under their EXACT request URL, including the
//    ?v= stamp. A new index.html (new stamp) can never pair with an old
//    app.js: it misses and fetches fresh. BUMP BOTH ?v= in index.html AND
//    VERSION here on every deploy.
//  - Navigation is cache-first (instant open, works offline) and revalidates
//    index.html in the background, so the next open picks up a new version.
//  - Media (img/, aud/) lives in its own cache that is never deleted by a
//    version change, is served cache-first with Range support so downloaded
//    audio seeks and plays with the network off.
//  - Nothing here touches IndexedDB. Downloaded lectures and «استمع للقصة»
//    audio live in the app's own stores and are never affected.
const VERSION = 'v8';
const SHELL_CACHE = 'al-hashemi-shell-' + VERSION;
const MEDIA_CACHE = 'al-hashemi-media-v1'; // survives version bumps on purpose
const SHELL = [
  'index.html',
  'app.css',
  'texts.js',
  'images.js',
  'audio1.js',
  'audio2.js',
  'app.js',
  'swipe.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-maskable.svg',
];
const CRITICAL = ['index.html', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg'];
const MEDIA_EXT = /\.(mp3|m4a|ogg|wav|jpg|jpeg|png|webp|gif|svg|woff2?)$/i;
// Everything below is relative to wherever this worker is mounted, so the
// same file works at /app/ or at a site root.
const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Only the tiny critical set blocks install; the ~13MB shell is cached
      // as the page loads it (and topped up by the 'fill' message below), so
      // a slow connection can never leave the worker half-installed.
      await Promise.all(
        CRITICAL.map(async (path) => {
          try {
            const res = await fetch(path, { cache: 'reload' });
            if (res && res.ok && res.status === 200) await cache.put(path, res);
          } catch (e) {}
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const oldShells = keys.filter(
        (key) => key.indexOf('al-hashemi-shell-') === 0 && key !== SHELL_CACHE
      );
      // A version bump must not cost the user another 13MB download: carry
      // the already-downloaded shell files into the new cache. index.html is
      // deliberately not carried over, so the new version's page is the one
      // that gets served.
      if (oldShells.length) {
        try {
          const dst = await caches.open(SHELL_CACHE);
          for (const name of oldShells) {
            const src = await caches.open(name);
            for (const request of await src.keys()) {
              if (/\/index\.html$|\/$/.test(request.url)) continue;
              if (await dst.match(request)) continue;
              const res = await src.match(request);
              if (res) await dst.put(request, res);
            }
          }
        } catch (e) {}
      }
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.indexOf('al-hashemi-') === 0 &&
              key !== SHELL_CACHE &&
              key !== MEDIA_CACHE
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

async function cacheShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    // Never store a partial or an error page as the app.
    if (res && res.ok && res.status === 200) {
      cache.put(request, res.clone()).catch(() => {});
    }
    return res;
  } catch (e) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw e;
  }
}

function revalidateIndex() {
  return fetch('index.html', { cache: 'no-cache' })
    .then(async (res) => {
      if (!res || !res.ok || res.status !== 200) return;
      const cache = await caches.open(SHELL_CACHE);
      await cache.put('index.html', res.clone());
    })
    .catch(() => {});
}

async function handleNavigation(event) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match('index.html');
  event.waitUntil(revalidateIndex());
  if (cached) return cached;
  try {
    const res = await fetch(event.request, { cache: 'no-cache' });
    if (res && res.ok) cache.put('index.html', res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const any = await caches.match('index.html');
    if (any) return any;
    throw e;
  }
}

function rangeFromCache(request, response) {
  const range = request.headers.get('range');
  if (!range || response.status !== 200) return response;
  return response.arrayBuffer().then((buf) => {
    const size = buf.byteLength;
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
    if (!isFinite(start) || start < 0) start = 0;
    if (!isFinite(end) || end >= size) end = size - 1;
    if (start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': 'bytes */' + size },
      });
    }
    const slice = buf.slice(start, end + 1);
    return new Response(slice, {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': String(slice.byteLength),
        'Accept-Ranges': 'bytes',
      },
    });
  });
}

async function handleMedia(event) {
  const request = event.request;
  const cache = await caches.open(MEDIA_CACHE);
  const key = request.url.split('#')[0];
  const hit = await cache.match(key);
  if (hit) return rangeFromCache(request, hit);
  try {
    // Fetch the whole file (no Range) so a partial is never cached, then
    // answer the range the player actually asked for.
    const res = await fetch(key, { credentials: 'same-origin' });
    if (res && res.ok && res.status === 200) {
      cache.put(key, res.clone()).catch(() => {});
    }
    return rangeFromCache(request, res);
  } catch (e) {
    const any = await cache.match(key);
    if (any) return rangeFromCache(request, any);
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return; // streams, TTS, archive.org: direct
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }
  const name = url.pathname.split('/').pop() || 'index.html';
  if (SHELL.indexOf(name) >= 0) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const hit = await cache.match(request);
        if (hit) return hit;
        return cacheShell(request);
      })()
    );
    return;
  }
  const rel = url.pathname.slice(SCOPE_PATH.length);
  if (MEDIA_EXT.test(name) || rel.indexOf('img/') === 0 || rel.indexOf('aud/') === 0) {
    event.respondWith(handleMedia(event));
    return;
  }
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});

/* After the app mounts, the page asks for a fill, passing the exact URLs it
   loaded (including the ?v= stamp), so the worker stores them under the same
   keys the page will ask for next time. That is what makes the second open
   instant and the app fully usable with no network, even if this visit ends
   early. */
async function fill(urls) {
  const cache = await caches.open(SHELL_CACHE);
  const list = ['index.html', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg']
    .concat(Array.isArray(urls) ? urls : []);
  for (const path of list) {
    const key = new URL(path, self.registration.scope).href;
    if (await cache.match(key)) continue;
    try {
      const res = await fetch(key, { cache: 'force-cache' });
      if (res && res.ok && res.status === 200) await cache.put(key, res);
    } catch (e) {}
  }
  const media = await caches.open(MEDIA_CACHE);
  for (const dir of ['img/', 'aud/']) {
    try {
      const index = await fetch(dir + 'index.json', { cache: 'force-cache' });
      if (!index || !index.ok) continue;
      const names = await index.json();
      for (const name of names) {
        const key = new URL(dir + name, self.registration.scope).href;
        if (await media.match(key)) continue;
        const res = await fetch(key, { cache: 'force-cache' });
        if (res && res.ok && res.status === 200) await media.put(key, res);
      }
    } catch (e) {}
  }
}

/* Last resort, asked for by the page only when a shell file would not load
   even after retries: drop every older al-hashemi cache (never the media one)
   and re-fetch the shell. Bounded: the page only asks once per session. */
async function hardReset() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.indexOf('al-hashemi-') === 0 && key !== SHELL_CACHE && key !== MEDIA_CACHE)
      .map((key) => caches.delete(key))
  );
  await caches.delete(SHELL_CACHE);
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'al-hashemi-fill') {
    event.waitUntil(fill(data.urls));
  } else if (data.type === 'al-hashemi-hard-reset') {
    event.waitUntil(hardReset());
  }
});
