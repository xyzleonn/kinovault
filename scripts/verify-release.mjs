import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { values } = parseArgs({ options: {
  tag: { type: 'string' },
  root: { type: 'string' },
  assets: { type: 'string' },
  'require-checksum': { type: 'boolean' },
} });
const root = values.root ? resolve(values.root) : fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(join(root, 'package.json'));
const ts = require('typescript');
const read = (file) => readFileSync(join(root, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const version = json('package.json').version;
assert.match(version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/, 'Invalid release version');
const lock = json('package-lock.json');
assert.equal(lock.version, version, 'Lockfile version mismatch');
assert.equal(lock.packages[''].version, version, 'Root lockfile version mismatch');
assert.equal(json('src/data/releases.json').releases[0].version, version, 'In-app release version mismatch');
const heading = read('CHANGELOG.md').match(/^## \[([^\]]+)\]/m);
assert.equal(heading?.[1], version, 'Newest changelog version mismatch');
if (values.tag) assert.equal(values.tag, `v${version}`, 'Release tag mismatch');

const parsed = ts.parseConfigFileTextToJson('wrangler.jsonc', read('wrangler.jsonc'));
assert.ok(!parsed.error, 'Invalid Worker configuration');
const production = parsed.config;
const beta = production.env?.beta;
assert.ok(beta && production.name && beta.name && production.name !== beta.name, 'Worker names must be distinct');
const namespace = (environment) => environment.kv_namespaces?.find((binding) => binding.binding === 'KINOVAULT_SYNC')?.id;
assert.ok(namespace(production) && namespace(beta) && namespace(production) !== namespace(beta), 'Beta and production KV must be distinct');
for (const environment of [production, beta]) {
  const vault = environment.durable_objects?.bindings?.find((binding) => binding.name === 'VAULT');
  assert.ok(vault?.class_name === 'VaultDO' && !vault.script_name && !vault.environment, 'VAULT must belong to its own Worker');
}
const productionLimits = new Set(production.ratelimits?.map((binding) => binding.namespace_id));
assert.ok(beta.ratelimits?.every((binding) => !productionLimits.has(binding.namespace_id)), 'Beta rate limits must be isolated');

if (values.assets) {
  const release = JSON.parse(readFileSync(values.assets, 'utf8'));
  const names = new Set(release.assets?.map((asset) => asset.name));
  const required = [`KinoVault-${version}-arm64.zip`, `KinoVault-Setup-${version}-x64.exe`, `KinoVault-${version}-win-x64.zip`, `KinoVault-${version}-android.apk`];
  if (values['require-checksum']) required.push('SHA256SUMS.txt');
  for (const name of required) assert.ok(names.has(name), `Missing release asset: ${name}`);
  if (typeof release.isPrerelease === 'boolean') assert.equal(release.isPrerelease, version.includes('-'), 'Incorrect prerelease status');
}
console.log('Release metadata, environment separation and requested asset checks passed.');
