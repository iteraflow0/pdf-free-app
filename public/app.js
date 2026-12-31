import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';

// ---------- Constants ----------
const DB_NAME = 'pdf-free-db';
const DB_VERSION = 1;
const STORE_RECENTS = 'recents';
const MAX_RECENTS = 20;
const SHARED_CACHE = 'pdf-free-shared-v1';
const THEME_KEY = 'pdffree-theme';
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3.0;
const ZOOM_STEP = 0.25;

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const els = {
  metaThemeColor: $('metaThemeColor'),
  fileInput: $('fileInput'),
  homeView: $('homeView'),
  readerView: $('readerView'),
  dropZone: $('dropZone'),
  pickBtn: $('pickBtn'),
  homeThemeBtn: $('homeThemeBtn'),
  aboutBtn: $('aboutBtn'),
  installBanner: $('installBanner'),
  installTitle: $('installTitle'),
  installDesc: $('installDesc'),
  installBtn: $('installBtn'),
  recentsList: $('recentsList'),
  recentsEmpty: $('recentsEmpty'),
  clearRecentsBtn: $('clearRecentsBtn'),
  offlineStatus: $('offlineStatus'),
  // reader
  backBtn: $('backBtn'),
  readerTitle: $('readerTitle'),
  readerSub: $('readerSub'),
  readerThemeBtn: $('readerThemeBtn'),
  shareBtn: $('shareBtn'),
  readerScroll: $('readerScroll'),
  readerLoader: $('readerLoader'),
  loaderText: $('loaderText'),
  pagesContainer: $('pagesContainer'),
  pageJumpBtn: $('pageJumpBtn'),
  pageIndicator: $('pageIndicator'),
  zoomOutBtn: $('zoomOutBtn'),
  zoomResetBtn: $('zoomResetBtn'),
  zoomInBtn: $('zoomInBtn'),
  // modals
  jumpModal: $('jumpModal'),
  jumpForm: $('jumpForm'),
  jumpRange: $('jumpRange'),
  jumpInput: $('jumpInput'),
  jumpCancelBtn: $('jumpCancelBtn'),
  passwordModal: $('passwordModal'),
  passwordForm: $('passwordForm'),
  pwMessage: $('pwMessage'),
  pwInput: $('pwInput'),
  pwCancelBtn: $('pwCancelBtn'),
  iosModal: $('iosModal'),
  iosCloseBtn: $('iosCloseBtn'),
  aboutModal: $('aboutModal'),
  aboutCloseBtn: $('aboutCloseBtn'),
  toast: $('toast'),
};

// ---------- App State ----------
const state = {
  db: null,
  currentDoc: null, // { id, name, size, totalPages, lastPage, blob }
  pdfDoc: null,
  zoom: 1,
  baseWidth: 0,
  pageSlots: [], // { pageNum, el, canvas, rendered, renderTask, baseW, baseH }
  pageObserver: null,
  activePageObserver: null,
  currentPage: 1,
  renderEpoch: 0,
  deferredInstallPrompt: null,
  toastTimer: null,
  passwordResolver: null,
  pageSaveTimer: null,
};

// ---------- Theme ----------
function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  els.metaThemeColor.content = dark ? '#1A1A1E' : '#B93224';
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  } catch (_) {}
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch (_) {}
  const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(dark);
}

function toggleTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  applyTheme(!isDark);
}

// ---------- Toast ----------
function showToast(message, duration = 3200) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, duration);
}

// ---------- IndexedDB (Local Recents) ----------
function openDb() {
  if (state.db) return Promise.resolve(state.db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECENTS)) {
        db.createObjectStore(STORE_RECENTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      state.db = req.result;
      resolve(state.db);
    };
    req.onerror = () => reject(req.error);
  });
}

async function listRecents() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readonly');
    const req = tx.objectStore(STORE_RECENTS).getAll();
    req.onsuccess = () => {
      const items = (req.result || []).sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function getRecent(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readonly');
    const req = tx.objectStore(STORE_RECENTS).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function saveRecent(record) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readwrite');
    tx.objectStore(STORE_RECENTS).put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await pruneRecents();
}

async function pruneRecents() {
  const items = await listRecents();
  if (items.length <= MAX_RECENTS) return;
  const db = await openDb();
  const toDelete = items.slice(MAX_RECENTS);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readwrite');
    const store = tx.objectStore(STORE_RECENTS);
    for (const item of toDelete) store.delete(item.id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function removeRecent(id) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readwrite');
    tx.objectStore(STORE_RECENTS).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function clearAllRecents() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECENTS, 'readwrite');
    tx.objectStore(STORE_RECENTS).clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function makeDocId(name, size) {
  return `${sanitizeFileName(name)}__${size}`;
}

function sanitizeFileName(raw) {
  let clean = String(raw || 'documento.pdf');
  try {
    clean = decodeURIComponent(clean);
  } catch (_) {}
  clean = clean.replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!clean) clean = 'documento.pdf';
  if (!clean.toLowerCase().endsWith('.pdf')) clean += '.pdf';
  return clean;
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

// ---------- Render Recents List ----------
async function renderRecents() {
  let items = [];
  try {
    items = await listRecents();
  } catch (_) {
    items = [];
  }

  els.recentsList.replaceChildren();
  if (items.length === 0) {
    els.recentsEmpty.hidden = false;
    els.recentsList.hidden = true;
    els.clearRecentsBtn.hidden = true;
    return;
  }

  els.recentsEmpty.hidden = true;
  els.recentsList.hidden = false;
  els.clearRecentsBtn.hidden = false;

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'recent-item';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'recent-open';

    const badge = document.createElement('span');
    badge.className = 'pdf-badge';
    badge.textContent = 'PDF';

    const meta = document.createElement('span');
    meta.className = 'recent-meta';

    const nameEl = document.createElement('span');
    nameEl.className = 'recent-name';
    nameEl.textContent = item.name;

    const subEl = document.createElement('span');
    subEl.className = 'recent-sub';
    const pageTxt = item.totalPages ? `Pág. ${item.lastPage || 1} de ${item.totalPages}` : 'PDF';
    subEl.textContent = `${pageTxt} · ${formatBytes(item.size)}`;

    meta.append(nameEl, subEl);
    openBtn.append(badge, meta);
    openBtn.addEventListener('click', () => {
      if (!item.blob) {
        showToast('Arquivo não encontrado no aparelho.');
        removeRecent(item.id).then(renderRecents);
        return;
      }
      openPdfBlob(item.blob, item.name, item.id, item.lastPage || 1);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn small recent-remove';
    delBtn.setAttribute('aria-label', `Remover ${item.name} dos recentes`);
    delBtn.title = 'Remover';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', async () => {
      await removeRecent(item.id);
      renderRecents();
    });

    li.append(openBtn, delBtn);
    els.recentsList.appendChild(li);
  }
}

// ---------- PDF Validation & Opening ----------
async function looksLikePdf(blob, name) {
  if (name && name.toLowerCase().endsWith('.pdf')) {
    return true;
  }
  if (blob.type === 'application/pdf') {
    return true;
  }
  try {
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    const text = new TextDecoder('ascii').decode(head);
    return text.includes('%PDF-');
  } catch (_) {
    return false;
  }
}

function askPassword(reason) {
  return new Promise((resolve) => {
    state.passwordResolver = resolve;
    els.pwMessage.textContent =
      reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
        ? 'Senha incorreta. Tente novamente.'
        : 'Este PDF é protegido por senha. Digite para abrir.';
    els.pwInput.value = '';
    els.passwordModal.hidden = false;
    setTimeout(() => els.pwInput.focus(), 50);
  });
}

function destroyCurrentPdf() {
  state.renderEpoch += 1;
  if (state.pageObserver) {
    state.pageObserver.disconnect();
    state.pageObserver = null;
  }
  if (state.activePageObserver) {
    state.activePageObserver.disconnect();
    state.activePageObserver = null;
  }
  for (const slot of state.pageSlots) {
    if (slot.renderTask) {
      try { slot.renderTask.cancel(); } catch (_) {}
    }
    if (slot.canvas) {
      slot.canvas.width = 0;
      slot.canvas.height = 0;
    }
  }
  state.pageSlots = [];
  els.pagesContainer.replaceChildren();
  if (state.pdfDoc) {
    try { state.pdfDoc.destroy(); } catch (_) {}
    state.pdfDoc = null;
  }
}

async function openPdfBlob(blob, rawName, existingId = null, startPage = 1) {
  const name = sanitizeFileName(rawName);
  const valid = await looksLikePdf(blob, name);
  if (!valid) {
    showToast('Este arquivo não é um PDF.');
    return;
  }

  destroyCurrentPdf();

  const id = existingId || makeDocId(name, blob.size);
  let resumePage = startPage;
  if (!existingId) {
    try {
      const prev = await getRecent(id);
      if (prev && prev.lastPage) resumePage = prev.lastPage;
    } catch (_) {}
  }

  state.currentDoc = { id, name, size: blob.size, blob, totalPages: 0, lastPage: resumePage };
  state.zoom = 1;
  state.currentPage = resumePage;

  // Show reader view immediately
  els.homeView.hidden = true;
  els.readerView.hidden = false;
  els.readerView.classList.remove('bars-hidden');
  els.readerTitle.textContent = name;
  els.readerSub.textContent = formatBytes(blob.size);
  els.loaderText.textContent = 'Abrindo PDF…';
  els.readerLoader.hidden = false;
  els.pageIndicator.textContent = '…';
  els.zoomResetBtn.textContent = '100%';

  try {
    const buffer = await blob.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: '/vendor/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
      wasmUrl: '/vendor/pdfjs/wasm/',
      isEvalSupported: false,
    });

    loadingTask.onPassword = async (updatePassword, reason) => {
      const pw = await askPassword(reason);
      if (pw === null) {
        try { loadingTask.destroy(); } catch (_) {}
        closeReader();
        return;
      }
      updatePassword(pw);
    };

    const pdfDoc = await loadingTask.promise;
    if (!state.currentDoc || state.currentDoc.id !== id) {
      pdfDoc.destroy();
      return;
    }

    state.pdfDoc = pdfDoc;
    state.currentDoc.totalPages = pdfDoc.numPages;
    state.currentPage = Math.max(1, Math.min(resumePage, pdfDoc.numPages));
    state.currentDoc.lastPage = state.currentPage;

    els.readerSub.textContent = `${pdfDoc.numPages} pág. · ${formatBytes(blob.size)}`;
    await buildPageSlots();
    els.readerLoader.hidden = true;
    updatePageIndicator(state.currentPage);

    // Save locally in IndexedDB (offline recents)
    try {
      await saveRecent({
        id,
        name,
        size: blob.size,
        totalPages: pdfDoc.numPages,
        lastPage: state.currentPage,
        lastOpenedAt: Date.now(),
        blob,
      });
    } catch (_) {
      showToast('PDF aberto, mas sem espaço para salvar nos recentes.');
    }

    if (state.currentPage > 1) {
      requestAnimationFrame(() => scrollToPage(state.currentPage, 'auto'));
    }
  } catch (err) {
    // Ignore cancelled password dialog
    if (!state.currentDoc || els.readerView.hidden) return;
    console.error('Erro ao abrir PDF:', err);
    closeReader();
    showToast('Não foi possível abrir este PDF. O arquivo pode estar corrompido.');
  }
}

function computeBaseWidth() {
  const scrollWidth = els.readerScroll.clientWidth || window.innerWidth;
  return Math.max(260, Math.min(scrollWidth - 20, 920));
}

async function buildPageSlots() {
  const epoch = ++state.renderEpoch;
  if (state.pageObserver) state.pageObserver.disconnect();
  if (state.activePageObserver) state.activePageObserver.disconnect();

  els.pagesContainer.replaceChildren();
  state.pageSlots = [];
  state.baseWidth = computeBaseWidth();

  const firstPage = await state.pdfDoc.getPage(1);
  if (epoch !== state.renderEpoch) return;
  const firstVp = firstPage.getViewport({ scale: 1 });
  const defaultAspect = firstVp.height / firstVp.width;
  const cssW = Math.round(state.baseWidth * state.zoom);

  const frag = document.createDocumentFragment();
  for (let i = 1; i <= state.pdfDoc.numPages; i++) {
    const wrap = document.createElement('div');
    wrap.className = 'pdf-page-wrap';
    wrap.dataset.page = String(i);
    wrap.style.width = `${cssW}px`;
    wrap.style.height = `${Math.round(cssW * defaultAspect)}px`;
    frag.appendChild(wrap);
    state.pageSlots.push({
      pageNum: i,
      el: wrap,
      canvas: null,
      rendered: false,
      renderTask: null,
      aspect: defaultAspect,
    });
  }
  els.pagesContainer.appendChild(frag);

  // Lazy render + unload distant canvases (critical for iOS Safari memory limit)
  state.pageObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const pageNum = Number(entry.target.dataset.page);
        const slot = state.pageSlots[pageNum - 1];
        if (!slot) continue;
        if (entry.isIntersecting) {
          renderPageSlot(slot, epoch);
        } else if (slot.rendered && Math.abs(pageNum - state.currentPage) > 4) {
          releasePageSlot(slot);
        }
      }
    },
    { root: els.readerScroll, rootMargin: '900px 0px' }
  );

  // Track active reading page
  state.activePageObserver = new IntersectionObserver(
    (entries) => {
      let best = null;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!best || entry.intersectionRatio > best.intersectionRatio) {
          best = entry;
        }
      }
      if (best) {
        const pageNum = Number(best.target.dataset.page);
        if (pageNum !== state.currentPage) {
          state.currentPage = pageNum;
          updatePageIndicator(pageNum);
          scheduleSaveLastPage(pageNum);
        }
      }
    },
    { root: els.readerScroll, threshold: [0.25, 0.5, 0.75] }
  );

  for (const slot of state.pageSlots) {
    state.pageObserver.observe(slot.el);
    state.activePageObserver.observe(slot.el);
  }
}

async function renderPageSlot(slot, epoch) {
  if (slot.rendered || slot.renderTask || !state.pdfDoc || epoch !== state.renderEpoch) return;

  try {
    const page = await state.pdfDoc.getPage(slot.pageNum);
    if (epoch !== state.renderEpoch) return;

    const unscaled = page.getViewport({ scale: 1 });
    slot.aspect = unscaled.height / unscaled.width;
    const cssW = Math.round(state.baseWidth * state.zoom);
    const cssH = Math.round(cssW * slot.aspect);
    slot.el.style.width = `${cssW}px`;
    slot.el.style.height = `${cssH}px`;

    // Cap DPR at 2.0 on large zoom to stay safe on iPhone RAM
    const dpr = Math.min(window.devicePixelRatio || 1, state.zoom > 1.8 ? 1.5 : 2);
    const scale = (cssW / unscaled.width) * dpr;
    const vp = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d', { alpha: false });

    const renderTask = page.render({ canvasContext: ctx, viewport: vp });
    slot.renderTask = renderTask;
    await renderTask.promise;

    if (epoch !== state.renderEpoch) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    slot.el.replaceChildren(canvas);
    slot.canvas = canvas;
    slot.rendered = true;
    slot.renderTask = null;
  } catch (err) {
    slot.renderTask = null;
    if (err && err.name !== 'RenderingCancelledException') {
      console.error('Erro ao renderizar página', slot.pageNum, err);
    }
  }
}

function releasePageSlot(slot) {
  if (slot.renderTask) {
    try { slot.renderTask.cancel(); } catch (_) {}
    slot.renderTask = null;
  }
  if (slot.canvas) {
    slot.canvas.width = 0;
    slot.canvas.height = 0;
    slot.canvas = null;
  }
  slot.el.replaceChildren();
  slot.rendered = false;
}

function updatePageIndicator(pageNum) {
  const total = state.pdfDoc ? state.pdfDoc.numPages : 1;
  els.pageIndicator.textContent = `${pageNum} / ${total}`;
}

function scheduleSaveLastPage(pageNum) {
  if (!state.currentDoc) return;
  state.currentDoc.lastPage = pageNum;
  clearTimeout(state.pageSaveTimer);
  state.pageSaveTimer = setTimeout(async () => {
    try {
      const rec = await getRecent(state.currentDoc.id);
      if (rec) {
        rec.lastPage = pageNum;
        rec.lastOpenedAt = Date.now();
        await saveRecent(rec);
      }
    } catch (_) {}
  }, 500);
}

function scrollToPage(pageNum, behavior = 'smooth') {
  const slot = state.pageSlots[pageNum - 1];
  if (!slot) return;
  const top = Math.max(0, slot.el.offsetTop - 60);
  els.readerScroll.scrollTo({ top, behavior });
  state.currentPage = pageNum;
  updatePageIndicator(pageNum);
  scheduleSaveLastPage(pageNum);
}

async function applyZoom(nextZoom) {
  if (!state.pdfDoc) return;
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
  if (clamped === state.zoom) return;
  const keepPage = state.currentPage;
  state.zoom = clamped;
  els.zoomResetBtn.textContent = `${Math.round(clamped * 100)}%`;

  // Resize slots cleanly and re-render visible ones
  const epoch = ++state.renderEpoch;
  const cssW = Math.round(state.baseWidth * state.zoom);
  for (const slot of state.pageSlots) {
    releasePageSlot(slot);
    slot.el.style.width = `${cssW}px`;
    slot.el.style.height = `${Math.round(cssW * slot.aspect)}px`;
  }
  if (state.pageObserver) state.pageObserver.disconnect();
  if (state.activePageObserver) state.activePageObserver.disconnect();

  state.pageObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const pn = Number(entry.target.dataset.page);
        const s = state.pageSlots[pn - 1];
        if (!s) continue;
        if (entry.isIntersecting) renderPageSlot(s, epoch);
        else if (s.rendered && Math.abs(pn - state.currentPage) > 4) releasePageSlot(s);
      }
    },
    { root: els.readerScroll, rootMargin: '900px 0px' }
  );
  state.activePageObserver = new IntersectionObserver(
    (entries) => {
      let best = null;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!best || entry.intersectionRatio > best.intersectionRatio) best = entry;
      }
      if (best) {
        const pn = Number(best.target.dataset.page);
        if (pn !== state.currentPage) {
          state.currentPage = pn;
          updatePageIndicator(pn);
          scheduleSaveLastPage(pn);
        }
      }
    },
    { root: els.readerScroll, threshold: [0.25, 0.5, 0.75] }
  );
  for (const slot of state.pageSlots) {
    state.pageObserver.observe(slot.el);
    state.activePageObserver.observe(slot.el);
  }
  requestAnimationFrame(() => scrollToPage(keepPage, 'auto'));
}

function closeReader() {
  destroyCurrentPdf();
  state.currentDoc = null;
  els.readerView.hidden = true;
  els.homeView.hidden = false;
  els.passwordModal.hidden = true;
  els.jumpModal.hidden = true;
  renderRecents();
}

// ---------- Share / Download ----------
async function shareCurrentPdf() {
  if (!state.currentDoc || !state.currentDoc.blob) return;
  const { name, blob } = state.currentDoc;
  try {
    const file = new File([blob], name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  // Fallback: direct download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  showToast('PDF salvo para compartilhamento.');
}

// ---------- Shared Target Handler (Android Chrome) ----------
async function checkIncomingSharedPdf() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('shareError')) {
    history.replaceState(null, '', '/');
    showToast('Não foi possível receber este arquivo. Tente escolher o PDF.');
    return;
  }
  const key = params.get('shared');
  if (!key) return;
  history.replaceState(null, '', '/');

  try {
    const cache = await caches.open(SHARED_CACHE);
    const res = await cache.match(key);
    if (!res) {
      showToast('Arquivo compartilhado não encontrado.');
      return;
    }
    const rawName = res.headers.get('X-File-Name') || 'compartilhado.pdf';
    let name = rawName;
    try { name = decodeURIComponent(rawName); } catch (_) {}
    const blob = await res.blob();
    await cache.delete(key);
    await openPdfBlob(blob, name);
  } catch (_) {
    showToast('Erro ao abrir PDF compartilhado.');
  }
}

// ---------- Native Android Bridge (Capacitor APK) ----------
function isNativeAndroid() {
  return Boolean(window.PdfFreeAndroid && typeof window.PdfFreeAndroid.takePendingPdf === 'function');
}

async function checkIncomingAndroidPdf() {
  if (!isNativeAndroid()) return;
  try {
    const raw = window.PdfFreeAndroid.takePendingPdf();
    if (!raw) return;
    const info = JSON.parse(raw);
    if (!info || !info.url) return;
    const res = await fetch(info.url);
    if (!res.ok) throw new Error('Falha ao ler arquivo local');
    const blob = await res.blob();
    await openPdfBlob(blob, info.name || 'documento.pdf');
  } catch (err) {
    console.error('Erro ao abrir PDF vindo do Android:', err);
    showToast('Não foi possível abrir o PDF recebido.');
  }
}

// ---------- Install Detection (iOS Safari vs Android Chrome) ----------
function isStandalone() {
  return (
    isNativeAndroid() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function setupInstallBanner() {
  if (isStandalone()) {
    els.installBanner.hidden = true;
    return;
  }

  if (isIos()) {
    els.installTitle.textContent = 'Instalar no iPhone';
    els.installDesc.textContent = 'Toque em Compartilhar e depois em Adicionar à Tela de Início.';
    els.installBtn.textContent = 'Como instalar';
    els.installBanner.hidden = false;
    return;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    els.installTitle.textContent = 'Instalar PDF Free';
    els.installDesc.textContent = 'Abre como aplicativo em tela cheia e aparece no Compartilhar do WhatsApp (Android).';
    els.installBtn.textContent = 'Instalar';
    els.installBanner.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    els.installBanner.hidden = true;
    showToast('PDF Free instalado na tela de início!');
  });
}

// ---------- Service Worker ----------
function registerServiceWorker() {
  if (isNativeAndroid()) {
    els.offlineStatus.textContent = 'App Android · 100% offline';
    els.offlineStatus.classList.add('ready');
    return;
  }
  if (!('serviceWorker' in navigator)) {
    els.offlineStatus.textContent = 'Navegador sem suporte a modo offline';
    return;
  }
  navigator.serviceWorker
    .register('/sw.js')
    .then(async () => {
      await navigator.serviceWorker.ready;
      els.offlineStatus.textContent = 'Pronto para usar offline';
      els.offlineStatus.classList.add('ready');
    })
    .catch(() => {
      els.offlineStatus.textContent = 'Modo offline indisponível';
    });
}

// ---------- Pinch Zoom on Mobile ----------
function setupPinchZoom() {
  let startDist = 0;
  let startZoom = 1;
  els.readerScroll.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        startDist = Math.hypot(dx, dy);
        startZoom = state.zoom;
      }
    },
    { passive: true }
  );
  els.readerScroll.addEventListener(
    'touchend',
    (e) => {
      if (startDist && e.changedTouches.length >= 1 && e.touches.length === 0) {
        startDist = 0;
      }
    },
    { passive: true }
  );
  let pinchTimer = null;
  els.readerScroll.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && startDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const target = startZoom * (dist / startDist);
        clearTimeout(pinchTimer);
        pinchTimer = setTimeout(() => {
          applyZoom(target);
        }, 120);
      }
    },
    { passive: true }
  );
}

// ---------- Events ----------
function wireEvents() {
  els.pickBtn.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', async () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    els.fileInput.value = '';
    if (file) await openPdfBlob(file, file.name);
  });

  // Desktop drag and drop
  ['dragenter', 'dragover'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.remove('drag-over');
    });
  });
  els.dropZone.addEventListener('drop', async (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) await openPdfBlob(file, file.name);
  });

  els.homeThemeBtn.addEventListener('click', toggleTheme);
  els.readerThemeBtn.addEventListener('click', toggleTheme);
  els.aboutBtn.addEventListener('click', () => { els.aboutModal.hidden = false; });
  els.aboutCloseBtn.addEventListener('click', () => { els.aboutModal.hidden = true; });
  els.iosCloseBtn.addEventListener('click', () => { els.iosModal.hidden = true; });

  els.installBtn.addEventListener('click', async () => {
    if (isIos()) {
      els.iosModal.hidden = false;
      return;
    }
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
  });

  els.clearRecentsBtn.addEventListener('click', async () => {
    await clearAllRecents();
    renderRecents();
    showToast('Histórico limpo.');
  });

  // Reader controls
  els.backBtn.addEventListener('click', closeReader);
  els.shareBtn.addEventListener('click', shareCurrentPdf);
  els.zoomInBtn.addEventListener('click', () => applyZoom(state.zoom + ZOOM_STEP));
  els.zoomOutBtn.addEventListener('click', () => applyZoom(state.zoom - ZOOM_STEP));
  els.zoomResetBtn.addEventListener('click', () => applyZoom(1));

  // Toggle bars on simple tap inside reading area
  let tapStart = null;
  els.readerScroll.addEventListener('pointerdown', (e) => {
    tapStart = { x: e.clientX, y: e.clientY, t: Date.now() };
  });
  els.readerScroll.addEventListener('pointerup', (e) => {
    if (!tapStart) return;
    const moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
    const dt = Date.now() - tapStart.t;
    tapStart = null;
    if (moved < 10 && dt < 280) {
      els.readerView.classList.toggle('bars-hidden');
    }
  });

  // Jump to page modal
  els.pageJumpBtn.addEventListener('click', () => {
    if (!state.pdfDoc) return;
    els.jumpRange.textContent = `1–${state.pdfDoc.numPages}`;
    els.jumpInput.max = String(state.pdfDoc.numPages);
    els.jumpInput.value = String(state.currentPage);
    els.jumpModal.hidden = false;
    setTimeout(() => els.jumpInput.select(), 50);
  });
  els.jumpCancelBtn.addEventListener('click', () => { els.jumpModal.hidden = true; });
  els.jumpForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const num = Number(els.jumpInput.value);
    if (!state.pdfDoc || !Number.isInteger(num) || num < 1 || num > state.pdfDoc.numPages) {
      showToast(`Digite um número entre 1 e ${state.pdfDoc ? state.pdfDoc.numPages : 1}.`);
      return;
    }
    els.jumpModal.hidden = true;
    scrollToPage(num);
  });

  // Password modal
  els.pwCancelBtn.addEventListener('click', () => {
    els.passwordModal.hidden = true;
    if (state.passwordResolver) {
      const r = state.passwordResolver;
      state.passwordResolver = null;
      r(null);
    }
  });
  els.passwordForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = els.pwInput.value;
    els.passwordModal.hidden = true;
    if (state.passwordResolver) {
      const r = state.passwordResolver;
      state.passwordResolver = null;
      r(val);
    }
  });

  // Close modals on backdrop click
  [els.jumpModal, els.aboutModal, els.iosModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.hidden = true;
    });
  });

  // Resize debounce
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!state.pdfDoc || els.readerView.hidden) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nextBase = computeBaseWidth();
      if (Math.abs(nextBase - state.baseWidth) > 24) {
        const keepPage = state.currentPage;
        buildPageSlots().then(() => scrollToPage(keepPage, 'auto'));
      }
    }, 200);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.jumpModal.hidden) els.jumpModal.hidden = true;
      else if (!els.aboutModal.hidden) els.aboutModal.hidden = true;
      else if (!els.iosModal.hidden) els.iosModal.hidden = true;
    }
  });

  window.addEventListener('pdffree-incoming', () => {
    checkIncomingAndroidPdf();
  });

  setupPinchZoom();
}

// ---------- Boot ----------
async function init() {
  initTheme();
  wireEvents();
  setupInstallBanner();
  registerServiceWorker();
  await renderRecents();
  await checkIncomingAndroidPdf();
  await checkIncomingSharedPdf();
}

init();
