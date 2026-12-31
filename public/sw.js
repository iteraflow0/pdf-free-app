const CACHE_NAME = 'pdf-free-v10';
const SHARED_CACHE = 'pdf-free-shared-v1';

const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css?v=15',
  '/styles.css',
  '/app.js?v=15',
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

const PDFJS_EXTRA = [
  '/vendor/pdfjs/standard_fonts/FoxitDingbats.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitFixed.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitFixedBold.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitFixedItalic.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitSerif.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitSerifBold.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitSerifItalic.pfb',
  '/vendor/pdfjs/standard_fonts/FoxitSymbol.pfb',
  '/vendor/pdfjs/standard_fonts/LiberationSans-Bold.ttf',
  '/vendor/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf',
  '/vendor/pdfjs/standard_fonts/LiberationSans-Italic.ttf',
  '/vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf',
  '/vendor/pdfjs/standard_fonts/LICENSE_FOXIT',
  '/vendor/pdfjs/standard_fonts/LICENSE_LIBERATION',
  '/vendor/pdfjs/wasm/jbig2.wasm',
  '/vendor/pdfjs/wasm/jbig2_nowasm_fallback.js',
  '/vendor/pdfjs/wasm/LICENSE_JBIG2',
  '/vendor/pdfjs/wasm/LICENSE_OPENJPEG',
  '/vendor/pdfjs/wasm/LICENSE_PDFJS_JBIG2',
  '/vendor/pdfjs/wasm/LICENSE_PDFJS_OPENJPEG',
  '/vendor/pdfjs/wasm/LICENSE_PDFJS_QCMS',
  '/vendor/pdfjs/wasm/LICENSE_PDFJS_QUICKJS',
  '/vendor/pdfjs/wasm/LICENSE_QCMS',
  '/vendor/pdfjs/wasm/LICENSE_QUICKJS',
  '/vendor/pdfjs/wasm/openjpeg.wasm',
  '/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js',
  '/vendor/pdfjs/wasm/qcms_bg.wasm',
  '/vendor/pdfjs/wasm/quickjs-eval.js',
  '/vendor/pdfjs/wasm/quickjs-eval.wasm',
  '/vendor/pdfjs/cmaps/78-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/78-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/78-H.bcmap',
  '/vendor/pdfjs/cmaps/78ms-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/78ms-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/78-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/78-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/78-V.bcmap',
  '/vendor/pdfjs/cmaps/83pv-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/90msp-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/90msp-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/90ms-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/90ms-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/90pv-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/90pv-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/Add-H.bcmap',
  '/vendor/pdfjs/cmaps/Add-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/Add-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/Add-V.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-0.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-1.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-3.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-4.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-5.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-6.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-CNS1-UCS2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-0.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-1.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-3.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-4.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-5.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-GB1-UCS2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-0.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-1.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-3.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-4.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-5.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-6.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Japan1-UCS2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Korea1-0.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Korea1-1.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Korea1-2.bcmap',
  '/vendor/pdfjs/cmaps/Adobe-Korea1-UCS2.bcmap',
  '/vendor/pdfjs/cmaps/B5-H.bcmap',
  '/vendor/pdfjs/cmaps/B5pc-H.bcmap',
  '/vendor/pdfjs/cmaps/B5pc-V.bcmap',
  '/vendor/pdfjs/cmaps/B5-V.bcmap',
  '/vendor/pdfjs/cmaps/CNS1-H.bcmap',
  '/vendor/pdfjs/cmaps/CNS1-V.bcmap',
  '/vendor/pdfjs/cmaps/CNS2-H.bcmap',
  '/vendor/pdfjs/cmaps/CNS2-V.bcmap',
  '/vendor/pdfjs/cmaps/CNS-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/CNS-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/ETen-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/ETen-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/ETenms-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/ETenms-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/ETHK-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/ETHK-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/Ext-H.bcmap',
  '/vendor/pdfjs/cmaps/Ext-RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/Ext-RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/Ext-V.bcmap',
  '/vendor/pdfjs/cmaps/GB-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GB-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GB-H.bcmap',
  '/vendor/pdfjs/cmaps/GBK2K-H.bcmap',
  '/vendor/pdfjs/cmaps/GBK2K-V.bcmap',
  '/vendor/pdfjs/cmaps/GBK-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GBK-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GBKp-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GBKp-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GBpc-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GBpc-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GBT-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GBT-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GBT-H.bcmap',
  '/vendor/pdfjs/cmaps/GBTpc-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/GBTpc-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/GBT-V.bcmap',
  '/vendor/pdfjs/cmaps/GB-V.bcmap',
  '/vendor/pdfjs/cmaps/H.bcmap',
  '/vendor/pdfjs/cmaps/Hankaku.bcmap',
  '/vendor/pdfjs/cmaps/Hiragana.bcmap',
  '/vendor/pdfjs/cmaps/HKdla-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKdla-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/HKdlb-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKdlb-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/HKgccs-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKgccs-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/HKm314-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKm314-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/HKm471-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKm471-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/HKscs-B5-H.bcmap',
  '/vendor/pdfjs/cmaps/HKscs-B5-V.bcmap',
  '/vendor/pdfjs/cmaps/Katakana.bcmap',
  '/vendor/pdfjs/cmaps/KSC-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/KSC-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/KSC-H.bcmap',
  '/vendor/pdfjs/cmaps/KSC-Johab-H.bcmap',
  '/vendor/pdfjs/cmaps/KSC-Johab-V.bcmap',
  '/vendor/pdfjs/cmaps/KSCms-UHC-H.bcmap',
  '/vendor/pdfjs/cmaps/KSCms-UHC-HW-H.bcmap',
  '/vendor/pdfjs/cmaps/KSCms-UHC-HW-V.bcmap',
  '/vendor/pdfjs/cmaps/KSCms-UHC-V.bcmap',
  '/vendor/pdfjs/cmaps/KSCpc-EUC-H.bcmap',
  '/vendor/pdfjs/cmaps/KSCpc-EUC-V.bcmap',
  '/vendor/pdfjs/cmaps/KSC-V.bcmap',
  '/vendor/pdfjs/cmaps/LICENSE',
  '/vendor/pdfjs/cmaps/NWP-H.bcmap',
  '/vendor/pdfjs/cmaps/NWP-V.bcmap',
  '/vendor/pdfjs/cmaps/RKSJ-H.bcmap',
  '/vendor/pdfjs/cmaps/RKSJ-V.bcmap',
  '/vendor/pdfjs/cmaps/Roman.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UCS2-H.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UCS2-V.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF16-H.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF16-V.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF8-H.bcmap',
  '/vendor/pdfjs/cmaps/UniCNS-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UCS2-H.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UCS2-V.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF16-H.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF16-V.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF8-H.bcmap',
  '/vendor/pdfjs/cmaps/UniGB-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF16-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF16-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF8-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS2004-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJISPro-UCS2-HW-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJISPro-UCS2-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJISPro-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UCS2-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UCS2-HW-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UCS2-HW-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UCS2-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF16-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF16-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF8-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJIS-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJISX02132004-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJISX02132004-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniJISX0213-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniJISX0213-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UCS2-H.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UCS2-V.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF16-H.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF16-V.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF32-H.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF32-V.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF8-H.bcmap',
  '/vendor/pdfjs/cmaps/UniKS-UTF8-V.bcmap',
  '/vendor/pdfjs/cmaps/V.bcmap',
  '/vendor/pdfjs/cmaps/WP-Symbol.bcmap',
];

async function cacheWithoutRedirect(cache, url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('Falha ao cachear ' + url);
  const body = await res.blob();
  const clean = new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
  await cache.put(url, clean);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(APP_SHELL.map((u) => cacheWithoutRedirect(cache, u)));
      // Pré-cache dos auxiliares do PDF.js (fontes, wasm, cmaps) em lotes para 100% offline
      const batchSize = 12;
      for (let i = 0; i < PDFJS_EXTRA.length; i += batchSize) {
        const batch = PDFJS_EXTRA.slice(i, i + batchSize);
        await Promise.allSettled(batch.map((u) => cacheWithoutRedirect(cache, u)));
      }
      await self.skipWaiting();
    })()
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

  // Navegação: nunca guarda resposta redirecionada e nunca sobrescreve /index.html com outra rota
  if (request.mode === 'navigate') {
    const isRoot = url.pathname === '/' || url.pathname === '/index.html';
    const cacheKey = isRoot ? '/index.html' : url.pathname;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected) {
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
        if (response.ok && !response.redirected && response.type === 'basic') {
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
      const key = '/__shared__/' + Date.now() + '.pdf';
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
      return Response.redirect('/?shared=' + encodeURIComponent(key), 303);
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
  clean = clean.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  if (!clean) clean = 'documento.pdf';
  if (clean.toLowerCase().endsWith('.pdf')) clean = clean.slice(0, -4);
  if (clean.length > 96) clean = clean.slice(0, 96).trim();
  return (clean || 'documento') + '.pdf';
}