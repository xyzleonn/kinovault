#!/usr/bin/env node
// Setzt die Release-Version an allen Stellen aus einer Quelle:
// package.json, package-lock.json, CHANGELOG.md, src/data/releases.json.
// Nutzung: node scripts/bump-version.mjs <version> [--title "..."] [--summary "..."]
// Ohne --title/--summary werden Platzhalter eingetragen, die vor dem Release
// ausgefüllt werden müssen. Danach `npm run check` laufen lassen.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  options: { title: { type: 'string' }, summary: { type: 'string' } },
  allowPositionals: true,
});
const version = positionals[0];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('Nutzung: node scripts/bump-version.mjs <x.y.z> [--title "..."] [--summary "..."]');
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
const read = (f) => readFileSync(f, 'utf8');
const writeJson = (f, obj) => writeFileSync(f, `${JSON.stringify(obj, null, 2)}\n`);

const pkg = JSON.parse(read('package.json'));
const old = pkg.version;
if (old === version) { console.error(`Version ist bereits ${version}.`); process.exit(1); }
pkg.version = version;
writeJson('package.json', pkg);

const lock = JSON.parse(read('package-lock.json'));
lock.version = version;
if (lock.packages?.['']) lock.packages[''].version = version;
writeJson('package-lock.json', lock);

const releases = JSON.parse(read('src/data/releases.json'));
releases.releases.unshift({
  version,
  date: today,
  title: values.title ?? `KinoVault v${version}`,
  summary: values.summary ?? 'TODO: Zusammenfassung eintragen.',
  highlights: [{ type: 'fix', text: 'TODO: Highlight eintragen.' }],
});
writeJson('src/data/releases.json', releases);

const changelog = read('CHANGELOG.md');
const entry = `## [${version}] — ${today}\n\n### 🇩🇪 Deutsch\n- TODO: Änderungen eintragen.\n\n### 🇬🇧 English\n- TODO: Describe changes.\n\n---\n\n`;
const idx = changelog.indexOf('## [');
writeFileSync('CHANGELOG.md', changelog.slice(0, idx) + entry + changelog.slice(idx));

console.log(`Version ${old} -> ${version} in package.json, package-lock.json, CHANGELOG.md, src/data/releases.json gesetzt.`);
console.log('TODO-Platzhalter ausfüllen, dann: npm run check');
