import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { letterboxdProxyPlugin } from './server/letterboxdProxy';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')) as {
  version: string;
};
const releasesJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'src', 'data', 'releases.json'), 'utf8'),
) as {
  githubRepo?: string;
  releasesUrl?: string;
  releases?: {
    version: string;
    date: string;
    title: string;
    summary?: string;
    highlights?: { type: string; text: string }[];
  }[];
};

const appVersion = pkg.version || '1.0.0';
const buildTimestamp = new Date().toISOString();
const buildId = `${appVersion}-${buildTimestamp.replace(/[:.]/g, '-')}`;
const latestMeta = releasesJson.releases?.[0];

function buildVersionManifestJson(): string {
  return JSON.stringify(
    {
      version: appVersion,
      buildId,
      releasedAt: latestMeta?.date ?? buildTimestamp.slice(0, 10),
      builtAt: buildTimestamp,
      githubRepo: releasesJson.githubRepo ?? 'xyzleonn/kinovault',
      releasesUrl: releasesJson.releasesUrl ?? 'https://github.com/xyzleonn/kinovault/releases',
      title: latestMeta?.title ?? `KinoVault v${appVersion}`,
      summary: latestMeta?.summary ?? '',
      highlights: latestMeta?.highlights ?? [],
    },
    null,
    2,
  );
}

function versionManifestPlugin(): Plugin {
  const manifestContent = buildVersionManifestJson();
  let resolvedOutDir = path.join(__dirname, 'dist');

  return {
    name: 'kinovault-version-manifest',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(manifestContent);
      });
    },
    closeBundle() {
      fs.mkdirSync(resolvedOutDir, { recursive: true });
      fs.writeFileSync(path.join(resolvedOutDir, 'version.json'), manifestContent, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [react(), letterboxdProxyPlugin(), versionManifestPlugin()],
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/@capacitor')) {
            return 'vendor-capacitor';
          }
          if (
            id.includes('/src/data/watchOrderGuides') ||
            id.includes('/src/data/fillerGuides')
          ) {
            return 'guides-data';
          }
          return undefined;
        },
      },
    },
  },
});
