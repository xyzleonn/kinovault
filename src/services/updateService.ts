import {
  CHANGELOG,
  GITHUB_REPO,
  GITHUB_RELEASES_URL,
  parseGitHubReleaseBody,
  type ReleaseHighlight,
} from '../data/changelog';
import { tr } from '../utils/i18n';

export interface AvailableUpdateInfo {
  platform: 'desktop' | 'android' | 'pwa';
  currentVersion: string;
  latestVersion: string;
  title: string;
  summary?: string;
  releasedAt?: string;
  highlights: ReleaseHighlight[];
  releaseUrl: string;
  assetName?: string;
  assetSize?: number;
  assetUrl?: string;
  dmgUrl?: string;
  sha256SumsUrl?: string;
  isBuildOnlyUpdate?: boolean;
}

export interface WebUpdateCheckResult {
  available: boolean;
  waitingWorker: boolean;
  info: AvailableUpdateInfo | null;
}

let swRegistration: ServiceWorkerRegistration | null = null;
let waitingCallback: ((reg: ServiceWorkerRegistration) => void) | null = null;

export function getCurrentAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
}

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
}

/**
 * Compares two SemVer strings (e.g. "v1.2.0" vs "1.1.9", handles "-beta.1").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(aRaw: string, bRaw: string): number {
  const clean = (s: string) => s.trim().replace(/^v/i, '');
  const [aCore, aPre = ''] = clean(aRaw).split('-', 2);
  const [bCore, bPre = ''] = clean(bRaw).split('-', 2);

  const aParts = aCore.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const bParts = bCore.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(aParts.length, bParts.length, 3);

  for (let i = 0; i < len; i++) {
    const diff = (aParts[i] ?? 0) - (bParts[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }

  if (aPre === bPre) return 0;
  if (!aPre && bPre) return 1;
  if (aPre && !bPre) return -1;
  return aPre.localeCompare(bPre);
}

export function registerPwaServiceWorker(onWaiting: (reg: ServiceWorkerRegistration) => void): void {
  waitingCallback = onWaiting;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  const notifyIfWaiting = (reg: ServiceWorkerRegistration) => {
    swRegistration = reg;
    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingCallback?.(reg);
    }
  };

  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        notifyIfWaiting(reg);

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyIfWaiting(reg);
            }
          });
        });
      })
      .catch(() => {
        // Non-fatal in private browsing or restricted contexts
      });
  });
}

export function hasWaitingServiceWorker(): boolean {
  return Boolean(swRegistration?.waiting && navigator.serviceWorker?.controller);
}

export async function checkForWebUpdate(): Promise<WebUpdateCheckResult> {
  const currentVersion = getCurrentAppVersion();
  const currentBuildId = getCurrentBuildId();

  if (swRegistration) {
    await swRegistration.update().catch(() => {
      // Ignore offline SW update failure
    });
  }

  const waitingWorker = hasWaitingServiceWorker();
  interface RemoteVersionManifest {
    version?: string;
    buildId?: string;
    releasedAt?: string;
    releasesUrl?: string;
    title?: string;
    summary?: string;
    highlights?: ReleaseHighlight[];
  }
  let remote: RemoteVersionManifest | null = null;

  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      remote = (await res.json()) as RemoteVersionManifest;
    }
  } catch {
    // Offline fallback below
  }

  const remoteVersion = remote?.version || currentVersion;
  const semverNewer = compareSemver(remoteVersion, currentVersion) > 0;
  const buildNewer = Boolean(remote?.buildId && currentBuildId !== 'dev' && remote.buildId !== currentBuildId);
  const available = waitingWorker || semverNewer || buildNewer;

  if (!available) {
    return { available: false, waitingWorker: false, info: null };
  }

  let highlights = remote?.highlights ?? [];
  let title = remote?.title || `KinoVault v${remoteVersion}`;
  let releasedAt = remote?.releasedAt;
  let releaseUrl = remote?.releasesUrl || GITHUB_RELEASES_URL;

  // Enrich with GitHub release notes if SemVer is newer
  if (semverNewer) {
    try {
      const apiRes = await fetch(`/api/version?repo=${encodeURIComponent(GITHUB_REPO)}`, {
        cache: 'no-store',
      });
      if (apiRes.ok) {
        const gh = (await apiRes.json()) as {
          found?: boolean;
          latestVersion?: string | null;
          title?: string;
          publishedAt?: string;
          body?: string;
          releaseUrl?: string;
        };
        if (gh.found && gh.latestVersion && compareSemver(gh.latestVersion, currentVersion) > 0) {
          const parsed = parseGitHubReleaseBody(gh.body);
          if (parsed.length > 0) highlights = parsed;
          if (gh.title) title = gh.title;
          if (gh.publishedAt) releasedAt = gh.publishedAt.slice(0, 10);
          if (gh.releaseUrl) releaseUrl = gh.releaseUrl;
        }
      }
    } catch {
      // Keep local /version.json metadata
    }
  }

  if (highlights.length === 0) {
    highlights = CHANGELOG[0]?.highlights ?? [
      { type: 'improvement', text: tr('Neue App-Version mit aktuellen Features und Bugfixes bereit.', 'A new app version with the latest features and bug fixes is ready.') },
    ];
  }

  return {
    available: true,
    waitingWorker,
    info: {
      platform: 'pwa',
      currentVersion,
      latestVersion: remoteVersion,
      title,
      summary: remote?.summary,
      releasedAt,
      highlights,
      releaseUrl,
      isBuildOnlyUpdate: !semverNewer && (buildNewer || waitingWorker),
    },
  };
}

export async function checkForAndroidApkUpdate(): Promise<WebUpdateCheckResult> {
  const currentVersion = getCurrentAppVersion();
  try {
    const apiRes = await fetch(`/api/version?repo=${encodeURIComponent(GITHUB_REPO)}`, {
      cache: 'no-store',
    });
    if (!apiRes.ok) {
      return { available: false, waitingWorker: false, info: null };
    }

    const gh = (await apiRes.json()) as {
      found?: boolean;
      latestVersion?: string | null;
      title?: string;
      publishedAt?: string;
      body?: string;
      releaseUrl?: string;
      androidApk?: { name: string; url: string; size: number };
      sha256SumsUrl?: string;
    };

    if (!gh.found || !gh.latestVersion || compareSemver(gh.latestVersion, currentVersion) <= 0) {
      return { available: false, waitingWorker: false, info: null };
    }

    const parsedHighlights = parseGitHubReleaseBody(gh.body);
    const highlights =
      parsedHighlights.length > 0
        ? parsedHighlights
        : CHANGELOG[0]?.highlights ?? [
            { type: 'feature', text: tr(`Neue Android-APK v${gh.latestVersion} bereit zum Download.`, `New Android APK v${gh.latestVersion} ready to download.`) },
          ];

    return {
      available: true,
      waitingWorker: false,
      info: {
        platform: 'android',
        currentVersion,
        latestVersion: gh.latestVersion,
        title: gh.title || `KinoVault v${gh.latestVersion}`,
        releasedAt: gh.publishedAt ? gh.publishedAt.slice(0, 10) : undefined,
        highlights,
        releaseUrl: gh.releaseUrl || GITHUB_RELEASES_URL,
        assetName: gh.androidApk?.name,
        assetSize: gh.androidApk?.size,
        assetUrl: gh.androidApk?.url || gh.releaseUrl || GITHUB_RELEASES_URL,
        sha256SumsUrl: gh.sha256SumsUrl,
      },
    };
  } catch {
    return { available: false, waitingWorker: false, info: null };
  }
}

export async function applyPwaUpdate(): Promise<void> {
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('kinovault-shell-')).map((k) => caches.delete(k)),
      );
    } catch {
      // Non-fatal
    }
  }

  if (swRegistration?.waiting) {
    const waiting = swRegistration.waiting;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
      waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(finish, 1500);
    });
  }

  window.location.reload();
}
