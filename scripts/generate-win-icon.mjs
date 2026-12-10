import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcIcon = path.join(rootDir, 'build', 'icon-1024.png');
const outIco = path.join(rootDir, 'build', 'icon.ico');

if (!fs.existsSync(srcIcon)) {
  console.error(`Missing source icon: ${srcIcon}`);
  process.exit(1);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinovault-ico-'));

try {
  const pngBuffers = sizes.map((sz) => {
    const tmpPng = path.join(tmpDir, `icon-${sz}.png`);
    execFileSync('sips', ['-z', String(sz), String(sz), srcIcon, '--out', tmpPng], {
      stdio: 'pipe',
    });
    return { size: sz, data: fs.readFileSync(tmpPng) };
  });

  // Pack PNG-compressed images into standard Windows ICO container (Vista+)
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + dirEntrySize * pngBuffers.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(pngBuffers.length, 4);

  const dirEntries = [];
  for (const item of pngBuffers) {
    const entry = Buffer.alloc(dirEntrySize);
    const dim = item.size >= 256 ? 0 : item.size;
    entry.writeUInt8(dim, 0); // Width (0 = 256)
    entry.writeUInt8(dim, 1); // Height (0 = 256)
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(item.data.length, 8); // Image byte size
    entry.writeUInt32LE(offset, 12); // Image offset
    offset += item.data.length;
    dirEntries.push(entry);
  }

  const icoBuffer = Buffer.concat([header, ...dirEntries, ...pngBuffers.map((p) => p.data)]);
  fs.writeFileSync(outIco, icoBuffer);
  console.log(`Generated ${outIco} (${icoBuffer.length} bytes, sizes: ${sizes.join(', ')})`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
