#!/usr/bin/env node
// Komprimiert die Doku-Screenshots (docs/screenshots/*.png, docs/banner.png)
// zu WebP (Qualität 80, Ziel < 300 KB pro Bild) und aktualisiert die
// Referenzen in README.md. Braucht `cwebp` (brew install webp / apt install webp).
// Nutzung: node scripts/optimize-screenshots.mjs [--delete-png]
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';

try { execFileSync('cwebp', ['-version'], { stdio: 'pipe' }); }
catch { console.error('cwebp nicht gefunden. Installieren: brew install webp (macOS) bzw. sudo apt install webp (Linux).'); process.exit(1); }

const targets = [
  ...readdirSync('docs/screenshots').filter((f) => f.endsWith('.png')).map((f) => `docs/screenshots/${f}`),
  'docs/banner.png',
];
let readme = readFileSync('README.md', 'utf8');
for (const png of targets) {
  const webp = png.replace(/\.png$/, '.webp');
  execFileSync('cwebp', ['-q', '80', '-resize', '1600', '0', png, '-o', webp], { stdio: 'pipe' });
  const kb = (p) => Math.round(statSync(p).size / 1024);
  console.log(`${png} (${kb(png)} KB) -> ${webp} (${kb(webp)} KB)`);
  readme = readme.split(png).join(webp);
  if (process.argv.includes('--delete-png')) unlinkSync(png);
}
writeFileSync('README.md', readme);
console.log('README-Referenzen aktualisiert. PNGs erst nach Sichtprüfung löschen (--delete-png).');
