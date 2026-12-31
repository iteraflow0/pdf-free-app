// Polyfill minimo para Android System WebView < 119 (exigido pelo pdfjs-dist@6)
if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers() {
    let resolve, reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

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
const DB_VERSION = 2;
const STORE_LEGACY_RECENTS = 'recents';
const STORE_META = 'meta';
const STORE_BLOBS = 'blobs';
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
  compressInput: $('compressInput'),
  mergeInput: $('mergeInput'),
  splitInput: $('splitInput'),
  imagesInput: $('imagesInput'),
  homeView: $('homeView'),
  readerView: $('readerView'),
  readerChromeTop: $('readerChromeTop'),
  dropZone: $('dropZone'),
  pickBtn: $('pickBtn'),
  homeThemeBtn: $('homeThemeBtn'),
  homeThemeIcon: $('homeThemeIcon'),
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
  menuSaveBtn: $('menuSaveBtn'),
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
  // confirm clear modal
  confirmClearModal: $('confirmClearModal'),
  confirmClearCancelBtn: $('confirmClearCancelBtn'),
  confirmClearOkBtn: $('confirmClearOkBtn'),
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

const ALL_DISMISSIBLE_MODALS = [
  els.readerMenuModal,
  els.bookmarksModal,
  els.signModal,
  els.listToolModal,
  els.splitModal,
  els.compressModal,
  els.confirmClearModal,
  els.jumpModal,
  els.aboutModal,
  els.iosModal,
];

// ---------- App State ----------
const state = {
  db: null,
  currentDoc: null, // { id, name, size, totalPages, lastPage, bookmarks, blob }
  pdfDoc: null,
  loadingTask: null,
  zoom: 1,
  baseWidth: 0,
  pageSlots: [],
  pageObserver: null,
  activePageRaf: 0,
  scrollActiveBound: false,
  currentPage: 1,
  openEpoch: 0,
  renderEpoch: 0,
  deferredInstallPrompt: null,
  toastTimer: null,
  passwordResolver: null,
  pageSaveTimer: null,
  pendingSavePayload: null,
  // search
  pageTextCache: new Map(),
  searchHits: [],
  searchIndex: -1,
  searchEpoch: 0,
  searchDebounce: null,
  lastSearchQuery: '',
  // tools
  listToolMode: null,
  listToolFiles: [],
  splitTargetBlob: null,
  splitTargetName: null,
  openCompressAfterLoad: false,
  // signature pad
  sigHasInk: false,
  sigDrawing: false,
};

// ---------- Native Android Bridge ----------
function isNativeAndroid() {
  return Boolean(window.PdfFreeAndroid && typeof window.PdfFreeAndroid.takePendingPdf === 'function');
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Falha ao preparar arquivo.'));
    reader.readAsDataURL(blob);
  });
}

// ---------- Theme ----------
function renderThemeIcon(dark) {
  els.homeThemeIcon.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  if (dark) {
    // Sun icon when dark mode is active
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '12');
    c.setAttribute('cy', '12');
    c.setAttribute('r', '4');
    els.homeThemeIcon.appendChild(c);
    const rays = [
      [12, 2, 12, 4], [12, 20, 12, 22], [4.93, 4.93, 6.34, 6.34],
      [17.66, 17.66, 19.07, 19.07], [2, 12, 4, 12], [20, 12, 22, 12],
      [4.93, 19.07, 6.34, 17.66], [17.66, 6.34, 19.07, 4.93],
    ];
    for (const [x1, y1, x2, y2] of rays) {
      const ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', String(x1));
      ln.setAttribute('y1', String(y1));
      ln.setAttribute('x2', String(x2));
      ln.setAttribute('y2', String(y2));
      els.homeThemeIcon.appendChild(ln);
    }
  } else {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z');
    els.homeThemeIcon.appendChild(p);
  }
}

function applyTheme(dark, persist = true) {
  document.documentElement.classList.toggle('dark', dark);
  els.metaThemeColor.content = dark ? '#1A1A1E' : '#B93224';
  els.homeThemeBtn.setAttribute('aria-pressed', String(dark));
  els.homeThemeBtn.setAttribute('aria-label', dark ? 'Mudar para modo claro' : 'Mudar para modo noturno');
  renderThemeIcon(dark);
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch (_) {}
  }
  if (isNativeAndroid() && typeof window.PdfFreeAndroid.setSystemBarStyle === 'function') {
    try { window.PdfFreeAndroid.setSystemBarStyle(dark); } catch (_) {}
  }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
  const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(dark, false);
}

function toggleTheme() {
  applyTheme(!document.documentElement.classList.contains('dark'), true);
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

function updateReaderHeaderHeight() {
  if (els.readerView.hidden) return;
  const h = els.readerChromeTop.getBoundingClientRect().height;
  if (h > 0) {
    document.documentElement.style.setProperty('--reader-header-h', `${Math.ceil(h)}px`);
  }
}

// ---------- Centralized Modal Closing (cleans retained blobs/state) ----------
function closeModal(modal) {
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (modal === els.signModal) {
    state.sigDrawing = false;
    clearSignaturePad();
  } else if (modal === els.listToolModal) {
    state.listToolFiles = [];
    state.listToolMode = null;
    els.listToolItems.replaceChildren();
  } else if (modal === els.splitModal) {
    state.splitTargetBlob = null;
    state.splitTargetName = null;
  }
}

function closeTopModal() {
  if (!els.passwordModal.hidden) {
    cancelPasswordPrompt();
    return true;
  }
  for (const modal of ALL_DISMISSIBLE_MODALS) {
    if (!modal.hidden) {
      closeModal(modal);
      return true;
    }
  }
  return false;
}

// ---------- IndexedDB v2 (separated meta & blobs to prevent OOM) ----------
function openDb() {
  if (state.db) return Promise.resolve(state.db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      // Migra registros antigos da v1 sem perder favoritos nem blobs
      if (event.oldVersion < 2 && db.objectStoreNames.contains(STORE_LEGACY_RECENTS)) {
        const legacyStore = tx.objectStore(STORE_LEGACY_RECENTS);
        const metaStore = tx.objectStore(STORE_META);
        const blobStore = tx.objectStore(STORE_BLOBS);
        const getAllReq = legacyStore.getAll();
        getAllReq.onsuccess = () => {
          for (const item of getAllReq.result || []) {
            if (!item || !item.id) continue;
            const { blob, ...meta } = item;
            metaStore.put(meta);
            if (blob) blobStore.put({ id: item.id, blob });
          }
          db.deleteObjectStore(STORE_LEGACY_RECENTS);
        };
      }
    };
    req.onsuccess = () => {
      state.db = req.result;
      resolve(state.db);
    };
    req.onerror = () => reject(req.error);
  });
}

async function listRecentsMeta() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).getAll();
    req.onsuccess = () => {
      const items = (req.result || []).sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function getRecentMeta(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function getRecentBlob(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(id);
    req.onsuccess = () => resolve(req.result ? req.result.blob : null);
    req.onerror = () => reject(req.error);
  });
}

async function saveRecentFull(meta, blob) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    if (blob) tx.objectStore(STORE_BLOBS).put({ id: meta.id, blob });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Armazenamento cheio ou operação cancelada.'));
  });
  await pruneRecents();
}

async function updateRecentMetaOnly(id, patch) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      if (getReq.result) {
        store.put({ ...getReq.result, ...patch });
      }
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Armazenamento cheio ou operação cancelada.'));
  });
}

async function pruneRecents() {
  const items = await listRecentsMeta();
  if (items.length <= MAX_RECENTS) return;
  const db = await openDb();
  const toDelete = items.slice(MAX_RECENTS);
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    const mStore = tx.objectStore(STORE_META);
    const bStore = tx.objectStore(STORE_BLOBS);
    for (const item of toDelete) {
      mStore.delete(item.id);
      bStore.delete(item.id);
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });
}

async function removeRecent(id) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });
}

async function clearAllRecents() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });
}

// ---------- Naming & ID Hashing ----------
function sanitizeFileName(raw) {
  let clean = String(raw || 'documento.pdf');
  try { clean = decodeURIComponent(clean); } catch (_) {}
  clean = clean.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  if (!clean) clean = 'documento.pdf';
  if (clean.toLowerCase().endsWith('.pdf')) clean = clean.slice(0, -4);
  if (clean.length > 96) clean = clean.slice(0, 96).trim();
  return (clean || 'documento') + '.pdf';
}

function appendSuffixOnce(name, suffix) {
  const base = sanitizeFileName(name).replace(/\.pdf$/i, '');
  const clean = base.replace(new RegExp(`${suffix}$`, 'i'), '');
  return `${clean}${suffix}.pdf`;
}

async function makeDocId(name, blob) {
  const safe = sanitizeFileName(name);
  try {
    if (window.crypto && window.crypto.subtle) {
      // Hash rapido de amostra (inicio + meio + fim) + tamanho
      const size = blob.size;
      const head = await blob.slice(0, 65536).arrayBuffer();
      const tail = size > 65536 ? await blob.slice(Math.max(0, size - 65536)).arrayBuffer() : new ArrayBuffer(0);
      const combo = new Uint8Array(head.byteLength + tail.byteLength);
      combo.set(new Uint8Array(head), 0);
      combo.set(new Uint8Array(tail), head.byteLength);
      const digest = await window.crypto.subtle.digest('SHA-256', combo);
      const hex = Array.from(new Uint8Array(digest).slice(0, 8))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${safe}__${size}__${hex}`;
    }
  } catch (_) {}
  return `${safe}__${blob.size}`;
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
    items = await listRecentsMeta();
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
    openBtn.addEventListener('click', async () => {
      try {
        const blob = await getRecentBlob(item.id);
        if (!blob) {
          showToast('Arquivo não encontrado no aparelho.');
          await removeRecent(item.id);
          await renderRecents();
          return;
        }
        await openPdfBlob(blob, item.name, { existingId: item.id, startPage: item.lastPage || 1 });
      } catch (_) {
        showToast('Erro ao abrir este PDF recente.');
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn small recent-remove';
    delBtn.setAttribute('aria-label', `Remover ${item.name} dos recentes`);
    delBtn.title = 'Remover';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', async () => {
      try {
        await removeRecent(item.id);
        await renderRecents();
      } catch (_) {
        showToast('Erro ao remover item.');
      }
    });

    li.append(openBtn, delBtn);
    els.recentsList.appendChild(li);
  }
}

// ---------- PDF Validation & Opening ----------
const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_NATIVE_EXPORT_BYTES = 50 * 1024 * 1024; // ~50 MB (base64 bridge limit)

async function looksLikePdf(blob) {
  if (!blob || typeof blob.slice !== 'function' || blob.size < 5) return false;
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

function cancelPasswordPrompt() {
  els.passwordModal.hidden = true;
  if (state.passwordResolver) {
    const r = state.passwordResolver;
    state.passwordResolver = null;
    r(null);
  }
}

function flushPendingPageSave() {
  clearTimeout(state.pageSaveTimer);
  state.pageSaveTimer = null;
  const payload = state.pendingSavePayload;
  state.pendingSavePayload = null;
  if (payload) {
    // Nunca regrava bookmarks aqui para nao sobrescrever alteracoes recentes (corrida M01)
    updateRecentMetaOnly(payload.id, {
      lastPage: payload.lastPage,
      lastOpenedAt: payload.lastOpenedAt,
    }).catch(() => {});
  }
}

function destroyCurrentPdf() {
  flushPendingPageSave();
  cancelPasswordPrompt();
  // Fecha e limpa qualquer modal vinculado ao documento anterior (A01)
  closeModal(els.signModal);
  clearSignaturePad();
  closeModal(els.readerMenuModal);
  closeModal(els.bookmarksModal);
  closeModal(els.splitModal);
  closeModal(els.compressModal);
  closeModal(els.jumpModal);

  state.renderEpoch += 1;
  state.searchEpoch += 1;
  state.lastSearchQuery = '';
  clearTimeout(state.searchDebounce);
  if (state.activePageRaf) {
    cancelAnimationFrame(state.activePageRaf);
    state.activePageRaf = 0;
  }
  state.pageTextCache.clear();
  state.searchHits = [];
  state.searchIndex = -1;
  els.searchBar.hidden = true;
  els.searchInput.value = '';
  els.searchCount.textContent = '0/0';
  els.pagesContainer.style.transform = '';
  els.pagesContainer.style.transformOrigin = '';

  if (state.loadingTask) {
    try { state.loadingTask.destroy(); } catch (_) {}
    state.loadingTask = null;
  }
  if (state.pageObserver) {
    state.pageObserver.disconnect();
    state.pageObserver = null;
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

async function openPdfBlob(blob, rawName, options = {}) {
  const { existingId = null, startPage = 1, seedBookmarks = null, openCompress = false } = options;
  const myEpoch = ++state.openEpoch;
  const name = sanitizeFileName(rawName);

  if (!blob || blob.size > MAX_PDF_BYTES) {
    if (myEpoch === state.openEpoch) showToast('PDF excede o limite de 100 MB.');
    return false;
  }
  if (!(await looksLikePdf(blob))) {
    if (myEpoch === state.openEpoch) showToast('Este arquivo não é um PDF válido.');
    return false;
  }
  if (myEpoch !== state.openEpoch) return false;

  destroyCurrentPdf();

  const id = existingId || (await makeDocId(name, blob));
  if (myEpoch !== state.openEpoch) return false;

  let resumePage = startPage;
  let bookmarks = Array.isArray(seedBookmarks) ? [...seedBookmarks] : [];
  try {
    const prev = await getRecentMeta(id);
    if (prev) {
      if (!existingId && startPage === 1 && prev.lastPage) resumePage = prev.lastPage;
      if (!seedBookmarks && Array.isArray(prev.bookmarks)) bookmarks = [...prev.bookmarks];
    }
  } catch (_) {}
  if (myEpoch !== state.openEpoch) return false;

  state.currentDoc = { id, name, size: blob.size, blob, totalPages: 0, lastPage: resumePage, bookmarks };
  state.zoom = 1;
  state.currentPage = resumePage;

  document.body.classList.add('in-reader');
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
  updateReaderHeaderHeight();

  try {
    const buffer = await blob.arrayBuffer();
    if (myEpoch !== state.openEpoch) return false;

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: '/vendor/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
      wasmUrl: '/vendor/pdfjs/wasm/',
    });
    state.loadingTask = loadingTask;

    loadingTask.onPassword = async (updatePassword, reason) => {
      const pw = await askPassword(reason);
      if (myEpoch !== state.openEpoch) {
        try { loadingTask.destroy(); } catch (_) {}
        return;
      }
      if (pw === null) {
        try { loadingTask.destroy(); } catch (_) {}
        closeReader();
        return;
      }
      updatePassword(pw);
    };

    const pdfDoc = await loadingTask.promise;
    if (myEpoch !== state.openEpoch) {
      try { pdfDoc.destroy(); } catch (_) {}
      return false;
    }

    state.loadingTask = null;
    state.pdfDoc = pdfDoc;
    state.currentDoc.totalPages = pdfDoc.numPages;
    state.currentPage = Math.max(1, Math.min(resumePage, pdfDoc.numPages));
    state.currentDoc.lastPage = state.currentPage;
    // Garante que favoritos herdados fiquem dentro do numero de paginas do novo PDF
    state.currentDoc.bookmarks = state.currentDoc.bookmarks.filter((p) => p >= 1 && p <= pdfDoc.numPages);

    els.readerSub.textContent = `${pdfDoc.numPages} pág. · ${formatBytes(blob.size)}`;
    await buildPageSlots();
    if (myEpoch !== state.openEpoch) return false;

    els.readerLoader.hidden = true;
    updatePageIndicator(state.currentPage);
    updateBookmarkUi();
    updateReaderHeaderHeight();

    try {
      await saveRecentFull(
        {
          id,
          name,
          size: blob.size,
          totalPages: pdfDoc.numPages,
          lastPage: state.currentPage,
          bookmarks: state.currentDoc.bookmarks,
          lastOpenedAt: Date.now(),
        },
        blob
      );
    } catch (_) {
      showToast('PDF aberto, mas sem espaço para salvar nos recentes.');
    }

    if (state.currentPage > 1) {
      requestAnimationFrame(() => scrollToPage(state.currentPage, 'auto'));
    }

    if (openCompress) {
      els.compressModal.hidden = false;
    }
    return true;
  } catch (err) {
    if (myEpoch !== state.openEpoch || !state.currentDoc || els.readerView.hidden) {
      return false;
    }
    console.error('Erro ao abrir PDF:', err);
    closeReader();
    showToast('Não foi possível abrir este PDF. O arquivo pode estar corrompido.');
    return false;
  }
}

function computeBaseWidth() {
  const scrollWidth = els.readerScroll.clientWidth || window.innerWidth;
  return Math.max(260, Math.min(scrollWidth - 20, 920));
}

async function buildPageSlots() {
  const epoch = ++state.renderEpoch;
  if (state.pageObserver) state.pageObserver.disconnect();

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
  ensureNearPagesRendered(state.currentPage);
  applySearchHighlightClasses();
}

function getKeepRadius() {
  return state.zoom >= 2.0 ? 2 : 4;
}

function pruneFarPageSlots(activePage) {
  const keepRadius = getKeepRadius();
  for (const slot of state.pageSlots) {
    if ((slot.rendered || slot.renderTask || slot.renderRequested) && Math.abs(slot.pageNum - activePage) > keepRadius) {
      releasePageSlot(slot);
    }
  }
}

function ensureNearPagesRendered(activePage) {
  const renderRadius = state.zoom >= 2.0 ? 1 : 2;
  for (const slot of state.pageSlots) {
    if (!slot.rendered && !slot.renderTask && Math.abs(slot.pageNum - activePage) <= renderRadius) {
      renderPageSlot(slot, state.renderEpoch);
    }
  }
}

function updateActivePageFromScroll() {
  if (!state.pdfDoc || state.pageSlots.length === 0) return;
  const scrollRect = els.readerScroll.getBoundingClientRect();
  const headerH = els.readerChromeTop.getBoundingClientRect().height || 0;
  const viewTop = scrollRect.top + headerH;
  const viewBottom = scrollRect.bottom;
  const viewCenter = (viewTop + viewBottom) / 2;

  let bestPage = state.currentPage;
  let bestScore = -1;
  let bestCenterDist = Infinity;

  for (const slot of state.pageSlots) {
    const r = slot.el.getBoundingClientRect();
    const visiblePx = Math.max(0, Math.min(r.bottom, viewBottom) - Math.max(r.top, viewTop));
    if (visiblePx <= 0) continue;
    const centerDist = Math.abs((r.top + r.bottom) / 2 - viewCenter);
    if (visiblePx > bestScore + 1 || (Math.abs(visiblePx - bestScore) <= 1 && centerDist < bestCenterDist)) {
      bestScore = visiblePx;
      bestCenterDist = centerDist;
      bestPage = slot.pageNum;
    }
  }

  if (bestPage !== state.currentPage) {
    state.currentPage = bestPage;
    updatePageIndicator(bestPage);
    updateBookmarkUi();
    scheduleSaveLastPage(bestPage);
    pruneFarPageSlots(bestPage);
  }
  ensureNearPagesRendered(bestPage);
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
        } else if (slot.rendered || slot.renderTask) {
          releasePageSlot(slot);
        }
      }
      pruneFarPageSlots(state.currentPage);
    },
    { root: els.readerScroll, rootMargin: '900px 0px' }
  );

  for (const slot of state.pageSlots) {
    state.pageObserver.observe(slot.el);
  }

  if (!state.scrollActiveBound) {
    state.scrollActiveBound = true;
    els.readerScroll.addEventListener(
      'scroll',
      () => {
        if (state.activePageRaf) return;
        state.activePageRaf = requestAnimationFrame(() => {
          state.activePageRaf = 0;
          updateActivePageFromScroll();
        });
      },
      { passive: true }
    );
  }
}

async function renderPageSlot(slot, epoch) {
  if (slot.rendered || slot.renderTask || slot.renderRequested || !state.pdfDoc || epoch !== state.renderEpoch) return;
  if (Math.abs(slot.pageNum - state.currentPage) > getKeepRadius()) return;
  slot.renderRequested = true;
  let page = null;
  let canvas = null;
  try {
    page = await state.pdfDoc.getPage(slot.pageNum);
    if (epoch !== state.renderEpoch || !slot.renderRequested || Math.abs(slot.pageNum - state.currentPage) > getKeepRadius()) {
      slot.renderRequested = false;
      return;
    }

    const unscaled = page.getViewport({ scale: 1 });
    slot.aspect = unscaled.height / unscaled.width;
    const cssW = Math.round(state.baseWidth * state.zoom);
    const cssH = Math.round(cssW * slot.aspect);
    slot.el.style.width = `${cssW}px`;
    slot.el.style.height = `${cssH}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, state.zoom > 1.8 ? 1.5 : 2);
    const scale = (cssW / unscaled.width) * dpr;
    const vp = page.getViewport({ scale });

    canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d', { alpha: false });

    const renderTask = page.render({ canvasContext: ctx, viewport: vp });
    slot.renderTask = renderTask;
    await renderTask.promise;

    if (epoch !== state.renderEpoch || !slot.renderRequested || Math.abs(slot.pageNum - state.currentPage) > getKeepRadius()) {
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
      slot.renderTask = null;
      slot.renderRequested = false;
      return;
    }

    slot.el.replaceChildren(canvas);
    slot.canvas = canvas;
    canvas = null;
    slot.rendered = true;
    slot.renderTask = null;
    slot.renderRequested = false;
    pruneFarPageSlots(state.currentPage);
  } catch (err) {
    slot.renderTask = null;
    slot.renderRequested = false;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (err && err.name !== 'RenderingCancelledException') {
      console.error('Erro ao renderizar página', slot.pageNum, err);
    }
  } finally {
    if (page) {
      try { page.cleanup(); } catch (_) {}
    }
  }
}

function releasePageSlot(slot) {
  slot.renderRequested = false;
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
  const snapshot = {
    id: state.currentDoc.id,
    lastPage: pageNum,
    lastOpenedAt: Date.now(),
  };
  state.currentDoc.lastPage = pageNum;
  state.pendingSavePayload = snapshot;
  clearTimeout(state.pageSaveTimer);
  state.pageSaveTimer = setTimeout(() => {
    flushPendingPageSave();
  }, 450);
}

function scrollToPage(pageNum, behavior = 'smooth') {
  const slot = state.pageSlots[pageNum - 1];
  if (!slot) return;
  const headerH = els.readerChromeTop.getBoundingClientRect().height || 60;
  els.readerScroll.scrollTo({
    top: Math.max(0, slot.el.offsetTop - headerH - 8),
    left: state.zoom <= 1 ? 0 : els.readerScroll.scrollLeft,
    behavior,
  });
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
  if (state.pageObserver) state.pageObserver.disconnect();

  const cssW = Math.round(state.baseWidth * state.zoom);
  for (const slot of state.pageSlots) {
    releasePageSlot(slot);
    slot.el.style.width = `${cssW}px`;
    slot.el.style.height = `${Math.round(cssW * slot.aspect)}px`;
  }

  // Posiciona scroll ANTES de religar observers usando ancora por pagina (zero erro do gap fixo)
  if (scrollTarget && scrollTarget.anchorPageNum) {
    const anchorSlot = state.pageSlots[scrollTarget.anchorPageNum - 1];
    if (anchorSlot && anchorSlot.el) {
      const targetLeft = anchorSlot.el.offsetLeft + scrollTarget.anchorRelX * anchorSlot.el.offsetWidth - scrollTarget.midRelX;
      const targetTop = anchorSlot.el.offsetTop + scrollTarget.anchorRelY * anchorSlot.el.offsetHeight - scrollTarget.midRelY;
      els.readerScroll.scrollTo({
        left: Math.max(0, targetLeft),
        top: Math.max(0, targetTop),
        behavior: 'auto',
      });
    }
  } else if (scrollTarget) {
    els.readerScroll.scrollTo({
      left: Math.max(0, scrollTarget.scrollLeft),
      top: Math.max(0, scrollTarget.scrollTop),
      behavior: 'auto',
    });
  } else {
    els.readerScroll.scrollLeft = 0;
    const slot = state.pageSlots[keepPage - 1];
    if (slot) {
      const headerH = els.readerChromeTop.getBoundingClientRect().height || 60;
      els.readerScroll.scrollTop = Math.max(0, slot.el.offsetTop - headerH - 8);
    }
  }
  attachObservers(epoch);
  updateActivePageFromScroll();
  ensureNearPagesRendered(state.currentPage);
}

function closeReader() {
  state.openEpoch += 1;
  destroyCurrentPdf();
  state.currentDoc = null;
  document.body.classList.remove('in-reader');
  els.readerView.hidden = true;
  els.homeView.hidden = false;
  for (const m of ALL_DISMISSIBLE_MODALS) {
    closeModal(m);
  }
  renderRecents();
}

// ---------- Search Inside PDF (accent-insensitive) ----------
function normalizeForSearch(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function toggleSearchBar(forceOpen = null) {
  const open = forceOpen === null ? els.searchBar.hidden : forceOpen;
  els.searchBar.hidden = !open;
  els.readerView.classList.remove('bars-hidden');
  updateReaderHeaderHeight();
  if (open) {
    setTimeout(() => els.searchInput.focus(), 40);
  } else {
    state.searchEpoch += 1;
    clearTimeout(state.searchDebounce);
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
  const raw = String(query || '').trim();
  const q = normalizeForSearch(raw);
  state.lastSearchQuery = q;
  state.searchHits = [];
  state.searchIndex = -1;
  applySearchHighlightClasses();

  if (!q || !state.pdfDoc) {
    els.searchCount.textContent = '0/0';
    return;
  }

  els.searchCount.textContent = '…';
  try {
    const hits = [];
    for (let i = 1; i <= state.pdfDoc.numPages; i++) {
      if (epoch !== state.searchEpoch) return;
      let text = state.pageTextCache.get(i);
      if (text === undefined) {
        const page = await state.pdfDoc.getPage(i);
        try {
          const tc = await page.getTextContent();
          text = normalizeForSearch(tc.items.map((it) => it.str || '').join(' '));
          state.pageTextCache.set(i, text);
        } finally {
          try { page.cleanup(); } catch (_) {}
        }
      }
      if (text.includes(q)) hits.push(i);
    }

    if (epoch !== state.searchEpoch) return;
    state.searchHits = hits;
    applySearchHighlightClasses();

    if (hits.length === 0) {
      els.searchCount.textContent = '0/0';
      showToast(`"${raw}" não encontrado neste PDF.`);
      return;
    }

    state.searchIndex = 0;
    els.searchCount.textContent = `1/${hits.length}`;
    scrollToPage(hits[0]);
  } catch (err) {
    if (epoch !== state.searchEpoch) return;
    console.error('Erro na busca:', err);
    els.searchCount.textContent = '0/0';
    showToast('Não foi possível buscar texto neste PDF.');
  }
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
  const added = idx < 0;
  if (added) {
    list.push(state.currentPage);
    list.sort((a, b) => a - b);
  } else {
    list.splice(idx, 1);
  }
  state.currentDoc.bookmarks = list;
  updateBookmarkUi();
  try {
    await updateRecentMetaOnly(state.currentDoc.id, { bookmarks: list });
    showToast(added ? `Página ${state.currentPage} salva nos favoritos.` : `Página ${state.currentPage} removida dos favoritos.`);
  } catch (_) {
    showToast('Não foi possível salvar o favorito.');
  }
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
        closeModal(els.bookmarksModal);
        scrollToPage(pg);
      });
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'icon-btn small';
      rmBtn.textContent = '×';
      rmBtn.setAttribute('aria-label', `Remover favorito página ${pg}`);
      rmBtn.addEventListener('click', async () => {
        if (!state.currentDoc) return;
        state.currentDoc.bookmarks = state.currentDoc.bookmarks.filter((p) => p !== pg);
        updateBookmarkUi();
        try {
          await updateRecentMetaOnly(state.currentDoc.id, { bookmarks: state.currentDoc.bookmarks });
        } catch (_) {
          showToast('Erro ao remover favorito.');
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
  ctx.fillStyle = '#111827';

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    state.sigDrawing = true;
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
    state.sigHasInk = true;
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
  state.sigDrawing = false;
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
  const position = els.sigPosSelect.value;
  const sigDataUrl = els.sigCanvas.toDataURL('image/png');
  const origBlob = state.currentDoc.blob;
  const origName = state.currentDoc.name;
  const origPage = state.currentPage;
  const origBookmarks = [...(state.currentDoc.bookmarks || [])];
  const myOpenEpoch = state.openEpoch;

  closeModal(els.signModal);
  setBusy(true, 'Aplicando assinatura no PDF…');
  try {
    const signedBytes = await stampSignatureOnPdf(origBlob, origPage, sigDataUrl, { position, normW: 0.30 });
    if (myOpenEpoch !== state.openEpoch) {
      setBusy(false);
      return;
    }
    const signedBlob = new Blob([signedBytes], { type: 'application/pdf' });
    const newName = appendSuffixOnce(origName, '_assinado');
    setBusy(false);
    const opened = await openPdfBlob(signedBlob, newName, {
      startPage: origPage,
      seedBookmarks: origBookmarks,
    });
    if (opened) {
      showToast('PDF assinado! Abra o menu ⋮ para Compartilhar ou Salvar.');
    }
  } catch (err) {
    setBusy(false);
    console.error(err);
    showToast(err.message || 'Não foi possível assinar este PDF.');
  }
}

// ---------- Home PDF Tools ----------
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
    up.setAttribute('aria-label', `Mover ${file.name} para cima`);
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
    down.setAttribute('aria-label', `Mover ${file.name} para baixo`);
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
    rm.setAttribute('aria-label', `Remover ${file.name}`);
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
  const files = [...state.listToolFiles];
  const myOpenEpoch = state.openEpoch;
  closeModal(els.listToolModal);
  setBusy(true, isMerge ? 'Juntando PDFs…' : 'Convertendo fotos em PDF…');
  try {
    const outBytes = isMerge ? await mergePdfs(files) : await imagesToPdf(files);
    if (myOpenEpoch !== state.openEpoch) {
      setBusy(false);
      return;
    }
    const blob = new Blob([outBytes], { type: 'application/pdf' });
    const outName = isMerge ? `PDF_Unido_${Date.now()}.pdf` : `Fotos_${Date.now()}.pdf`;
    setBusy(false);
    const opened = await openPdfBlob(blob, outName);
    if (opened) {
      showToast(`${isMerge ? 'PDFs unidos' : 'Fotos convertidas'} (${formatBytes(blob.size)})!`);
    }
  } catch (err) {
    setBusy(false);
    showToast(err.message || 'Falha ao gerar o PDF.');
  }
}

async function openSplitModal(blob, name, totalPages = null) {
  if (!blob || blob.size > MAX_PDF_BYTES) {
    showToast('PDF excede o limite de 100 MB.');
    return;
  }
  if (!(await looksLikePdf(blob))) {
    showToast('Este arquivo não é um PDF válido.');
    return;
  }
  state.splitTargetBlob = blob;
  state.splitTargetName = name;
  els.splitDesc.textContent = totalPages
    ? `Este PDF tem ${totalPages} páginas. Informe quais extrair (ex.: 1-${Math.min(2, totalPages)}, ${totalPages}).`
    : 'Informe as páginas ou intervalos (ex.: 1-3, 5).';
  els.splitInputRange.value = totalPages && totalPages >= 2 ? '1-2' : '1';
  els.splitModal.hidden = false;
  setTimeout(() => els.splitInputRange.select(), 40);
}

async function runCompress(quality, scale) {
  if (!state.pdfDoc || !state.currentDoc) return;
  els.compressModal.hidden = true;
  const origSize = state.currentDoc.size;
  const origName = state.currentDoc.name;
  const origPage = state.currentPage;
  const origBookmarks = [...(state.currentDoc.bookmarks || [])];
  const myOpenEpoch = state.openEpoch;
  setBusy(true, 'Comprimindo páginas…');
  try {
    const bytes = await compressPdfFromDoc(state.pdfDoc, {
      quality,
      scale,
      onProgress: (cur, tot) => {
        els.busyText.textContent = `Comprimindo página ${cur} de ${tot}…`;
      },
    });
    if (myOpenEpoch !== state.openEpoch) {
      setBusy(false);
      return;
    }
    const newBlob = new Blob([bytes], { type: 'application/pdf' });
    const newName = appendSuffixOnce(origName, '_comprimido');
    setBusy(false);
    const opened = await openPdfBlob(newBlob, newName, {
      startPage: origPage,
      seedBookmarks: origBookmarks,
    });
    if (opened) {
      const pct = origSize > 0 ? Math.round((1 - newBlob.size / origSize) * 100) : 0;
      const msg =
        pct > 0
          ? `Comprimido: ${formatBytes(origSize)} → ${formatBytes(newBlob.size)} (-${pct}%)`
          : `Gerado: ${formatBytes(newBlob.size)} (este PDF já era bem leve)`;
      showToast(msg, 4600);
    }
  } catch (err) {
    setBusy(false);
    console.error(err);
    showToast('Erro ao comprimir este PDF.');
  }
}

// ---------- Share / Save (Native Android FileProvider + MediaStore + Web fallback) ----------
async function shareCurrentPdf() {
  if (!state.currentDoc || !state.currentDoc.blob) return;
  const { name, blob } = state.currentDoc;

  if (isNativeAndroid() && typeof window.PdfFreeAndroid.sharePdfBase64 === 'function') {
    if (blob.size > MAX_NATIVE_EXPORT_BYTES) {
      showToast('PDF muito grande para compartilhar diretamente (limite 50 MB).');
      return;
    }
    setBusy(true, 'Abrindo menu de compartilhamento…');
    try {
      const b64 = await blobToBase64(blob);
      window.PdfFreeAndroid.sharePdfBase64(name, b64);
    } catch (err) {
      showToast(err.message || 'Não foi possível compartilhar este PDF.');
    } finally {
      setBusy(false);
    }
    return;
  }

  try {
    const file = new File([blob], name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  await saveCurrentPdf();
}

async function saveCurrentPdf() {
  if (!state.currentDoc || !state.currentDoc.blob) return;
  const { name, blob } = state.currentDoc;

  if (isNativeAndroid() && typeof window.PdfFreeAndroid.savePdfToDownloads === 'function') {
    if (blob.size > MAX_NATIVE_EXPORT_BYTES) {
      showToast('PDF muito grande para salvar por esta rota (limite 50 MB).');
      return;
    }
    setBusy(true, 'Salvando em Downloads…');
    try {
      const b64 = await blobToBase64(blob);
      window.PdfFreeAndroid.savePdfToDownloads(name, b64);
    } catch (err) {
      showToast(err.message || 'Não foi possível salvar este PDF.');
    } finally {
      setBusy(false);
    }
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  showToast('PDF baixado no aparelho.');
}

// ---------- Shared Target Handler (Android Chrome PWA) ----------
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

  if (!key.startsWith('/__shared__/')) {
    showToast('Arquivo compartilhado inválido.');
    return;
  }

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

// ---------- Native Android Incoming PDF ----------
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

// ---------- Pinch Zoom (FIXED: no double-counted scroll + zero jump) ----------
function setupPinchZoom() {
  let active = false;
  let startDist = 0;
  let startZoom = 1;
  let pendingZoom = 1;
  let originX = 0;
  let originY = 0;
  let midRelX = 0;
  let midRelY = 0;

  function clampZoom(z) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z * 100) / 100));
  }

  function twoFingerDist(touches) {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  }

  let anchorPageNum = 0;
  let anchorRelX = 0.5;
  let anchorRelY = 0;

  function findAnchorSlot(midX, midY) {
    let best = null;
    let bestDist = Infinity;
    for (const slot of state.pageSlots) {
      const r = slot.el.getBoundingClientRect();
      if (midY >= r.top && midY <= r.bottom) return { slot, rect: r };
      const d = Math.min(Math.abs(midY - r.top), Math.abs(midY - r.bottom));
      if (d < bestDist) {
        bestDist = d;
        best = { slot, rect: r };
      }
    }
    return best;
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

        const containerRect = els.pagesContainer.getBoundingClientRect();
        const scrollRect = els.readerScroll.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;

        originX = Math.max(0, midX - containerRect.left);
        originY = Math.max(0, midY - containerRect.top);
        midRelX = midX - scrollRect.left;
        midRelY = midY - scrollRect.top;

        // Ancora exata na pagina sob os dedos (ignora o gap fixo de 12px entre paginas)
        const anchor = findAnchorSlot(midX, midY);
        if (anchor && anchor.rect.width > 0 && anchor.rect.height > 0) {
          anchorPageNum = anchor.slot.pageNum;
          anchorRelX = (midX - anchor.rect.left) / anchor.rect.width;
          anchorRelY = (midY - anchor.rect.top) / anchor.rect.height;
        } else {
          anchorPageNum = 0;
        }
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
      const dampedRatio = Math.pow(dist / startDist, 0.9);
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
      if (anchorPageNum > 0) {
        applyZoom(finalZoom, { anchorPageNum, anchorRelX, anchorRelY, midRelX, midRelY });
      } else {
        const ratio = finalZoom / prevZoom;
        applyZoom(finalZoom, {
          scrollLeft: Math.max(0, originX * ratio - midRelX),
          scrollTop: Math.max(0, originY * ratio - midRelY),
        });
      }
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

  // Dedicated compress input (never leaves stuck flag on cancel)
  els.toolCompressBtn.addEventListener('click', () => els.compressInput.click());
  els.compressInput.addEventListener('change', async () => {
    const file = els.compressInput.files && els.compressInput.files[0];
    els.compressInput.value = '';
    if (file) await openPdfBlob(file, file.name, { openCompress: true });
  });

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
  els.splitInput.addEventListener('change', async () => {
    const file = els.splitInput.files && els.splitInput.files[0];
    els.splitInput.value = '';
    if (file) await openSplitModal(file, file.name);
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
  els.aboutCloseBtn.addEventListener('click', () => closeModal(els.aboutModal));
  els.iosCloseBtn.addEventListener('click', () => closeModal(els.iosModal));

  els.installBtn.addEventListener('click', async () => {
    if (isIos()) {
      els.iosModal.hidden = false;
      return;
    }
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    if (choice && choice.outcome !== 'accepted') {
      els.installBanner.hidden = true;
    }
  });

  // Clear recents with confirmation modal
  els.clearRecentsBtn.addEventListener('click', () => { els.confirmClearModal.hidden = false; });
  els.confirmClearCancelBtn.addEventListener('click', () => closeModal(els.confirmClearModal));
  els.confirmClearOkBtn.addEventListener('click', async () => {
    closeModal(els.confirmClearModal);
    try {
      await clearAllRecents();
      if (isNativeAndroid() && typeof window.PdfFreeAndroid.clearTempCaches === 'function') {
        try { window.PdfFreeAndroid.clearTempCaches(); } catch (_) {}
      }
      await renderRecents();
      showToast('Histórico limpo.');
    } catch (_) {
      showToast('Erro ao limpar histórico.');
    }
  });

  // Reader header controls
  els.backBtn.addEventListener('click', closeReader);
  els.searchToggleBtn.addEventListener('click', () => toggleSearchBar());
  els.searchCloseBtn.addEventListener('click', () => toggleSearchBar(false));
  els.searchPrevBtn.addEventListener('click', () => stepSearch(-1));
  els.searchNextBtn.addEventListener('click', () => stepSearch(1));
  els.searchInput.addEventListener('input', () => {
    clearTimeout(state.searchDebounce);
    state.searchDebounce = setTimeout(() => runSearch(els.searchInput.value), 250);
  });
  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(state.searchDebounce);
      const currentQ = normalizeForSearch(String(els.searchInput.value || '').trim());
      if (currentQ === state.lastSearchQuery && state.searchHits.length > 0) stepSearch(1);
      else runSearch(els.searchInput.value);
    }
  });

  els.bookmarkBtn.addEventListener('click', toggleBookmarkCurrent);
  els.readerMoreBtn.addEventListener('click', () => {
    updateBookmarkUi();
    els.readerMenuModal.hidden = false;
  });
  els.readerMenuCloseBtn.addEventListener('click', () => closeModal(els.readerMenuModal));
  els.menuThemeBtn.addEventListener('click', () => { toggleTheme(); closeModal(els.readerMenuModal); });
  els.menuBookmarksBtn.addEventListener('click', () => { closeModal(els.readerMenuModal); openBookmarksModal(); });
  els.menuSignBtn.addEventListener('click', () => { closeModal(els.readerMenuModal); openSignatureModal(); });
  els.menuSplitBtn.addEventListener('click', async () => {
    closeModal(els.readerMenuModal);
    if (state.currentDoc) await openSplitModal(state.currentDoc.blob, state.currentDoc.name, state.currentDoc.totalPages);
  });
  els.menuCompressBtn.addEventListener('click', () => {
    closeModal(els.readerMenuModal);
    els.compressModal.hidden = false;
  });
  els.menuShareBtn.addEventListener('click', () => {
    closeModal(els.readerMenuModal);
    shareCurrentPdf();
  });
  els.menuSaveBtn.addEventListener('click', () => {
    closeModal(els.readerMenuModal);
    saveCurrentPdf();
  });

  // Bottom controls
  els.signQuickBtn.addEventListener('click', openSignatureModal);
  els.zoomInBtn.addEventListener('click', () => applyZoom(state.zoom + ZOOM_STEP));
  els.zoomOutBtn.addEventListener('click', () => applyZoom(state.zoom - ZOOM_STEP));
  els.zoomResetBtn.addEventListener('click', () => applyZoom(1));

  // Bookmarks modal
  els.bmCloseBtn.addEventListener('click', () => closeModal(els.bookmarksModal));

  // Signature modal
  els.sigClearBtn.addEventListener('click', clearSignaturePad);
  els.sigCancelBtn.addEventListener('click', () => closeModal(els.signModal));
  els.sigApplyBtn.addEventListener('click', applySignature);

  // List tool modal (Merge / Images)
  els.listToolAddMoreBtn.addEventListener('click', () => {
    if (state.listToolMode === 'merge') els.mergeInput.click();
    else els.imagesInput.click();
  });
  els.listToolCancelBtn.addEventListener('click', () => closeModal(els.listToolModal));
  els.listToolRunBtn.addEventListener('click', runListTool);

  // Split modal (only closes after successful extraction)
  els.splitCancelBtn.addEventListener('click', () => closeModal(els.splitModal));
  els.splitForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.splitTargetBlob) return;
    const rangeStr = els.splitInputRange.value;
    const targetBlob = state.splitTargetBlob;
    const targetName = state.splitTargetName;
    const myOpenEpoch = state.openEpoch;
    setBusy(true, 'Extraindo páginas…');
    try {
      const outBytes = await extractPages(targetBlob, rangeStr);
      if (myOpenEpoch !== state.openEpoch) {
        setBusy(false);
        return;
      }
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const newName = appendSuffixOnce(targetName || 'documento.pdf', '_extraido');
      setBusy(false);
      closeModal(els.splitModal);
      const opened = await openPdfBlob(blob, newName);
      if (opened) {
        showToast('Páginas extraídas! Abra ⋮ para Compartilhar ou Salvar.');
      }
    } catch (err) {
      setBusy(false);
      showToast(err.message || 'Não foi possível dividir este PDF.');
    }
  });

  // Compress modal
  els.compLightBtn.addEventListener('click', () => runCompress(0.45, 1.15));
  els.compMediumBtn.addEventListener('click', () => runCompress(0.68, 1.45));
  els.compCancelBtn.addEventListener('click', () => closeModal(els.compressModal));

  // Single-tap toggle bars (tracks active pointers so pinch never hides bars)
  const activePointers = new Set();
  let tapStart = null;
  els.readerScroll.addEventListener('pointerdown', (e) => {
    activePointers.add(e.pointerId);
    if (activePointers.size === 1) {
      tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now() };
    } else {
      tapStart = null;
    }
  });
  els.readerScroll.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (!tapStart || tapStart.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
    const dt = Date.now() - tapStart.t;
    tapStart = null;
    if (activePointers.size === 0 && moved < 10 && dt < 280) {
      els.readerView.classList.toggle('bars-hidden');
    }
  });
  els.readerScroll.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    tapStart = null;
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
  els.jumpCancelBtn.addEventListener('click', () => closeModal(els.jumpModal));
  els.jumpForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const num = Number(els.jumpInput.value);
    if (!state.pdfDoc || !Number.isInteger(num) || num < 1 || num > state.pdfDoc.numPages) {
      showToast(`Digite um número entre 1 e ${state.pdfDoc ? state.pdfDoc.numPages : 1}.`);
      return;
    }
    closeModal(els.jumpModal);
    scrollToPage(num);
  });

  // Password modal
  els.pwCancelBtn.addEventListener('click', cancelPasswordPrompt);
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

  // Backdrop click closes dismissible modals
  for (const modal of ALL_DISMISSIBLE_MODALS) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(modal);
    });
  }

  // Dynamic header height tracking
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => updateReaderHeaderHeight());
    ro.observe(els.readerChromeTop);
  }

  // Resize debounce
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!state.pdfDoc || els.readerView.hidden) return;
    updateReaderHeaderHeight();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nextBase = computeBaseWidth();
      if (Math.abs(nextBase - state.baseWidth) > 24) {
        const keepPage = state.currentPage;
        buildPageSlots()
          .then(() => scrollToPage(keepPage, 'auto'))
          .catch((err) => console.error('Erro ao redimensionar:', err));
      }
    }, 200);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.busyModal.hidden) return;
      if (closeTopModal()) return;
      if (!els.searchBar.hidden) toggleSearchBar(false);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !els.readerView.hidden) {
      e.preventDefault();
      toggleSearchBar(true);
    }
  });

  // Android hardware / gesture back button hook
  window.__pdffreeHandleBack = () => {
    if (!els.busyModal.hidden) return true;
    if (closeTopModal()) return true;
    if (!els.readerView.hidden) {
      if (!els.searchBar.hidden) {
        toggleSearchBar(false);
        return true;
      }
      closeReader();
      return true;
    }
    return false;
  };

  // Native Android bridge events
  window.addEventListener('pdffree-incoming', () => { checkIncomingAndroidPdf(); });
  window.addEventListener('pdffree-incoming-error', (e) => {
    showToast((e && e.detail) || 'Não foi possível ler o PDF recebido.');
  });
  window.addEventListener('pdffree-native-toast', (e) => {
    if (e && e.detail) showToast(String(e.detail));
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
