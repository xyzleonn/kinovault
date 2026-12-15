import {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  session,
  shell,
} from 'electron';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiMiddleware } from './api-handler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const PREFERRED_PORT = 45174;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

let embeddedServer = null;
let tray = null;
let targetAppUrl = '';
let activeShortcut = '';
let activeUpdateAbort = null;
let pendingUpdateState = null;

const ALLOWED_UPDATE_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

function isAllowedUpdateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && ALLOWED_UPDATE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function fetchGitHubReleaseAsset(urlStr, signal) {
  let currentUrl = urlStr;
  for (let hop = 0; hop < 6; hop++) {
    if (!isAllowedUpdateUrl(currentUrl)) {
      throw new Error('Download-URL stammt nicht von einem verifizierten GitHub-Host.');
    }
    const res = await fetch(currentUrl, {
      redirect: 'manual',
      headers: { 'User-Agent': 'KinoVault-Updater' },
      signal,
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error('Zu viele Weiterleitungen beim Update-Download.');
}

function shellQuote(val) {
  return `'${String(val).replace(/'/g, "'\\''")}'`;
}

let lastDesktopState = {
  trayEnabled: true,
  globalShortcutEnabled: true,
  watching: [],
  upcoming: [],
  availableUpdateVersion: '',
};

function sanitizeBackupUserId(userId) {
  if (typeof userId !== 'string') return '';
  const trimmed = userId.trim();
  return /^[a-zA-Z0-9_-]{4,32}$/.test(trimmed) ? trimmed : '';
}

function getBackupPaths(userId) {
  const dir = app.getPath('userData');
  const safeId = sanitizeBackupUserId(userId);
  const suffix = safeId ? `-${safeId}` : '';
  return {
    dir,
    mainFile: path.join(dir, `kinovault-backup${suffix}.json`),
    prevFile: path.join(dir, `kinovault-backup${suffix}.prev.json`),
    tmpFile: path.join(dir, `kinovault-backup${suffix}.tmp.json`),
  };
}

function getMainWindow() {
  return BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || null;
}

function focusOrCreateMainWindow(afterShow) {
  let win = getMainWindow();
  if (!win && targetAppUrl) {
    win = createWindow(targetAppUrl);
    if (afterShow) {
      win.webContents.once('did-finish-load', () => afterShow(win));
    }
    return win;
  }
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    if (afterShow) afterShow(win);
  }
  return win;
}

function serveStaticDist(req, res) {
  const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
  let relPath;
  try {
    relPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.statusCode = 400;
    res.end('Bad request');
    return;
  }
  if (relPath === '/') relPath = '/index.html';

  const safePath = path.resolve(distDir, `.${relPath}`);
  if (!safePath.startsWith(distDir + path.sep) && safePath !== distDir) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  let targetFile = safePath;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    targetFile = path.join(distDir, 'index.html');
  }

  if (!fs.existsSync(targetFile)) {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  if (ext === '.html' || path.basename(targetFile) === 'version.json') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  } else if (relPath.startsWith('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  fs.createReadStream(targetFile).pipe(res);
}

async function clearCacheOnBuildChange() {
  try {
    const versionFile = path.join(distDir, 'version.json');
    if (!fs.existsSync(versionFile)) return;
    const manifest = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
    const currentBuildId = String(manifest?.buildId || manifest?.version || '');
    if (!currentBuildId) return;

    const stampPath = path.join(app.getPath('userData'), 'last-build-id.txt');
    const prevBuildId = fs.existsSync(stampPath) ? fs.readFileSync(stampPath, 'utf8').trim() : '';
    if (prevBuildId !== currentBuildId) {
      await session.defaultSession.clearCache();
      fs.mkdirSync(path.dirname(stampPath), { recursive: true });
      fs.writeFileSync(stampPath, currentBuildId, 'utf8');
    }
  } catch {
    // Non-fatal cache flush fallback
  }
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function startEmbeddedServer() {
  const server = http.createServer((req, res) => {
    void handleApiMiddleware(req, res, () => {
      if (req.url && req.url.startsWith('/api/')) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'API-Endpunkt nicht gefunden' }));
        return;
      }
      serveStaticDist(req, res);
    });
  });

  let boundPort;
  try {
    boundPort = await listenOnPort(server, PREFERRED_PORT);
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      boundPort = await listenOnPort(server, 0);
    } else {
      throw err;
    }
  }

  embeddedServer = server;
  return `http://127.0.0.1:${boundPort}`;
}

async function isDevServerReachable(urlStr) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 700);
    const res = await fetch(urlStr, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

function resolveTrayIcon() {
  if (process.platform === 'darwin') {
    const templatePath = path.join(rootDir, 'build', 'trayTemplate.png');
    if (fs.existsSync(templatePath)) {
      const img = nativeImage.createFromPath(templatePath);
      if (!img.isEmpty()) {
        img.setTemplateImage(true);
        return img;
      }
    }
  } else {
    const icoPath = path.join(rootDir, 'build', 'icon.ico');
    if (fs.existsSync(icoPath)) {
      const img = nativeImage.createFromPath(icoPath);
      if (!img.isEmpty()) return img;
    }
    const pngPath = path.join(rootDir, 'build', 'icon-1024.png');
    if (fs.existsSync(pngPath)) {
      const img = nativeImage.createFromPath(pngPath).resize({ width: 32, height: 32 });
      if (!img.isEmpty()) return img;
    }
  }
  return nativeImage.createEmpty();
}

function syncTray(state) {
  if (process.platform !== 'darwin' && process.platform !== 'win32') return;

  if (!state.trayEnabled) {
    if (tray) {
      tray.destroy();
      tray = null;
    }
    return;
  }

  if (!tray) {
    const icon = resolveTrayIcon();
    tray = new Tray(icon);
    tray.setToolTip('KinoVault — Watchlist & Releases');
    if (process.platform === 'win32') {
      tray.on('double-click', () => focusOrCreateMainWindow());
    }
  }

  const shortcutLabel =
    activeShortcut === 'CommandOrControl+Shift+K'
      ? process.platform === 'darwin'
        ? '⌘⇧K'
        : 'Strg+⇧K'
      : '⌥Space';
  const watchingItems = (state.watching ?? []).slice(0, 5);
  const upcomingItems = (state.upcoming ?? []).slice(0, 5);

  const menuTemplate = [
    ...(state.availableUpdateVersion
      ? [
          {
            label: `✨ Update verfügbar (v${state.availableUpdateVersion})`,
            click: () => focusOrCreateMainWindow((win) => win.webContents.send('kinovault:check-updates')),
          },
          { type: 'separator' },
        ]
      : []),
    {
      label: 'KinoVault öffnen',
      click: () => focusOrCreateMainWindow(),
    },
    {
      label: `Rolly Quicksearch (${shortcutLabel})`,
      click: () => focusOrCreateMainWindow((win) => win.webContents.send('kinovault:open-rolly')),
    },
    {
      label: 'Quick Roll (Pick for Me)',
      click: () => focusOrCreateMainWindow((win) => win.webContents.send('kinovault:quick-roll')),
    },
    { type: 'separator' },
    {
      label: watchingItems.length > 0 ? 'Gerade am Schauen (+1 Folge)' : 'Gerade am Schauen (keine)',
      enabled: false,
    },
    ...watchingItems.map((item) => ({
      label: `+1 Folge · ${item.title}${item.progressLabel ? ` (${item.progressLabel})` : ''}`,
      click: () => {
        const win = getMainWindow();
        if (win) {
          win.webContents.send('kinovault:increment-episode', item.id);
        } else {
          focusOrCreateMainWindow((w) => w.webContents.send('kinovault:increment-episode', item.id));
        }
      },
    })),
    { type: 'separator' },
    {
      label: upcomingItems.length > 0 ? 'Nächste Releases' : 'Keine Releases geplant',
      enabled: false,
    },
    ...upcomingItems.map((ev) => ({
      label: `${ev.title} — ${ev.whenLabel}`,
      click: () => focusOrCreateMainWindow((win) => win.webContents.send('kinovault:open-item', ev.id)),
    })),
    { type: 'separator' },
    {
      label: 'Einstellungen…',
      click: () => focusOrCreateMainWindow((win) => win.webContents.send('kinovault:open-settings')),
    },
    {
      label: 'KinoVault beenden',
      click: () => app.quit(),
    },
  ];

  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
}

function syncGlobalShortcut(enabled) {
  globalShortcut.unregisterAll();
  activeShortcut = '';
  if (!enabled) return;

  const triggerRolly = () => {
    focusOrCreateMainWindow((win) => win.webContents.send('kinovault:open-rolly'));
  };

  const order =
    process.platform === 'win32'
      ? ['CommandOrControl+Shift+K', 'Alt+Space']
      : ['Alt+Space', 'CommandOrControl+Shift+K'];

  for (const acc of order) {
    if (globalShortcut.register(acc, triggerRolly)) {
      activeShortcut = acc;
      break;
    }
  }
}

let menuLanguage = 'de';

function buildAppMenu() {
  const isMac = process.platform === 'darwin';
  const t = (de, en) => (menuLanguage === 'en' ? en : de);
  const openSettings = () => {
    focusOrCreateMainWindow((win) => win.webContents.send('kinovault:open-settings'));
  };
  const checkUpdates = () => {
    focusOrCreateMainWindow((win) => win.webContents.send('kinovault:check-updates'));
  };

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: t('Über KinoVault', 'About KinoVault') },
              {
                label: t('Nach Updates suchen…', 'Check for Updates…'),
                click: checkUpdates,
              },
              { type: 'separator' },
              {
                label: t('Einstellungen…', 'Settings…'),
                accelerator: 'CmdOrCtrl+,',
                click: openSettings,
              },
              { type: 'separator' },
              { role: 'services', label: t('Dienste', 'Services') },
              { type: 'separator' },
              { role: 'hide', label: t('KinoVault ausblenden', 'Hide KinoVault') },
              { role: 'hideOthers', label: t('Andere ausblenden', 'Hide Others') },
              { role: 'unhide', label: t('Alle einblenden', 'Show All') },
              { type: 'separator' },
              { role: 'quit', label: t('KinoVault beenden', 'Quit KinoVault') },
            ],
          },
        ]
      : [
          {
            label: t('Datei', 'File'),
            submenu: [
              {
                label: t('Einstellungen…', 'Settings…'),
                accelerator: 'CmdOrCtrl+,',
                click: openSettings,
              },
              {
                label: t('Nach Updates suchen…', 'Check for Updates…'),
                click: checkUpdates,
              },
              { type: 'separator' },
              { role: 'quit', label: t('KinoVault beenden', 'Quit KinoVault') },
            ],
          },
        ]),
    {
      label: t('Bearbeiten', 'Edit'),
      submenu: [
        { role: 'undo', label: t('Rückgängig', 'Undo') },
        { role: 'redo', label: t('Wiederholen', 'Redo') },
        { type: 'separator' },
        { role: 'cut', label: t('Ausschneiden', 'Cut') },
        { role: 'copy', label: t('Kopieren', 'Copy') },
        { role: 'paste', label: t('Einfügen', 'Paste') },
        { role: 'selectAll', label: t('Alles auswählen', 'Select All') },
      ],
    },
    {
      label: t('Darstellung', 'View'),
      submenu: [
        { role: 'reload', label: t('Neu laden', 'Reload') },
        { role: 'forceReload', label: t('Erzwungen neu laden', 'Force Reload') },
        { role: 'toggleDevTools', label: t('Entwicklertools', 'Developer Tools') },
        { type: 'separator' },
        { role: 'resetZoom', label: t('Originalgröße', 'Actual Size') },
        { role: 'zoomIn', label: t('Vergrößern', 'Zoom In') },
        { role: 'zoomOut', label: t('Verkleinern', 'Zoom Out') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: t('Vollbild', 'Fullscreen') },
      ],
    },
    {
      label: t('Fenster', 'Window'),
      submenu: [
        { role: 'minimize', label: t('Minimieren', 'Minimize') },
        { role: 'zoom', label: t('Zoomen', 'Zoom') },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front', label: t('Alle nach vorne bringen', 'Bring All to Front') },
            ]
          : [{ role: 'close', label: t('Schließen', 'Close') }]),
      ],
    },
    ...(!isMac
      ? [
          {
            label: t('Hilfe', 'Help'),
            submenu: [
              {
                label: t('Nach Updates suchen…', 'Check for Updates…'),
                click: checkUpdates,
              },
              {
                label: t('GitHub Releases öffnen', 'Open GitHub Releases'),
                click: () => void shell.openExternal('https://github.com/xyzleonn/kinovault/releases'),
              },
            ],
          },
        ]
      : []),
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(targetUrl) {
  const isMac = process.platform === 'darwin';
  const winIconPath = path.join(rootDir, 'build', 'icon.ico');
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'KinoVault',
    backgroundColor: '#090b10',
    show: false,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: 10 } }
      : {
          autoHideMenuBar: true,
          ...(fs.existsSync(winIconPath) ? { icon: winIconPath } : {}),
        }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, navUrl) => {
    try {
      const targetOrigin = new URL(targetUrl).origin;
      const nextOrigin = new URL(navUrl).origin;
      if (nextOrigin !== targetOrigin && /^https?:\/\//i.test(navUrl)) {
        event.preventDefault();
        void shell.openExternal(navUrl);
      }
    } catch {
      // Ignore malformed navigation URLs
    }
  });

  void win.loadURL(targetUrl);
  return win;
}

function registerDesktopIpc() {
  ipcMain.on('kinovault:set-menu-language', (_event, language) => {
    const next = language === 'en' ? 'en' : 'de';
    if (next !== menuLanguage) {
      menuLanguage = next;
      buildAppMenu();
    }
  });

  ipcMain.handle('kinovault:sync-desktop-state', (_event, payload) => {
    if (payload && typeof payload === 'object') {
      lastDesktopState = {
        trayEnabled: payload.trayEnabled !== false,
        globalShortcutEnabled: payload.globalShortcutEnabled !== false,
        watching: Array.isArray(payload.watching) ? payload.watching : [],
        upcoming: Array.isArray(payload.upcoming) ? payload.upcoming : [],
        availableUpdateVersion:
          typeof payload.availableUpdateVersion === 'string' ? payload.availableUpdateVersion : '',
      };
      syncGlobalShortcut(lastDesktopState.globalShortcutEnabled);
      syncTray(lastDesktopState);
    }
    return { ok: true, shortcut: activeShortcut };
  });

  ipcMain.handle('kinovault:get-app-version', () => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    arch: process.arch,
    platform: process.platform,
  }));

  ipcMain.handle('kinovault:check-update', async (_event, repoArg) => {
    const repo =
      typeof repoArg === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoArg.trim())
        ? repoArg.trim()
        : 'xyzleonn/kinovault';

    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'KinoVault-Updater',
        },
        signal: AbortSignal.timeout(7000),
      });

      if (res.status === 404) {
        return {
          found: false,
          currentVersion: app.getVersion(),
          latestVersion: null,
        };
      }
      if (!res.ok) {
        return {
          found: false,
          currentVersion: app.getVersion(),
          latestVersion: null,
          error: `GitHub API antwortete mit HTTP ${res.status}.`,
        };
      }

      const rel = await res.json();
      if (!rel?.tag_name || rel.draft) {
        return {
          found: false,
          currentVersion: app.getVersion(),
          latestVersion: null,
        };
      }

      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const pickAsset = (regex) => {
        const match = assets.find((a) => a?.name && a?.browser_download_url && regex.test(a.name));
        return match
          ? { name: match.name, url: match.browser_download_url, size: Number(match.size) || 0 }
          : undefined;
      };
      const shaAsset = assets.find(
        (a) => a?.name && a?.browser_download_url && /^SHA256SUMS\.txt$/i.test(a.name),
      );

      return {
        found: true,
        currentVersion: app.getVersion(),
        latestVersion: String(rel.tag_name).trim().replace(/^v/i, ''),
        title: rel.name || `KinoVault ${rel.tag_name}`,
        publishedAt: rel.published_at,
        body: rel.body || '',
        releaseUrl: rel.html_url || `https://github.com/${repo}/releases/tag/${rel.tag_name}`,
        zipAsset: pickAsset(/arm64.*\.zip$/i) || pickAsset(/-mac\.zip$/i),
        dmgAsset: pickAsset(/arm64.*\.dmg$/i) || pickAsset(/\.dmg$/i),
        winSetupAsset: pickAsset(/Setup.*x64.*\.exe$/i) || pickAsset(/\.exe$/i),
        winZipAsset: pickAsset(/win.*x64.*\.zip$/i),
        sha256SumsUrl: shaAsset?.browser_download_url,
      };
    } catch (err) {
      return {
        found: false,
        currentVersion: app.getVersion(),
        latestVersion: null,
        error: err instanceof Error ? err.message : 'Update-Abfrage fehlgeschlagen.',
      };
    }
  });

  ipcMain.handle('kinovault:cancel-update-download', () => {
    if (activeUpdateAbort) {
      activeUpdateAbort.abort();
      activeUpdateAbort = null;
    }
    return { ok: true };
  });

  ipcMain.handle('kinovault:download-update', async (event, payload) => {
    const assetUrl = payload?.url;
    const rawName = payload?.fileName || 'KinoVault-update.zip';
    const safeFileName = path.basename(String(rawName)).replace(/[^A-Za-z0-9._-]/g, '_');
    const sha256SumsUrl = payload?.sha256SumsUrl;

    // Nur Releases des eigenen Repos, auch wenn der Renderer etwas anderes übergibt
    const isOwnRelease = (u) =>
      isAllowedUpdateUrl(u) && /^https:\/\/github\.com\/xyzleonn\/kinovault\/releases\//i.test(u);

    if (!assetUrl || !isOwnRelease(assetUrl)) {
      return { ok: false, error: 'Ungültige oder nicht autorisierte Download-URL.' };
    }

    if (activeUpdateAbort) {
      activeUpdateAbort.abort();
    }
    const controller = new AbortController();
    activeUpdateAbort = controller;

    const updateDir = path.join(os.tmpdir(), 'kinovault-update');
    fs.mkdirSync(updateDir, { recursive: true });
    const destPath = path.join(updateDir, safeFileName);

    try {
      // Optionally load expected SHA-256 from SHA256SUMS.txt
      let expectedSha256 = '';
      if (sha256SumsUrl && isOwnRelease(sha256SumsUrl)) {
        try {
          const sumRes = await fetchGitHubReleaseAsset(sha256SumsUrl, controller.signal);
          if (sumRes.ok) {
            const sumText = await sumRes.text();
            for (const line of sumText.split(/\r?\n/)) {
              const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
              if (m && path.basename(m[2].trim()) === path.basename(rawName)) {
                expectedSha256 = m[1].toLowerCase();
                break;
              }
            }
          }
        } catch {
          // Non-fatal if SHA256SUMS.txt couldn't be fetched separately
        }
      }

      // Ohne Prüfsumme wird nichts installiert
      if (!expectedSha256) {
        return { ok: false, error: 'Keine SHA-256 Prüfsumme für dieses Update gefunden.' };
      }

      const res = await fetchGitHubReleaseAsset(assetUrl, controller.signal);
      if (!res.ok || !res.body) {
        return { ok: false, error: `Download fehlgeschlagen (HTTP ${res.status}).` };
      }

      const totalBytes = Number(res.headers.get('content-length')) || 0;
      const hash = crypto.createHash('sha256');
      const writeStream = fs.createWriteStream(destPath);
      const reader = res.body.getReader();

      let receivedBytes = 0;
      let lastEmit = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        receivedBytes += buf.length;
        hash.update(buf);
        if (!writeStream.write(buf)) {
          await new Promise((resolve) => writeStream.once('drain', resolve));
        }
        const now = Date.now();
        if (now - lastEmit >= 120) {
          lastEmit = now;
          const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
          event.sender.send('kinovault:update-progress', { percent, receivedBytes, totalBytes });
        }
      }

      await new Promise((resolve, reject) => {
        writeStream.on('error', reject);
        writeStream.end(resolve);
      });

      const actualSha256 = hash.digest('hex').toLowerCase();
      if (actualSha256 !== expectedSha256) {
        fs.rmSync(destPath, { force: true });
        return { ok: false, error: 'SHA-256 Prüfsumme stimmt nicht überein. Download verworfen.' };
      }

      event.sender.send('kinovault:update-progress', {
        percent: 100,
        receivedBytes,
        totalBytes: totalBytes || receivedBytes,
      });

      pendingUpdateState = {
        filePath: destPath,
        updateDir,
        sha256Verified: Boolean(expectedSha256),
        releaseUrl: payload?.releaseUrl || 'https://github.com/xyzleonn/kinovault/releases',
      };

      return {
        ok: true,
        filePath: destPath,
        sha256Verified: Boolean(expectedSha256),
      };
    } catch (err) {
      fs.rmSync(destPath, { force: true });
      if (controller.signal.aborted) {
        return { ok: false, error: 'Download abgebrochen.' };
      }
      return { ok: false, error: err instanceof Error ? err.message : 'Download fehlgeschlagen.' };
    } finally {
      if (activeUpdateAbort === controller) {
        activeUpdateAbort = null;
      }
    }
  });

  ipcMain.handle('kinovault:install-update', async () => {
    const pending = pendingUpdateState;
    if (!pending?.filePath || !fs.existsSync(pending.filePath)) {
      return { ok: false, error: 'Kein heruntergeladenes Update-Paket gefunden.' };
    }

    const currentAppPath = path.resolve(process.execPath, '../../..');
    let canSelfReplace =
      process.platform === 'darwin' &&
      app.isPackaged &&
      pending.filePath.toLowerCase().endsWith('.zip') &&
      currentAppPath.endsWith('.app');

    if (canSelfReplace) {
      try {
        fs.accessSync(path.dirname(currentAppPath), fs.constants.W_OK);
      } catch {
        canSelfReplace = false;
      }
    }

    if (canSelfReplace) {
      try {
        const extractDir = path.join(pending.updateDir, 'extracted');
        fs.rmSync(extractDir, { recursive: true, force: true });
        fs.mkdirSync(extractDir, { recursive: true });

        execFileSync('ditto', ['-xk', pending.filePath, extractDir]);

        let newAppPath = path.join(extractDir, 'KinoVault.app');
        if (!fs.existsSync(newAppPath)) {
          const candidates = fs
            .readdirSync(extractDir)
            .filter((name) => name.endsWith('.app'));
          if (candidates.length > 0) {
            newAppPath = path.join(extractDir, candidates[0]);
          }
        }

        if (!fs.existsSync(path.join(newAppPath, 'Contents', 'Info.plist'))) {
          throw new Error('Entpacktes Update enthält kein gültiges macOS-App-Bundle.');
        }

        const backupAppPath = `${currentAppPath}.update-backup`;
        const scriptPath = path.join(pending.updateDir, 'apply-update.sh');
        const script = [
          '#!/bin/sh',
          `PID=${process.pid}`,
          `TARGET_APP=${shellQuote(currentAppPath)}`,
          `NEW_APP=${shellQuote(newAppPath)}`,
          `BACKUP_APP=${shellQuote(backupAppPath)}`,
          `TMP_DIR=${shellQuote(pending.updateDir)}`,
          'i=0',
          'while kill -0 "$PID" 2>/dev/null && [ $i -lt 75 ]; do',
          '  sleep 0.2',
          '  i=$((i + 1))',
          'done',
          'rm -rf "$BACKUP_APP"',
          'if [ -e "$TARGET_APP" ]; then',
          '  mv "$TARGET_APP" "$BACKUP_APP" || exit 1',
          'fi',
          'if mv "$NEW_APP" "$TARGET_APP"; then',
          '  xattr -cr "$TARGET_APP" 2>/dev/null || true',
          '  rm -rf "$BACKUP_APP" "$TMP_DIR"',
          '  open -n "$TARGET_APP"',
          'else',
          '  if [ -e "$BACKUP_APP" ] && [ ! -e "$TARGET_APP" ]; then',
          '    mv "$BACKUP_APP" "$TARGET_APP" 2>/dev/null || true',
          '  fi',
          '  open -n "$TARGET_APP" 2>/dev/null || true',
          '  exit 1',
          'fi',
          '',
        ].join('\n');

        fs.writeFileSync(scriptPath, script, { mode: 0o755 });
        const child = spawn('/bin/sh', [scriptPath], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();

        setTimeout(() => app.quit(), 250);
        return { ok: true, mode: 'restarting' };
      } catch {
        // Fall through to opening the downloaded file / release page cleanly
      }
    }

    if (process.platform === 'win32' && pending.filePath.toLowerCase().endsWith('.exe')) {
      try {
        const child = spawn(pending.filePath, [], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        setTimeout(() => app.quit(), 400);
        return { ok: true, mode: 'restarting' };
      } catch {
        // Fall through to shell.openPath
      }
    }

    const openErr = await shell.openPath(pending.filePath);
    if (!openErr) {
      return { ok: true, mode: 'opened_installer' };
    }
    if (pending.releaseUrl) {
      await shell.openExternal(pending.releaseUrl);
      return { ok: true, mode: 'opened_release' };
    }
    return { ok: false, error: openErr };
  });

  ipcMain.handle('kinovault:write-auto-backup', (_event, snapshot) => {
    try {
      const { dir, mainFile, prevFile, tmpFile } = getBackupPaths(snapshot?.userId);
      fs.mkdirSync(dir, { recursive: true });
      const content = JSON.stringify(snapshot, null, 2);
      fs.writeFileSync(tmpFile, content, 'utf8');
      if (fs.existsSync(mainFile)) {
        fs.copyFileSync(mainFile, prevFile);
      }
      fs.renameSync(tmpFile, mainFile);
      return { ok: true, path: mainFile, savedAt: new Date().toISOString() };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('kinovault:read-auto-backup', (_event, userId) => {
    const { mainFile, prevFile } = getBackupPaths(userId);
    for (const candidate of [mainFile, prevFile]) {
      if (fs.existsSync(candidate)) {
        try {
          return JSON.parse(fs.readFileSync(candidate, 'utf8'));
        } catch {
          // Try fallback file
        }
      }
    }
    return null;
  });

  ipcMain.handle('kinovault:get-backup-info', (_event, userId) => {
    const { mainFile } = getBackupPaths(userId);
    if (!fs.existsSync(mainFile)) {
      return { exists: false, path: mainFile };
    }
    const stat = fs.statSync(mainFile);
    return {
      exists: true,
      path: mainFile,
      updatedAt: stat.mtime.toISOString(),
      sizeBytes: stat.size,
    };
  });

  ipcMain.handle('kinovault:reveal-backup', (_event, userId) => {
    const { mainFile, dir } = getBackupPaths(userId);
    if (fs.existsSync(mainFile)) {
      shell.showItemInFolder(mainFile);
    } else {
      void shell.openPath(dir);
    }
    return { ok: true };
  });

  ipcMain.handle('kinovault:notify', (_event, payload) => {
    if (!Notification.isSupported() || !payload?.title) return { ok: false };
    const notif = new Notification({
      title: String(payload.title),
      body: String(payload.body ?? ''),
    });
    notif.on('click', () => {
      focusOrCreateMainWindow((win) => {
        if (payload.itemId) {
          win.webContents.send('kinovault:open-item', payload.itemId);
        }
      });
    });
    notif.show();
    return { ok: true };
  });
}

app.setName('KinoVault');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    focusOrCreateMainWindow();
  });

  app.whenReady().then(async () => {
    buildAppMenu();
    registerDesktopIpc();
    await clearCacheOnBuildChange();

    const devUrl = 'http://localhost:5174';
    const forceDist = process.env.KINOVAULT_USE_DIST === '1';

    if (!app.isPackaged && !forceDist && (await isDevServerReachable(devUrl))) {
      targetAppUrl = devUrl;
    } else {
      targetAppUrl = await startEmbeddedServer();
    }

    createWindow(targetAppUrl);
    syncGlobalShortcut(lastDesktopState.globalShortcutEnabled);
    syncTray(lastDesktopState);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow(targetAppUrl);
      }
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (tray) {
    tray.destroy();
    tray = null;
  }
});

app.on('before-quit', () => {
  if (embeddedServer) {
    embeddedServer.close();
    embeddedServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
