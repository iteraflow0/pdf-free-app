// PDF Free v1.1 — Ferramentas PDF 100% offline usando pdf-lib (MIT)
// Depende de /vendor/pdf-lib/pdf-lib.min.js (global window.PDFLib)

function getPdfLib() {
  if (!window.PDFLib) {
    throw new Error('Biblioteca PDF não carregada.');
  }
  return window.PDFLib;
}

/**
 * Converte string como "1-3, 5, 8-10" em lista de páginas 1-indexed válidas.
 */
export function parsePageRanges(raw, maxPages) {
  const clean = String(raw || '').trim();
  if (!clean) throw new Error('Informe as páginas (ex.: 1-3, 5).');

  const result = [];
  const seen = new Set();
  const parts = clean.split(/[,;\s]+/).filter(Boolean);

  for (const part of parts) {
    const match = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!match) {
      throw new Error(`Intervalo inválido: "${part}". Use ex.: 1-3, 5.`);
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
      throw new Error(`Páginas devem ficar entre 1 e ${maxPages}.`);
    }
    const step = start <= end ? 1 : -1;
    for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
      if (!seen.has(p)) {
        seen.add(p);
        result.push(p);
      }
    }
  }

  if (result.length === 0) {
    throw new Error('Nenhuma página válida selecionada.');
  }
  return result;
}

/**
 * Junta 2 ou mais arquivos Blob/File PDF em um único Uint8Array.
 */
export async function mergePdfs(blobs) {
  if (!blobs || blobs.length < 2) {
    throw new Error('Selecione pelo menos 2 PDFs para juntar.');
  }
  const { PDFDocument } = getPdfLib();
  const merged = await PDFDocument.create();

  for (const blob of blobs) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const pages = await merged.copyPages(src, src.getPageIndices());
    for (const page of pages) {
      merged.addPage(page);
    }
  }

  return merged.save();
}

/**
 * Extrai páginas específicas de um PDF (ex.: "1-3, 5") e retorna novo Uint8Array.
 */
export async function extractPages(blob, rangeStr) {
  const { PDFDocument } = getPdfLib();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
  const total = src.getPageCount();
  const selected = parsePageRanges(rangeStr, total);

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, selected.map((n) => n - 1));
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

/**
 * Converte uma ou mais imagens (JPG/PNG/WebP) em um PDF A4 ajustado, 100% offline.
 */
export async function imagesToPdf(files) {
  if (!files || files.length === 0) {
    throw new Error('Selecione pelo menos uma foto.');
  }
  const { PDFDocument } = getPdfLib();
  const pdf = await PDFDocument.create();
  // A4 em pontos PDF (72 DPI): 595.28 x 841.89
  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 18;

  for (const file of files) {
    const { dataUrl, width, height, isPng } = await loadImageForPdf(file);
    const bytes = dataUrlToBytes(dataUrl);
    const embedded = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);

    // Orientação automática (paisagem para fotos deitadas)
    const landscape = width > height;
    const pageW = landscape ? A4_H : A4_W;
    const pageH = landscape ? A4_W : A4_H;
    const page = pdf.addPage([pageW, pageH]);

    const availW = pageW - MARGIN * 2;
    const availH = pageH - MARGIN * 2;
    const ratio = Math.min(availW / width, availH / height);
    const drawW = width * ratio;
    const drawH = height * ratio;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  return pdf.save();
}

async function loadImageForPdf(file) {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Não foi possível ler a imagem "${file.name || 'foto'}".`));
      el.src = objUrl;
    });

    // Limita resolução máxima para manter o PDF leve e seguro na memória do celular
    const MAX_DIM = 2000;
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (Math.max(w, h) > MAX_DIM) {
      const s = MAX_DIM / Math.max(w, h);
      w = Math.round(w * s);
      h = Math.round(h * s);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // JPEG 0.86 dá ótimo equilíbrio entre nitidez e peso leve
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.86),
      width: w,
      height: h,
      isPng: false,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Comprime um PDF já carregado no PDF.js re-renderizando páginas como JPEG otimizado.
 */
export async function compressPdfFromDoc(pdfDoc, { quality = 0.58, scale = 1.35, onProgress } = {}) {
  const { PDFDocument } = getPdfLib();
  const out = await PDFDocument.create();
  const total = pdfDoc.numPages;

  for (let i = 1; i <= total; i++) {
    if (onProgress) onProgress(i, total);
    const page = await pdfDoc.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const renderVp = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(renderVp.width);
    canvas.height = Math.ceil(renderVp.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    const jpgBytes = dataUrlToBytes(jpegUrl);
    canvas.width = 0;
    canvas.height = 0;

    const img = await out.embedJpg(jpgBytes);
    const outPage = out.addPage([baseVp.width, baseVp.height]);
    outPage.drawImage(img, {
      x: 0,
      y: 0,
      width: baseVp.width,
      height: baseVp.height,
    });
  }

  return out.save();
}

/**
 * Aplica uma assinatura PNG transparente em uma página específica do PDF.
 * normX, normY são coordenadas normalizadas (0..1) a partir do topo-esquerdo da página;
 * normW é a largura relativa à largura da página (ex.: 0.28).
 */
export async function stampSignatureOnPdf(blob, pageNum, sigDataUrl, { normX = 0.62, normY = 0.80, normW = 0.30 } = {}) {
  const { PDFDocument } = getPdfLib();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
  const pages = pdf.getPages();
  const page = pages[pageNum - 1];
  if (!page) throw new Error('Página inválida para assinar.');

  const pngBytes = dataUrlToBytes(sigDataUrl);
  const sigImg = await pdf.embedPng(pngBytes);
  const { width: pW, height: pH } = page.getSize();

  const drawW = pW * normW;
  const aspect = sigImg.height / sigImg.width;
  const drawH = drawW * aspect;

  // PDF usa origem (0,0) no canto inferior esquerdo
  const x = Math.max(8, Math.min(pW - drawW - 8, normX * pW));
  const y = Math.max(8, Math.min(pH - drawH - 8, pH - normY * pH - drawH));

  page.drawImage(sigImg, { x, y, width: drawW, height: drawH });
  return pdf.save();
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
