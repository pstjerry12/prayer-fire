// Service worker for Prayer Fire.
//
// Does three jobs:
//   1. Offline support — caches the app shell + static files (JS, CSS, fonts,
//      images) so the app opens without internet, and keeps the offline Bible.
//   2. Notifications — lets the browser show prayer-time alarms (and the
//      notification-click handler below focuses the app).
//   3. Installability (PWA) — via the manifest.
//
// What it must NEVER keep (version 3 fixes these; each one made the app misbehave):
//   - /api/... answers (sign-in state, plans, alerts, groups...). Serving a saved copy first meant the app was
//     always one step behind: signed out after signing in, "Free" after subscribing, old counts.
//   - Next.js page data (requests with the RSC header or ?_rsc=). After every website update a saved copy
//     belongs to the OLD version, which makes Next.js throw the page away and reload it: the screen "blinks".
//   - Anything from other websites (Google, YouTube, Supabase...). Those copies were never refreshed and
//     filled the phone's storage.
//   - Audio and video (range requests), which break when answered from a saved copy.

const CACHE_NAME = 'pfm-cache-v6'; // v6: navy-and-gold logo, drawn bigger (drops older logo copies from saved files)

// The offline Bible: one file per book and translation, saved in its own box that is never emptied or trimmed (the
// app fills it in the background, see src/lib/bible/offline.ts, which uses the same name). Keep the two in step.
const BIBLE_CACHE = 'pfm-bible-v1';

// The app's main screens, one complete set per website version, saved by src/lib/offlinePages.ts (same names there). A
// box without the "complete" mark was cut short and is not used.
const PAGES_CACHE_PREFIX = 'pfm-pages-';
const PAGES_DONE_URL = '/__pfm-pages-complete';

const PRECACHE_URLS = ['/logo-sm.png', '/manifest.webmanifest'];

// When the network is this slow to answer a page, show the saved copy instead of a frozen screen.
const NAVIGATION_TIMEOUT_MS = 7000;

// Saved copies kept in total, oldest removed first, so the cache cannot grow without end.
const MAX_ENTRIES = 400;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== BIBLE_CACHE && !k.startsWith(PAGES_CACHE_PREFIX))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  if (url.pathname.startsWith('/_next/static/')) return true;
  return /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|gif|webp|avif|svg|ico|json|webmanifest)$/i.test(url.pathname);
}

async function trimCache(cache) {
  try {
    const keys = await cache.keys();
    const extra = keys.length - MAX_ENTRIES;
    for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  } catch {
    // ignore
  }
}

function save(req, res) {
  if (!res || res.status !== 200 || res.type !== 'basic') return;
  const copy = res.clone();
  caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(req, copy).then(() => trimCache(cache)))
    .catch(() => {});
}

// The saved copy of exactly this screen, or undefined. Never another screen's page: Home's page shown at another
// address made the app reload without end when there was no internet.
async function savedPage(req) {
  const path = new URL(req.url).pathname;
  for (const name of await caches.keys()) {
    if (!name.startsWith(PAGES_CACHE_PREFIX)) continue;
    const box = await caches.open(name);
    if (!(await box.match(PAGES_DONE_URL))) continue;
    const page = await box.match(path, { ignoreVary: true });
    if (page) return page;
  }
  return caches.match(req, { ignoreVary: true, ignoreSearch: true });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Other websites: let the browser handle them normally (never saved here).
  if (url.origin !== self.location.origin) return;

  // Live data and Next.js page data: always straight from the network.
  if (url.pathname.startsWith('/api/')) return;
  if (url.searchParams.has('_rsc') || req.headers.get('RSC') || req.headers.get('Next-Router-Prefetch')) return;

  // Audio / video and partial downloads.
  if (req.headers.has('range') || req.destination === 'audio' || req.destination === 'video') return;

  // ── Navigation (HTML pages) ──────────────────────────────────────
  // Network first (always the newest version when online). If the network fails, or is so slow that the
  // screen would sit frozen, the saved copy is shown instead.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const network = fetch(req).then((res) => {
          save(req, res);
          return res;
        });
        network.catch(() => {}); // a late failure after the saved copy was shown is not an error
        const cached = await savedPage(req).catch(() => undefined);
        if (!cached) {
          try {
            return await network;
          } catch {
            // No internet and this screen was never saved: go to Home (properly, by its own address).
            return url.pathname === '/' ? Response.error() : Response.redirect('/', 302);
          }
        }
        const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NAVIGATION_TIMEOUT_MS));
        try {
          return await Promise.race([network, timeout]);
        } catch {
          return cached;
        }
      })()
    );
    return;
  }

  // ── Bible books: the saved copy first (works offline), else the internet, keeping a copy ──
  if (url.pathname.startsWith('/bible-data/')) {
    event.respondWith(
      caches.open(BIBLE_CACHE).then(async (cache) => {
        const saved = await cache.match(req);
        if (saved) return saved;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => fetch(req))
    );
    return;
  }

  // ── Static files (JS/CSS/fonts/images) ───────────────────────────
  // Saved copy first (instant and offline-safe), refreshed in the background.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            save(req, res);
            return res;
          })
          .catch(() => cached || Response.error());
        return cached || network;
      })
    );
  }
  // Anything else: the browser handles it normally.
});

// When the user taps a prayer-time notification, focus the app.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});
