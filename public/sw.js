const CACHE_NAME = 'pdf-free-v7';
const SHARED_CACHE = 'pdf-free-shared-v1';

const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css?v=13',
  '/styles.css',
  '/app.js?v=13',
  '/app.js',
  '/pdf-tools.js',
  '/theme-init.js',
  '/privacidade.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/vendor/pdfjs/pdf.min.mjs',
  '/vendor/pdfjs/pdf.worker.min.mjs',
  '/vendor/pdf-lib/pdf-lib.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SHARED_CACHE)
          .map((k) => caches.delete(k))
      );
      // Limpa entradas orfas do SHARED_CACHE
      if (keys.includes(SHARED_CACHE)) {
        const sc = await caches.open(SHARED_CACHE);
        const reqs = await sc.keys();
        await Promise.all(reqs.map((r) => sc.delete(r)));
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.pathname === '/share-handler') {
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith('/__shared__/')) {
    event.respondWith(
      caches.open(SHARED_CACHE).then((cache) => cache.match(request)).then((res) => res || new Response('Not found', { status: 404 }))
    );
    return;
  }

  // Navegacao: cada rota atualiza APENAS sua propria chave de cache (nunca sobrescreve /index.html com /privacidade.html)
  if (request.mode === 'navigate') {
    const isRoot = url.pathname === '/' || url.pathname === '/index.html';
    const cacheKey = isRoot ? '/index.html' : url.pathname;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(cacheKey)
            .then((cached) => cached || caches.match(request))
            .then((cached) => cached || caches.match('/index.html'))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

async function handleShareTarget(request) {
  try {
    const formData = await request.formData();
    const file = formData.get('pdf');
    if (file && typeof file !== 'string' && file.size > 0) {
      const name = sanitizeName(file.name || 'compartilhado.pdf');
      const key = `/__shared__/${Date.now()}.pdf`;
      const cache = await caches.open(SHARED_CACHE);
      await cache.put(
        key,
        new Response(file, {
          headers: {
            'Content-Type': 'application/pdf',
            'X-File-Name': encodeURIComponent(name),
          },
        })
      );
      return Response.redirect(`/?shared=${encodeURIComponent(key)}`, 303);
    }
  } catch (_) {
    return Response.redirect('/?shareError=1', 303);
  }
  return Response.redirect('/?shareError=1', 303);
}

function sanitizeName(raw) {
  let clean = String(raw || 'documento.pdf');
  try {
    clean = decodeURIComponent(clean);
  } catch (_) {}
  clean = clean.replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!clean) clean = 'documento.pdf';
  if (!clean.toLowerCase().endsWith('.pdf')) clean += '.pdf';
  return clean;
}
