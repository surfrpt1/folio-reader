const CACHE_NAME = 'folio-reader-v3.5';
const CORE_ASSETS = [
  './',
  './index.html',
  './folio-v2-ui.js',
  './folio-vault.js',
  './folio-formats.js',
  './folio-pdf-tools.js',
  './folio-v3-ui.js',
  './folio-v3-tts.js',
  './folio-v3-study.js',
  './manifest.json',
  './apple-touch-icon.png'
];
const CDN_ASSETS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    await Promise.allSettled(CDN_ASSETS.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE_NAME);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (e) {
        const cached = await caches.match('./index.html') || await caches.match('./');
        return cached || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }
  const url = new URL(req.url);
  if (url.origin === self.location.origin && (url.pathname.endsWith('.html') || url.pathname.endsWith('.js'))) { event.respondWith((async () => { try { const fresh = await fetch(req); if (fresh && fresh.ok) { const cache = await caches.open(CACHE_NAME); await cache.put(req, fresh.clone()); } return fresh; } catch (e) { return (await caches.match(req)) || new Response('', { status: 503 }); } })()); return; }
  
  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) {
      event.waitUntil((async () => {
        try {
          const updated = await fetch(req);
          if (updated && (updated.ok || updated.type === 'opaque')) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(req, updated.clone());
          }
        } catch (e) {}
      })());
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(req, res.clone());
      }
      return res;
    } catch (e) {
      return new Response('', { status: 503 });
    }
  })());
});
