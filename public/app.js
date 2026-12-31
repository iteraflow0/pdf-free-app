import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
import {
  mergePdfs,
  extractPages,
  imagesToPdf,
  compressPdfFromDoc,
  stampSignatureOnPdf,
} from '/pdf-tools.js';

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
  mergeInput: $('mergeInput'),
  splitInput: $('splitInput'),
  imagesInput: $('imagesInput'),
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
  // home tools
  toolMergeBtn: $('toolMergeBtn'),
  toolSplitBtn: $('toolSplitBtn'),
  toolImagesBtn: $('toolImagesBtn'),
  toolCompressBtn: $('toolCompressBtn'),
  // recents
  recentsList: $('recentsList'),
  recentsEmpty: $('recentsEmpty'),
  clearRecentsBtn: $('clearRecentsBtn'),
  offlineStatus: $('offlineStatus'),
  // reader
  backBtn: $('backBtn'),
  readerTitle: $('readerTitle'),
  readerSub: $('readerSub'),
  searchToggleBtn: $('searchToggleBtn'),
  bookmarkBtn: $('bookmarkBtn'),
  readerMoreBtn: $('readerMoreBtn'),
  searchBar: $('searchBar'),
  searchInput: $('searchInput'),
  searchCount: $('searchCount'),
  searchPrevBtn: $('searchPrevBtn'),
  searchNextBtn: $('searchNextBtn'),
  searchCloseBtn: $('searchCloseBtn'),
  readerScroll: $('readerScroll'),
  readerLoader: $('readerLoader'),
  loaderText: $('loaderText'),
  pagesContainer: $('pagesContainer'),
  pageJumpBtn: $('pageJumpBtn'),
  pageIndicator: $('pageIndicator'),
  signQuickBtn: $('signQuickBtn'),
  zoomOutBtn: $('zoomOutBtn'),
  zoomResetBtn: $('zoomResetBtn'),
  zoomInBtn: $('zoomInBtn'),
  // reader menu
  readerMenuModal: $('readerMenuModal'),
  menuThemeBtn: $('menuThemeBtn'),
  menuBookmarksBtn: $('menuBookmarksBtn'),
  bmCount: $('bmCount'),
  menuSignBtn: $('menuSignBtn'),
  menuSplitBtn: $('menuSplitBtn'),
  menuCompressBtn: $('menuCompressBtn'),
  menuShareBtn: $('menuShareBtn'),
  readerMenuCloseBtn: $('readerMenuCloseBtn'),
  // bookmarks modal
  bookmarksModal: $('bookmarksModal'),
  bmEmpty: $('bmEmpty'),
  bmList: $('bmList'),
  bmCloseBtn: $('bmCloseBtn'),
  // signature modal
  signModal: $('signModal'),
  signPageNum: $('signPageNum'),
  sigCanvas: $('sigCanvas'),
  sigPosSelect: $('sigPosSelect'),
  sigClearBtn: $('sigClearBtn'),
  sigCancelBtn: $('sigCancelBtn'),
  sigApplyBtn: $('sigApplyBtn'),
  // merge / images modal
  listToolModal: $('listToolModal'),
  listToolTitle: $('listToolTitle'),
  listToolDesc: $('listToolDesc'),
  listToolItems: $('listToolItems'),
  listToolAddMoreBtn: $('listToolAddMoreBtn'),
  listToolCancelBtn: $('listToolCancelBtn'),
  listToolRunBtn: $('listToolRunBtn'),
  // split modal
  splitModal: $('splitModal'),
  splitForm: $('splitForm'),
  splitDesc: $('splitDesc'),
  splitInputRange: $('splitInputRange'),
  splitCancelBtn: $('splitCancelBtn'),
  // compress modal
  compressModal: $('compressModal'),
  compLightBtn: $('compLightBtn'),
  compMediumBtn: $('compMediumBtn'),
  compCancelBtn: $('compCancelBtn'),
  // standard modals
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
  busyModal: $('busyModal'),
  busyText: $('busyText'),
  iosModal: $('iosModal'),
  iosCloseBtn: $('iosCloseBtn'),
  aboutModal: $('aboutModal'),
  aboutCloseBtn: $('aboutCloseBtn'),
  toast: $('toast'),
};

// ---------- App State ----------
const state = {
  db: null,
  currentDoc: null, // { id, name, size, totalPages, lastPage, bookmarks, blob }
  pdfDoc: null,
  zoom: 1,
  baseWidth: 0,
  pageSlots: [],
  pageObserver: null,
  activePageObserver: null,
  currentPage: 1,
  renderEpoch: 0,
  deferredInstallPrompt: null,
  toastTimer: null,
  passwordResolver: null,
  pageSaveTimer: null,
  // search
  pageTextCache: new Map(), // pageNum -> lowercase text
  searchHits: [], // pageNum[]
  searchIndex: -1,
  searchEpoch: 0,
  // tools
  listToolMode: null, // 'merge' | 'images'
  listToolFiles: [],
  splitTargetBlob: null,
  splitTargetName: null,
  pendingHomeCompress: false,
  // signature pad
  sigHasInk: false,
  sigDrawing: false,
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
  applyTheme(!document.documentElement.classList.contains('dark'));
}

// ---------- Feedback Helpers ----------
function showToast(message, duration = 3400) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, duration);
}

function setBusy(visible, message = 'Processando PDF…') {
  els.busyText.textContent = message;
  els.busyModal.hidden = !visible;
}

// ---------- IndexedDB (Local Recents + Bookmarks) ----------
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

function baseNameNoExt(name) {
  return sanitizeFileName(name).replace(/\.pdf$/i, '');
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
    const bmCount = Array.isArray(item.bookmarks) ? item.bookmarks.length : 0;
    const bmTxt = bmCount > 0 ? ` · ${bmCount} fav.` : '';
    subEl.textContent = `${pageTxt} · ${formatBytes(item.size)}${bmTxt}`;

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
  if (name && name.toLowerCase().endsWith('.pdf')) return true;
  if (blob.type === 'application/pdf') return true;
  try {
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    return new TextDecoder('ascii').decode(head).includes('%PDF-');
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
  state.searchEpoch += 1;
  state.pageTextCache.clear();
  state.searchHits = [];
  state.searchIndex = -1;
  els.searchBar.hidden = true;
  els.searchInput.value = '';
  els.searchCount.textContent = '0/0';
  els.readerView.classList.remove('searching');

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
  if (!(await looksLikePdf(blob, name))) {
    showToast('Este arquivo não é um PDF.');
    return;
  }

  destroyCurrentPdf();

  const id = existingId || makeDocId(name, blob.size);
  let resumePage = startPage;
  let bookmarks = [];
  try {
    const prev = await getRecent(id);
    if (prev) {
      if (!existingId && prev.lastPage) resumePage = prev.lastPage;
      if (Array.isArray(prev.bookmarks)) bookmarks = prev.bookmarks;
    }
  } catch (_) {}

  state.currentDoc = { id, name, size: blob.size, blob, totalPages: 0, lastPage: resumePage, bookmarks };
  state.zoom = 1;
  state.currentPage = resumePage;

  els.homeView.hidden = true;
  els.readerView.hidden = false;
  els.readerView.classList.remove('bars-hidden');
  els.readerTitle.textContent = name;
  els.readerSub.textContent = formatBytes(blob.size);
  els.loaderText.textContent = 'Abrindo PDF…';
  els.readerLoader.hidden = false;
  els.pageIndicator.textContent = '…';
  els.zoomResetBtn.textContent = '100%';
  updateBookmarkUi();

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
    updateBookmarkUi();

    try {
      await saveRecent({
        id,
        name,
        size: blob.size,
        totalPages: pdfDoc.numPages,
        lastPage: state.currentPage,
        bookmarks,
        lastOpenedAt: Date.now(),
        blob,
      });
    } catch (_) {
      showToast('PDF aberto, mas sem espaço para salvar nos recentes.');
    }

    if (state.currentPage > 1) {
      requestAnimationFrame(() => scrollToPage(state.currentPage, 'auto'));
    }

    if (state.pendingHomeCompress) {
      state.pendingHomeCompress = false;
      els.compressModal.hidden = false;
    }
  } catch (err) {
    state.pendingHomeCompress = false;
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
  attachObservers(epoch);
  applySearchHighlightClasses();
}

function attachObservers(epoch) {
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

  state.activePageObserver = new IntersectionObserver(
    (entries) => {
      let best = null;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!best || entry.intersectionRatio > best.intersectionRatio) best = entry;
      }
      if (best) {
        const pageNum = Number(best.target.dataset.page);
        if (pageNum !== state.currentPage) {
          state.currentPage = pageNum;
          updatePageIndicator(pageNum);
          updateBookmarkUi();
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
        rec.bookmarks = state.currentDoc.bookmarks || [];
        rec.lastOpenedAt = Date.now();
        await saveRecent(rec);
      }
    } catch (_) {}
  }, 450);
}

function scrollToPage(pageNum, behavior = 'smooth') {
  const slot = state.pageSlots[pageNum - 1];
  if (!slot) return;
  const offset = els.searchBar.hidden ? 60 : 114;
  els.readerScroll.scrollTo({ top: Math.max(0, slot.el.offsetTop - offset), behavior });
  state.currentPage = pageNum;
  updatePageIndicator(pageNum);
  updateBookmarkUi();
  scheduleSaveLastPage(pageNum);
}

function applyZoom(nextZoom, scrollTarget = null) {
  if (!state.pdfDoc) return;
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
  if (clamped === state.zoom) return;
  const keepPage = state.currentPage;
  state.zoom = clamped;
  els.zoomResetBtn.textContent = `${Math.round(clamped * 100)}%`;

  const epoch = ++state.renderEpoch;
  const cssW = Math.round(state.baseWidth * state.zoom);
  for (const slot of state.pageSlots) {
    releasePageSlot(slot);
    slot.el.style.width = `${cssW}px`;
    slot.el.style.height = `${Math.round(cssW * slot.aspect)}px`;
  }
  if (state.pageObserver) state.pageObserver.disconnect();
  if (state.activePageObserver) state.activePageObserver.disconnect();
  attachObservers(epoch);
  requestAnimationFrame(() => {
    if (scrollTarget) {
      els.readerScroll.scrollTo({
        left: Math.max(0, scrollTarget.scrollLeft),
        top: Math.max(0, scrollTarget.scrollTop),
        behavior: 'auto',
      });
    } else {
      scrollToPage(keepPage, 'auto');
    }
  });
}

function closeReader() {
  destroyCurrentPdf();
  state.currentDoc = null;
  els.readerView.hidden = true;
  els.homeView.hidden = false;
  [els.passwordModal, els.jumpModal, els.readerMenuModal, els.bookmarksModal, els.signModal, els.compressModal].forEach((m) => {
    m.hidden = true;
  });
  renderRecents();
}

// ---------- Search Inside PDF ----------
function toggleSearchBar(forceOpen = null) {
  const open = forceOpen === null ? els.searchBar.hidden : forceOpen;
  els.searchBar.hidden = !open;
  els.readerView.classList.toggle('searching', open);
  els.readerView.classList.remove('bars-hidden');
  if (open) {
    setTimeout(() => els.searchInput.focus(), 40);
  } else {
    state.searchEpoch += 1;
    state.searchHits = [];
    state.searchIndex = -1;
    els.searchCount.textContent = '0/0';
    applySearchHighlightClasses();
  }
}

function applySearchHighlightClasses() {
  const hitSet = new Set(state.searchHits);
  for (const slot of state.pageSlots) {
    slot.el.classList.toggle('search-hit', hitSet.has(slot.pageNum));
  }
}

async function runSearch(query) {
  const epoch = ++state.searchEpoch;
  const q = String(query || '').trim().toLowerCase();
  state.searchHits = [];
  state.searchIndex = -1;
  applySearchHighlightClasses();

  if (!q || !state.pdfDoc) {
    els.searchCount.textContent = '0/0';
    return;
  }

  els.searchCount.textContent = '…';
  const hits = [];
  for (let i = 1; i <= state.pdfDoc.numPages; i++) {
    if (epoch !== state.searchEpoch) return;
    let text = state.pageTextCache.get(i);
    if (text === undefined) {
      const page = await state.pdfDoc.getPage(i);
      const tc = await page.getTextContent();
      text = tc.items.map((it) => it.str || '').join(' ').toLowerCase();
      state.pageTextCache.set(i, text);
    }
    if (text.includes(q)) hits.push(i);
  }

  if (epoch !== state.searchEpoch) return;
  state.searchHits = hits;
  applySearchHighlightClasses();

  if (hits.length === 0) {
    els.searchCount.textContent = '0/0';
    showToast(`"${query.trim()}" não encontrado neste PDF.`);
    return;
  }

  state.searchIndex = 0;
  els.searchCount.textContent = `1/${hits.length}`;
  scrollToPage(hits[0]);
}

function stepSearch(delta) {
  if (state.searchHits.length === 0) return;
  state.searchIndex = (state.searchIndex + delta + state.searchHits.length) % state.searchHits.length;
  els.searchCount.textContent = `${state.searchIndex + 1}/${state.searchHits.length}`;
  scrollToPage(state.searchHits[state.searchIndex]);
}

// ---------- Bookmarks (Favorites) ----------
function updateBookmarkUi() {
  const bms = state.currentDoc && Array.isArray(state.currentDoc.bookmarks) ? state.currentDoc.bookmarks : [];
  const active = bms.includes(state.currentPage);
  els.bookmarkBtn.classList.toggle('bookmarked', active);
  els.bookmarkBtn.setAttribute('aria-label', active ? 'Remover favorito desta página' : 'Marcar página como favorita');
  els.bmCount.textContent = String(bms.length);
}

async function toggleBookmarkCurrent() {
  if (!state.currentDoc) return;
  const list = Array.isArray(state.currentDoc.bookmarks) ? [...state.currentDoc.bookmarks] : [];
  const idx = list.indexOf(state.currentPage);
  if (idx >= 0) {
    list.splice(idx, 1);
    showToast(`Página ${state.currentPage} removida dos favoritos.`);
  } else {
    list.push(state.currentPage);
    list.sort((a, b) => a - b);
    showToast(`Página ${state.currentPage} salva nos favoritos.`);
  }
  state.currentDoc.bookmarks = list;
  updateBookmarkUi();
  try {
    const rec = await getRecent(state.currentDoc.id);
    if (rec) {
      rec.bookmarks = list;
      await saveRecent(rec);
    }
  } catch (_) {}
}

function openBookmarksModal() {
  const bms = state.currentDoc && Array.isArray(state.currentDoc.bookmarks) ? state.currentDoc.bookmarks : [];
  els.bmList.replaceChildren();
  if (bms.length === 0) {
    els.bmEmpty.hidden = false;
    els.bmList.hidden = true;
  } else {
    els.bmEmpty.hidden = true;
    els.bmList.hidden = false;
    for (const pg of bms) {
      const li = document.createElement('li');
      li.className = 'bm-row';
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'bm-go';
      goBtn.textContent = `Página ${pg}`;
      goBtn.addEventListener('click', () => {
        els.bookmarksModal.hidden = true;
        scrollToPage(pg);
      });
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'icon-btn small';
      rmBtn.textContent = '×';
      rmBtn.setAttribute('aria-label', `Remover favorito página ${pg}`);
      rmBtn.addEventListener('click', async () => {
        state.currentDoc.bookmarks = state.currentDoc.bookmarks.filter((p) => p !== pg);
        updateBookmarkUi();
        const rec = await getRecent(state.currentDoc.id);
        if (rec) {
          rec.bookmarks = state.currentDoc.bookmarks;
          await saveRecent(rec);
        }
        openBookmarksModal();
      });
      li.append(goBtn, rmBtn);
      els.bmList.appendChild(li);
    }
  }
  els.bookmarksModal.hidden = false;
}

// ---------- Signature Pad & Stamping ----------
function setupSignaturePad() {
  const canvas = els.sigCanvas;
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#111827';

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    state.sigDrawing = true;
    state.sigHasInk = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.sigDrawing) return;
    e.preventDefault();
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });

  ['pointerup', 'pointercancel'].forEach((evt) => {
    canvas.addEventListener(evt, () => {
      state.sigDrawing = false;
    });
  });
}

function clearSignaturePad() {
  const ctx = els.sigCanvas.getContext('2d');
  ctx.clearRect(0, 0, els.sigCanvas.width, els.sigCanvas.height);
  state.sigHasInk = false;
}

function openSignatureModal() {
  if (!state.currentDoc) return;
  clearSignaturePad();
  els.signPageNum.textContent = String(state.currentPage);
  els.signModal.hidden = false;
}

async function applySignature() {
  if (!state.currentDoc || !state.sigHasInk) {
    showToast('Desenhe sua assinatura primeiro.');
    return;
  }
  const pos = els.sigPosSelect.value;
  const coords =
    pos === 'bottom-left'
      ? { normX: 0.08, normY: 0.80, normW: 0.30 }
      : pos === 'bottom-center'
      ? { normX: 0.35, normY: 0.80, normW: 0.30 }
      : { normX: 0.62, normY: 0.80, normW: 0.30 };

  const sigDataUrl = els.sigCanvas.toDataURL('image/png');
  els.signModal.hidden = true;
  setBusy(true, 'Aplicando assinatura no PDF…');
  try {
    const signedBytes = await stampSignatureOnPdf(
      state.currentDoc.blob,
      state.currentPage,
      sigDataUrl,
      coords
    );
    const signedBlob = new Blob([signedBytes], { type: 'application/pdf' });
    const newName = `${baseNameNoExt(state.currentDoc.name)}_assinado.pdf`;
    setBusy(false);
    await openPdfBlob(signedBlob, newName, null, state.currentPage);
    showToast('PDF assinado! Use Compartilhar para salvar/enviar.');
  } catch (err) {
    setBusy(false);
    console.error(err);
    showToast('Não foi possível assinar este PDF (pode estar protegido).');
  }
}

// ---------- Home PDF Tools (Merge, Split, Images, Compress) ----------
function openListTool(mode, files) {
  state.listToolMode = mode;
  state.listToolFiles = Array.from(files || []);
  renderListTool();
  els.listToolModal.hidden = false;
}

function renderListTool() {
  const isMerge = state.listToolMode === 'merge';
  els.listToolTitle.textContent = isMerge ? 'Juntar PDFs' : 'Fotos para PDF';
  els.listToolDesc.textContent = isMerge
    ? 'Reordene os PDFs com ↑ e ↓ e toque em Gerar PDF.'
    : 'Reordene as fotos com ↑ e ↓. Cada foto vira uma página A4.';
  els.listToolItems.replaceChildren();

  state.listToolFiles.forEach((file, idx) => {
    const li = document.createElement('li');
    li.className = 'order-row';

    const name = document.createElement('span');
    name.className = 'order-name';
    name.textContent = `${idx + 1}. ${file.name} (${formatBytes(file.size)})`;

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'icon-btn small';
    up.textContent = '↑';
    up.disabled = idx === 0;
    up.addEventListener('click', () => {
      const tmp = state.listToolFiles[idx - 1];
      state.listToolFiles[idx - 1] = file;
      state.listToolFiles[idx] = tmp;
      renderListTool();
    });

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'icon-btn small';
    down.textContent = '↓';
    down.disabled = idx === state.listToolFiles.length - 1;
    down.addEventListener('click', () => {
      const tmp = state.listToolFiles[idx + 1];
      state.listToolFiles[idx + 1] = file;
      state.listToolFiles[idx] = tmp;
      renderListTool();
    });

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'icon-btn small';
    rm.textContent = '×';
    rm.addEventListener('click', () => {
      state.listToolFiles.splice(idx, 1);
      renderListTool();
    });

    li.append(name, up, down, rm);
    els.listToolItems.appendChild(li);
  });

  const minCount = isMerge ? 2 : 1;
  els.listToolRunBtn.disabled = state.listToolFiles.length < minCount;
}

async function runListTool() {
  const isMerge = state.listToolMode === 'merge';
  els.listToolModal.hidden = true;
  setBusy(true, isMerge ? 'Juntando PDFs…' : 'Convertendo fotos em PDF…');
  try {
    const outBytes = isMerge
      ? await mergePdfs(state.listToolFiles)
      : await imagesToPdf(state.listToolFiles);
    const blob = new Blob([outBytes], { type: 'application/pdf' });
    const outName = isMerge ? `PDF_Unido_${Date.now()}.pdf` : `Fotos_${Date.now()}.pdf`;
    setBusy(false);
    await openPdfBlob(blob, outName);
    showToast(`${isMerge ? 'PDFs unidos' : 'Fotos convertidas'} (${formatBytes(blob.size)})!`);
  } catch (err) {
    setBusy(false);
    showToast(err.message || 'Falha ao gerar o PDF.');
  }
}

function openSplitModal(blob, name, totalPages = null) {
  state.splitTargetBlob = blob;
  state.splitTargetName = name;
  els.splitDesc.textContent = totalPages
    ? `Este PDF tem ${totalPages} páginas. Informe quais extrair (ex.: 1-${Math.min(2, totalPages)}, ${totalPages}).`
    : 'Informe as páginas ou intervalos (ex.: 1-3, 5).';
  els.splitInputRange.value = totalPages && totalPages >= 2 ? `1-2` : '1';
  els.splitModal.hidden = false;
  setTimeout(() => els.splitInputRange.select(), 40);
}

async function runCompress(quality, scale) {
  if (!state.pdfDoc || !state.currentDoc) return;
  els.compressModal.hidden = true;
  const origSize = state.currentDoc.size;
  setBusy(true, 'Comprimindo páginas…');
  try {
    const bytes = await compressPdfFromDoc(state.pdfDoc, {
      quality,
      scale,
      onProgress: (cur, tot) => {
        els.busyText.textContent = `Comprimindo página ${cur} de ${tot}…`;
      },
    });
    const newBlob = new Blob([bytes], { type: 'application/pdf' });
    const newName = `${baseNameNoExt(state.currentDoc.name)}_comprimido.pdf`;
    setBusy(false);
    await openPdfBlob(newBlob, newName);
    const pct = origSize > 0 ? Math.round((1 - newBlob.size / origSize) * 100) : 0;
    const msg =
      pct > 0
        ? `Comprimido: ${formatBytes(origSize)} → ${formatBytes(newBlob.size)} (-${pct}%)`
        : `Gerado: ${formatBytes(newBlob.size)} (este PDF já era bem leve)`;
    showToast(msg, 4600);
  } catch (err) {
    setBusy(false);
    console.error(err);
    showToast('Erro ao comprimir este PDF.');
  }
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
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  showToast('PDF baixado no aparelho.');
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

// ---------- Install Detection ----------
function isStandalone() {
  return (
    isNativeAndroid() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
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
    els.installDesc.textContent = 'Abre como aplicativo em tela cheia e funciona 100% offline.';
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
    els.offlineStatus.textContent = 'App Android · 100% offline (sem permissão de internet)';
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

// ---------- Pinch Zoom (smooth CSS scale during gesture, single crisp re-render on release) ----------
function setupPinchZoom() {
  let active = false;
  let startDist = 0;
  let startZoom = 1;
  let pendingZoom = 1;
  let startScrollLeft = 0;
  let startScrollTop = 0;
  let originX = 0;
  let originY = 0;

  function clampZoom(z) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z * 100) / 100));
  }

  function twoFingerDist(touches) {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  }

  function resetVisualTransform() {
    els.pagesContainer.style.transform = '';
    els.pagesContainer.style.transformOrigin = '';
  }

  els.readerScroll.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2 && state.pdfDoc) {
        const d = twoFingerDist(e.touches);
        if (d < 12) return;
        active = true;
        startDist = d;
        startZoom = state.zoom;
        pendingZoom = state.zoom;
        startScrollLeft = els.readerScroll.scrollLeft;
        startScrollTop = els.readerScroll.scrollTop;

        const rect = els.pagesContainer.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        originX = Math.max(0, midX - rect.left);
        originY = Math.max(0, midY - rect.top);
        els.pagesContainer.style.transformOrigin = `${originX}px ${originY}px`;
      } else if (e.touches.length < 2 && active) {
        finishPinch();
      }
    },
    { passive: true }
  );

  els.readerScroll.addEventListener(
    'touchmove',
    (e) => {
      if (!active || e.touches.length !== 2 || startDist < 12) return;
      e.preventDefault();
      const dist = twoFingerDist(e.touches);
      // Sensibilidade suave e natural (evita salto brusco para 300%)
      const rawRatio = dist / startDist;
      const dampedRatio = Math.pow(rawRatio, 0.9);
      pendingZoom = clampZoom(startZoom * dampedRatio);
      const cssScale = pendingZoom / startZoom;
      els.pagesContainer.style.transform = `scale(${cssScale})`;
      els.zoomResetBtn.textContent = `${Math.round(pendingZoom * 100)}%`;
    },
    { passive: false }
  );

  function finishPinch() {
    if (!active) return;
    active = false;
    startDist = 0;
    const finalZoom = pendingZoom;
    const prevZoom = startZoom;
    resetVisualTransform();

    if (Math.abs(finalZoom - prevZoom) >= 0.03) {
      const ratio = finalZoom / prevZoom;
      const targetLeft = Math.max(0, (startScrollLeft + originX) * ratio - originX);
      const targetTop = Math.max(0, (startScrollTop + originY) * ratio - originY);
      applyZoom(finalZoom, { scrollLeft: targetLeft, scrollTop: targetTop });
    } else {
      els.zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    }
  }

  els.readerScroll.addEventListener('touchend', (e) => {
    if (active && e.touches.length < 2) finishPinch();
  }, { passive: true });

  els.readerScroll.addEventListener('touchcancel', () => {
    if (active) finishPinch();
  }, { passive: true });
}

// ---------- Wire Events ----------
function wireEvents() {
  els.pickBtn.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', async () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    els.fileInput.value = '';
    if (file) await openPdfBlob(file, file.name);
  });

  // Home tool buttons
  els.toolMergeBtn.addEventListener('click', () => {
    state.listToolMode = 'merge';
    state.listToolFiles = [];
    els.mergeInput.click();
  });
  els.mergeInput.addEventListener('change', () => {
    const files = Array.from(els.mergeInput.files || []);
    els.mergeInput.value = '';
    if (files.length === 0) return;
    if (!els.listToolModal.hidden && state.listToolMode === 'merge') {
      state.listToolFiles.push(...files);
      renderListTool();
    } else {
      openListTool('merge', files);
    }
  });

  els.toolSplitBtn.addEventListener('click', () => els.splitInput.click());
  els.splitInput.addEventListener('change', () => {
    const file = els.splitInput.files && els.splitInput.files[0];
    els.splitInput.value = '';
    if (file) openSplitModal(file, file.name);
  });

  els.toolImagesBtn.addEventListener('click', () => {
    state.listToolMode = 'images';
    state.listToolFiles = [];
    els.imagesInput.click();
  });
  els.imagesInput.addEventListener('change', () => {
    const files = Array.from(els.imagesInput.files || []);
    els.imagesInput.value = '';
    if (files.length === 0) return;
    if (!els.listToolModal.hidden && state.listToolMode === 'images') {
      state.listToolFiles.push(...files);
      renderListTool();
    } else {
      openListTool('images', files);
    }
  });

  els.toolCompressBtn.addEventListener('click', () => {
    state.pendingHomeCompress = true;
    els.fileInput.click();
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

  // Reader header controls
  els.backBtn.addEventListener('click', closeReader);
  els.searchToggleBtn.addEventListener('click', () => toggleSearchBar());
  els.searchCloseBtn.addEventListener('click', () => toggleSearchBar(false));
  els.searchPrevBtn.addEventListener('click', () => stepSearch(-1));
  els.searchNextBtn.addEventListener('click', () => stepSearch(1));
  let searchDebounce = null;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => runSearch(els.searchInput.value), 250);
  });
  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (state.searchHits.length > 0) stepSearch(1);
      else runSearch(els.searchInput.value);
    }
  });

  els.bookmarkBtn.addEventListener('click', toggleBookmarkCurrent);
  els.readerMoreBtn.addEventListener('click', () => {
    updateBookmarkUi();
    els.readerMenuModal.hidden = false;
  });
  els.readerMenuCloseBtn.addEventListener('click', () => { els.readerMenuModal.hidden = true; });
  els.menuThemeBtn.addEventListener('click', () => { toggleTheme(); els.readerMenuModal.hidden = true; });
  els.menuBookmarksBtn.addEventListener('click', () => { els.readerMenuModal.hidden = true; openBookmarksModal(); });
  els.menuSignBtn.addEventListener('click', () => { els.readerMenuModal.hidden = true; openSignatureModal(); });
  els.menuSplitBtn.addEventListener('click', () => {
    els.readerMenuModal.hidden = true;
    if (state.currentDoc) openSplitModal(state.currentDoc.blob, state.currentDoc.name, state.currentDoc.totalPages);
  });
  els.menuCompressBtn.addEventListener('click', () => {
    els.readerMenuModal.hidden = true;
    els.compressModal.hidden = false;
  });
  els.menuShareBtn.addEventListener('click', () => {
    els.readerMenuModal.hidden = true;
    shareCurrentPdf();
  });

  // Bottom controls
  els.signQuickBtn.addEventListener('click', openSignatureModal);
  els.zoomInBtn.addEventListener('click', () => applyZoom(state.zoom + ZOOM_STEP));
  els.zoomOutBtn.addEventListener('click', () => applyZoom(state.zoom - ZOOM_STEP));
  els.zoomResetBtn.addEventListener('click', () => applyZoom(1));

  // Bookmarks modal
  els.bmCloseBtn.addEventListener('click', () => { els.bookmarksModal.hidden = true; });

  // Signature modal
  els.sigClearBtn.addEventListener('click', clearSignaturePad);
  els.sigCancelBtn.addEventListener('click', () => { els.signModal.hidden = true; });
  els.sigApplyBtn.addEventListener('click', applySignature);

  // List tool modal (Merge / Images)
  els.listToolAddMoreBtn.addEventListener('click', () => {
    if (state.listToolMode === 'merge') els.mergeInput.click();
    else els.imagesInput.click();
  });
  els.listToolCancelBtn.addEventListener('click', () => { els.listToolModal.hidden = true; });
  els.listToolRunBtn.addEventListener('click', runListTool);

  // Split modal
  els.splitCancelBtn.addEventListener('click', () => { els.splitModal.hidden = true; });
  els.splitForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.splitTargetBlob) return;
    const rangeStr = els.splitInputRange.value;
    els.splitModal.hidden = true;
    setBusy(true, 'Extraindo páginas…');
    try {
      const outBytes = await extractPages(state.splitTargetBlob, rangeStr);
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const newName = `${baseNameNoExt(state.splitTargetName || 'documento')}_extraido.pdf`;
      setBusy(false);
      await openPdfBlob(blob, newName);
      showToast('Páginas extraídas! Use Compartilhar para salvar/enviar.');
    } catch (err) {
      setBusy(false);
      showToast(err.message || 'Não foi possível dividir este PDF.');
    }
  });

  // Compress modal
  els.compLightBtn.addEventListener('click', () => runCompress(0.45, 1.15));
  els.compMediumBtn.addEventListener('click', () => runCompress(0.68, 1.45));
  els.compCancelBtn.addEventListener('click', () => { els.compressModal.hidden = true; });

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

  // Backdrop click closes non-blocking modals
  [
    els.jumpModal,
    els.aboutModal,
    els.iosModal,
    els.readerMenuModal,
    els.bookmarksModal,
    els.signModal,
    els.listToolModal,
    els.splitModal,
    els.compressModal,
  ].forEach((modal) => {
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
      [
        els.jumpModal,
        els.aboutModal,
        els.iosModal,
        els.readerMenuModal,
        els.bookmarksModal,
        els.signModal,
        els.listToolModal,
        els.splitModal,
        els.compressModal,
      ].forEach((m) => {
        if (!m.hidden) m.hidden = true;
      });
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !els.readerView.hidden) {
      e.preventDefault();
      toggleSearchBar(true);
    }
  });

  window.addEventListener('pdffree-incoming', () => {
    checkIncomingAndroidPdf();
  });

  setupPinchZoom();
  setupSignaturePad();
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
