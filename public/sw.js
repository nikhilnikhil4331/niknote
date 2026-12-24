// ============================================================
// NikNote — Service Worker (Network-First App Assets)
// Bump CACHE_VERSION when cache contents or offline behavior changes.
// Never serves stale JS/CSS bundles on mobile browsers.
// ============================================================

const CACHE_VERSION = 'v9.0.0';
const SHELL_CACHE = `niknote-shell-${CACHE_VERSION}`;

const SHELL_URLS = [
  '/',
  '/manifest.json',
  '/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('niknote-shell-') && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || !url.protocol.startsWith('http')) return;
  if (url.pathname.startsWith('/api/') || url.hostname.includes('supabase.co')) return;
  if (url.hostname.includes('groq.com') || url.hostname.includes('googleapis.com') || url.hostname.includes('openai.com')) return;

  // Always network-first for HTML, JS, CSS so phones get every update immediately
  if (
    request.mode === 'navigate' ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.html')
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => {
          // Offline fallback for a code file must never be the app shell.
          //
          // This used to fall back to `caches.match('/')` for every request on
          // this branch — including .js chunks. A chunk that could not be
          // fetched came back as index.html, the browser tried to parse HTML as
          // JavaScript, and reported "Failed to fetch dynamically imported
          // module". That surfaced as the "App update ho raha hai…" screen, and
          // because the wrong bytes were also cached under the chunk's URL it
          // could survive a reload. A code request either gets its own cached
          // copy or a clean failure the page can recover from.
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') {
              return caches.match('/') || new Response('Offline', { status: 503 });
            }
            // 504 tells the import machinery the network failed, which is the
            // truth — unlike 200 with an HTML body, which is a lie it chokes on.
            return new Response('Offline', { status: 504, statusText: 'Gateway Timeout' });
          });
        })
    );
    return;
  }

  // Fonts/images: stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached || new Response('', { status: 503 }));
      return cached || networkFetch;
    })
  );
});
