// PDF Free v1.2.4 — Ferramentas PDF 100% offline usando pdf-lib (MIT)

const MAX_TOOL_PDF_BYTES = 100 * 1024 * 1024;
const MAX_TOOL_TOTAL_PAGES = 300;
const MAX_COMPRESS_PAGES = 150;
const MAX_IMAGE_FILES = 60;

function getPdfLib() {
  if (!window.PDFLib) {
    throw new Error('Biblioteca PDF não carregada.');
  }
  return window.PDFLib;
}

function translatePdfError(err, fallback) {
  const msg = String((err && err.message) || err || '');
  const name = String((err && err.name) || '');
  if (/encrypted/i.test(name) || /encrypted|password/i.test(msg)) {
    return 'Este PDF é protegido por senha. Remova a senha antes de usar esta ferramenta.';
  }
  if (/failed to parse|invalid pdf|no pdf header/i.test(msg)) {
    return 'Arquivo PDF inválido ou corrompido.';
  }
  return fallback || msg || 'Erro ao processar PDF.';
}

/**
 * Converte string como "1-3, 5, 8 - 10" em lista de páginas 1-indexed válidas.
 */
export function parsePageRanges(raw, maxPages) {
  const clean = String(raw || '').trim().replace(/\s*-\s*/g, '-');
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
  let totalBytes = 0;
  for (const b of blobs) totalBytes += (b && b.size) || 0;
  if (totalBytes > MAX_TOOL_PDF_BYTES) {
    throw new Error('Os arquivos juntos ultrapassam o limite de 100 MB.');
  }
  try {
    const merged = await PDFDocument.create();
    for (const blob of blobs) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
      const indices = src.getPageIndices();
      if (merged.getPageCount() + indices.length > MAX_TOOL_TOTAL_PAGES) {
        throw new Error(`Limite máximo de ${MAX_TOOL_TOTAL_PAGES} páginas ao juntar.`);
      }
      const pages = await merged.copyPages(src, indices);
      for (const page of pages) {
        merged.addPage(page);
      }
    }
    return await merged.save();
  } catch (err) {
    throw new Error(translatePdfError(err, 'Não foi possível juntar estes PDFs.'));
  }
}

/**
 * Extrai páginas específicas de um PDF (ex.: "1-3, 5") e retorna novo Uint8Array.
 */
export async function extractPages(blob, rangeStr) {
  if (!blob || blob.size > MAX_TOOL_PDF_BYTES) {
    throw new Error('Este PDF ultrapassa o limite de 100 MB.');
  }
  const { PDFDocument } = getPdfLib();
  let src;
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    src = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    throw new Error(translatePdfError(err, 'Não foi possível ler este PDF.'));
  }
  const total = src.getPageCount();
  const selected = parsePageRanges(rangeStr, total);
  if (selected.length > MAX_TOOL_TOTAL_PAGES) {
    throw new Error(`Limite máximo de ${MAX_TOOL_TOTAL_PAGES} páginas ao extrair.`);
  }

  try {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, selected.map((n) => n - 1));
    for (const page of copied) {
      out.addPage(page);
    }
    return await out.save();
  } catch (err) {
    throw new Error(translatePdfError(err, 'Não foi possível extrair as páginas.'));
  }
}

/**
 * Converte uma ou mais imagens (JPG/PNG/WebP) em um PDF A4 ajustado, 100% offline.
 */
export async function imagesToPdf(files) {
  if (!files || files.length === 0) {
    throw new Error('Selecione pelo menos uma foto.');
  }
  if (files.length > MAX_IMAGE_FILES) {
    throw new Error(`Limite máximo de ${MAX_IMAGE_FILES} fotos por vez.`);
  }
  const { PDFDocument } = getPdfLib();
  const pdf = await PDFDocument.create();
  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 18;

  for (const file of files) {
    const { jpgBytes, width, height } = await loadImageForPdf(file);
    const embedded = await pdf.embedJpg(jpgBytes);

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

async function canvasToJpgBytes(canvas, quality) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao codificar imagem.'))),
      'image/jpeg',
      quality
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function loadImageForPdf(file) {
  const objUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Não foi possível ler a imagem "${file.name || 'foto'}".`));
      el.src = objUrl;
    });

    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (!w || !h || w <= 0 || h <= 0) {
      throw new Error(`Imagem inválida: "${file.name || 'foto'}".`);
    }

    const MAX_DIM = 2000;
    if (Math.max(w, h) > MAX_DIM) {
      const s = MAX_DIM / Math.max(w, h);
      w = Math.round(w * s);
      h = Math.round(h * s);
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const jpgBytes = await canvasToJpgBytes(canvas, 0.86);
    return { jpgBytes, width: w, height: h };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Comprime um PDF já carregado no PDF.js re-renderizando páginas como JPEG otimizado.
 */
export async function compressPdfFromDoc(pdfDoc, { quality = 0.58, scale = 1.35, onProgress } = {}) {
  const { PDFDocument } = getPdfLib();
  const total = pdfDoc.numPages;
  if (total > MAX_COMPRESS_PAGES) {
    throw new Error(`Limite de ${MAX_COMPRESS_PAGES} páginas para comprimir no aparelho.`);
  }
  const out = await PDFDocument.create();

  for (let i = 1; i <= total; i++) {
    if (onProgress) onProgress(i, total);
    const page = await pdfDoc.getPage(i);
    const canvas = document.createElement('canvas');
    try {
      const baseVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale });

      canvas.width = Math.ceil(renderVp.width);
      canvas.height = Math.ceil(renderVp.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
      const jpgBytes = await canvasToJpgBytes(canvas, quality);

      const img = await out.embedJpg(jpgBytes);
      const outPage = out.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      try { page.cleanup(); } catch (_) {}
    }
  }

  return out.save();
}

/**
 * Aplica uma assinatura PNG transparente em uma página específica do PDF,
 * respeitando CropBox e rotação (0 / 90 / 180 / 270 graus).
 */
export async function stampSignatureOnPdf(blob, pageNum, sigDataUrl, { position = 'bottom-right', normW = 0.30 } = {}) {
  const { PDFDocument, degrees } = getPdfLib();
  let pdf;
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    throw new Error(translatePdfError(err, 'Não foi possível ler este PDF para assinar.'));
  }

  const page = pdf.getPages()[pageNum - 1];
  if (!page) throw new Error('Página inválida para assinar.');

  const pngBytes = dataUrlToBytes(sigDataUrl);
  const sigImg = await pdf.embedPng(pngBytes);
  const box = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;

  // Dimensões visuais percebidas pelo usuário
  const visW = rot === 90 || rot === 270 ? box.height : box.width;
  const visH = rot === 90 || rot === 270 ? box.width : box.height;

  const aspect = sigImg.height / sigImg.width;
  let drawW = visW * normW;
  let drawH = drawW * aspect;
  const maxH = visH * 0.22;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH / aspect;
  }

  const marginX = Math.max(18, visW * 0.06);
  const marginY = Math.max(18, visH * 0.06);
  let vx = visW - drawW - marginX;
  if (position === 'bottom-left') vx = marginX;
  else if (position === 'bottom-center') vx = (visW - drawW) / 2;
  const vy = marginY; // distância do rodapé visual

  // Converte coordenadas visuais (vx, vy) para o espaço não-rotacionado da página PDF
  let x = box.x + vx;
  let y = box.y + vy;
  if (rot === 90) {
    x = box.x + box.width - vy;
    y = box.y + vx;
  } else if (rot === 180) {
    x = box.x + box.width - vx;
    y = box.y + box.height - vy;
  } else if (rot === 270) {
    x = box.x + vy;
    y = box.y + box.height - vx;
  }

  page.drawImage(sigImg, {
    x,
    y,
    width: drawW,
    height: drawH,
    rotate: degrees(rot),
  });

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
