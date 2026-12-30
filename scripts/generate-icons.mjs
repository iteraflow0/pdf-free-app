import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter none
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, r) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + r, Math.min(x, rx + rw - r));
  const cy = Math.max(ry + r, Math.min(y, ry + rh - r));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function blendPixel(buf, idx, r, g, b, a = 1) {
  const inv = 1 - a;
  buf[idx] = Math.round(buf[idx] * inv + r * a);
  buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * a);
  buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * a);
  buf[idx + 3] = 255;
}

// 2x2 supersampling for crisp edges
function renderIcon(size, { maskable = false, fullSquare = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0.24 : 0.16;
  const docX = pad;
  const docY = maskable ? 0.19 : 0.13;
  const docW = 1 - pad * 2;
  const docH = 1 - docY * 2;
  const fold = docW * 0.26;
  const rDoc = 0.055;

  const samples = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ];

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let accR = 0, accG = 0, accB = 0;
      for (const [ox, oy] of samples) {
        const u = (px + ox) / size;
        const v = (py + oy) / size;

        // Warm editorial crimson gradient background
        const t = Math.max(0, Math.min(1, (u * 0.4 + v * 0.6)));
        let r = 204 * (1 - t) + 148 * t;
        let g = 60 * (1 - t) + 34 * t;
        let b = 45 * (1 - t) + 28 * t;

        // Optional rounded mask for non-maskable, non-iOS-square? Keep full bleed opaque background so OS masks cleanly.
        if (!fullSquare && !maskable && !insideRoundedRect(u, v, 0.0, 0.0, 1.0, 1.0, 0.22)) {
          // Still paint opaque background slightly darkened? Better keep subtle rounded transparent corner avoided on iOS.
        }

        // Soft drop shadow beneath document
        const sx = u;
        const sy = v - 0.022;
        if (
          insideRoundedRect(sx, sy, docX, docY, docW, docH, rDoc) &&
          !(sx - docX > docW - fold && sy - docY < fold && (sx - (docX + docW - fold)) + (fold - (sy - docY)) > fold)
        ) {
          r = r * 0.62;
          g = g * 0.62;
          b = b * 0.62;
        }

        // Document body
        const inDocRect = insideRoundedRect(u, v, docX, docY, docW, docH, rDoc);
        const relX = u - (docX + docW - fold);
        const relY = v - docY;
        const inCutCorner = relX > 0 && relY < fold && relY < relX;

        if (inDocRect && !inCutCorner) {
          // Cream-white paper
          r = 250;
          g = 248;
          b = 244;

          // Folded flap (upper-right triangle)
          const inFlap = relX >= 0 && relY >= 0 && relX <= fold && relY <= fold && relY >= relX;
          if (inFlap && relX < fold * 0.999 && relY < fold * 0.999 && relX + relY >= 0) {
            if (Math.sqrt((relX - 0) ** 2 + (relY - fold) ** 2) > 0 && relX <= fold && relY <= fold) {
              // Subtle shadow triangle
              const dEdge = relY - relX;
              if (dEdge < 0.015) {
                r = 212;
                g = 205;
                b = 197;
              } else {
                r = 229;
                g = 224;
                b = 216;
              }
            }
          }

          // Top crimson bar inside document (PDF badge strip)
          const barX = docX + docW * 0.14;
          const barW = docW * 0.42;
          const barY = docY + docH * 0.16;
          const barH = docH * 0.11;
          if (insideRoundedRect(u, v, barX, barY, barW, barH, 0.018)) {
            r = 196;
            g = 52;
            b = 38;
          }

          // Editorial text lines
          const lines = [
            { y: 0.39, w: 0.72 },
            { y: 0.51, w: 0.72 },
            { y: 0.63, w: 0.56 },
            { y: 0.75, w: 0.40 },
          ];
          const lineH = docH * 0.055;
          for (const ln of lines) {
            if (insideRoundedRect(u, v, barX, docY + docH * ln.y, docW * ln.w, lineH, 0.015)) {
              r = 56;
              g = 54;
              b = 58;
            }
          }
        }

        accR += r;
        accG += g;
        accB += b;
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(accR / 4);
      rgba[idx + 1] = Math.round(accG / 4);
      rgba[idx + 2] = Math.round(accB / 4);
      rgba[idx + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

const targets = [
  ['apple-touch-icon.png', 180, { fullSquare: true }],
  ['icon-192.png', 192, { fullSquare: true }],
  ['icon-512.png', 512, { fullSquare: true }],
  ['icon-maskable-512.png', 512, { maskable: true }],
];

for (const [name, size, opts] of targets) {
  const png = renderIcon(size, opts);
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`generated ${name} (${png.length} bytes)`);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="PDF Free">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#CC3C2D"/>
      <stop offset="100%" stop-color="#94221C"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#bg)"/>
  <path d="M30 22h46l22 22v62a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z" fill="#FAF8F4"/>
  <path d="M76 22l22 22H82a6 6 0 0 1-6-6V22z" fill="#E5E0D8"/>
  <rect x="36" y="38" width="32" height="11" rx="3" fill="#C43426"/>
  <rect x="36" y="60" width="50" height="6" rx="3" fill="#38363A"/>
  <rect x="36" y="72" width="50" height="6" rx="3" fill="#38363A"/>
  <rect x="36" y="84" width="38" height="6" rx="3" fill="#38363A"/>
</svg>
`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svg);
console.log('generated icon.svg');
