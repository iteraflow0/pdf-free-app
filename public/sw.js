const CACHE_NAME = 'pdf-free-v3';
const SHARED_CACHE = 'pdf-free-shared-v1';

const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/privacidade.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/vendor/pdfjs/pdf.min.mjs',
  '/vendor/pdfjs/pdf.worker.min.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== SHARED_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Android Chrome Web Share Target (POST multipart/form-data)
  if (request.method === 'POST' && url.pathname === '/share-handler') {
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Serve temporary shared PDF blobs stored by share_target
  if (url.pathname.startsWith('/__shared__/')) {
    event.respondWith(
      caches.open(SHARED_CACHE).then((cache) => cache.match(request)).then((res) => res || new Response('Not found', { status: 404 }))
    );
    return;
  }

  // Navigation requests: network first with offline cache fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Static assets, PDF.js worker, cmaps, standard_fonts, wasm: cache-first + runtime populate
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
  } catch (err) {
    // Fallback to home with error flag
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
