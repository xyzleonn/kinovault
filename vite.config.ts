import crypto from 'node:crypto';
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

/** Cloudflare `_headers`; der CSP-Hash folgt dem Inline-Script in der gebauten index.html. */
function securityHeadersPlugin(): Plugin {
  let outDir = path.join(__dirname, 'dist');
  return {
    name: 'kinovault-security-headers',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`,
      );
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' https: data: blob:",
        "media-src 'self' https: blob:",
        "connect-src 'self' https: data: blob:",
        'frame-src https://www.youtube-nocookie.com',
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join('; ');
      fs.writeFileSync(
        path.join(outDir, '_headers'),
        [
          '/*',
          `  Content-Security-Policy: ${csp}`,
          '  X-Content-Type-Options: nosniff',
          '  X-Frame-Options: DENY',
          '  Referrer-Policy: strict-origin-when-cross-origin',
          '  Strict-Transport-Security: max-age=31536000',
          '',
          '/assets/*',
          '  ! Cache-Control',
          '  Cache-Control: public, max-age=31536000, immutable',
          '',
        ].join('\n'),
      );
    },
  };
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
  plugins: [react(), letterboxdProxyPlugin(), securityHeadersPlugin(), versionManifestPlugin()],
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
