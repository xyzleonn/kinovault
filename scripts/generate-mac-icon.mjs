import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
const iconsetDir = path.join(buildDir, 'icon.iconset');
const sourcePngPath = path.join(buildDir, 'icon-source.png');
const png1024Path = path.join(buildDir, 'icon-1024.png');
const icnsPath = path.join(buildDir, 'icon.icns');
const tray1xPath = path.join(buildDir, 'trayTemplate.png');
const tray2xPath = path.join(buildDir, 'trayTemplate@2x.png');
const swiftMinimalRendererPath = path.join(__dirname, 'render-minimal-icon.swift');
const swiftCompositorPath = path.join(__dirname, 'compose-mac-icon.swift');

console.log('Rendering ultra-minimal 1024x1024 KinoVault source icon...');
const opaquePngPath = path.join(iconsetDir, 'opaque-source.png');
const transparentPngPath = path.join(iconsetDir, 'transparent-source.png');
fs.mkdirSync(iconsetDir, { recursive: true });
execFileSync('swift', [swiftMinimalRendererPath, sourcePngPath, opaquePngPath, transparentPngPath], {
  stdio: 'inherit',
});

if (!fs.existsSync(sourcePngPath)) {
  console.error(`Missing source icon artwork: ${sourcePngPath}`);
  process.exit(1);
}

fs.mkdirSync(iconsetDir, { recursive: true });

console.log('Composing KinoVault 1024x1024 macOS squircle icon...');
execFileSync('swift', [swiftCompositorPath, sourcePngPath, png1024Path], {
  stdio: 'inherit',
});

const iconSizes = [
  ['icon_16x16.png', 16],
  ['icon_16x16@2x.png', 32],
  ['icon_32x32.png', 32],
  ['icon_32x32@2x.png', 64],
  ['icon_128x128.png', 128],
  ['icon_128x128@2x.png', 256],
  ['icon_256x256.png', 256],
  ['icon_256x256@2x.png', 512],
  ['icon_512x512.png', 512],
  ['icon_512x512@2x.png', 1024],
];

for (const [filename, px] of iconSizes) {
  const outPath = path.join(iconsetDir, filename);
  execFileSync('sips', ['-z', String(px), String(px), png1024Path, '--out', outPath], {
    stdio: 'ignore',
  });
}

execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', icnsPath], {
  stdio: 'inherit',
});

// Generate monochrome macOS Menu Bar Template icons (18x18 & 36x36)
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function renderTrayTemplatePng(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 36; // normalized to 36x36 reference coordinates
  const cx = size / 2;
  const cy = size / 2;

  const sdRoundedRect = (px, py, bx, by, r) => {
    const dx = Math.abs(px - cx) - bx + r;
    const dy = Math.abs(py - cy) - by + r;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };

  const dots = [cx - 6.8 * s, cx, cx + 6.8 * s];
  const dotR = 2.3 * s;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const outer = sdRoundedRect(px, py, 14.5 * s, 11 * s, 4.5 * s);
      const inner = sdRoundedRect(px, py, 11.7 * s, 8.2 * s, 2.5 * s);

      let alpha = 0;
      // Rounded cinema frame stroke
      if (outer < 1.0 && inner > -1.0) {
        const outerA = Math.max(0, Math.min(1, 0.5 - outer));
        const innerA = Math.max(0, Math.min(1, inner + 0.5));
        alpha = Math.max(alpha, Math.min(outerA, innerA));
      }

      // 3 cinema dots inside frame
      for (const dx of dots) {
        const dist = Math.hypot(px - dx, py - cy);
        if (dist < dotR + 1.0) {
          alpha = Math.max(alpha, Math.max(0, Math.min(1, 0.5 - (dist - dotR))));
        }
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }

  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(tray1xPath, renderTrayTemplatePng(18));
fs.writeFileSync(tray2xPath, renderTrayTemplatePng(36));

// Generate iOS touch icon (transparent background so iOS Dark/Clear/Tinted modes
// apply the native system icon background) and opaque PWA manifest icons.
const publicDir = path.join(rootDir, 'public');
fs.mkdirSync(publicDir, { recursive: true });
for (const [filename, px, src] of [
  ['apple-touch-icon.png', 180, transparentPngPath],
  ['icon-192.png', 192, opaquePngPath],
  ['icon-512.png', 512, opaquePngPath],
]) {
  execFileSync(
    'sips',
    ['-z', String(px), String(px), src, '--out', path.join(publicDir, filename)],
    { stdio: 'ignore' },
  );
}

fs.rmSync(opaquePngPath);
fs.rmSync(transparentPngPath);

console.log(`Generated macOS icon: ${icnsPath} + trayTemplate + iOS/PWA icons`);
