import { useCallback, useEffect, useRef, useState } from 'react';
import { CHANGELOG, GITHUB_REPO, GITHUB_RELEASES_URL, parseGitHubReleaseBody } from '../data/changelog';
import {
  applyPwaUpdate,
  checkForAndroidApkUpdate,
  checkForWebUpdate,
  compareSemver,
  getCurrentAppVersion,
  type AvailableUpdateInfo,
} from '../services/updateService';
import { isNativeAndroid } from '../utils/platform';
import { tr } from '../utils/i18n';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'downloading'
  | 'ready_to_install'
  | 'installing'
  | 'error';

export interface DesktopBridgeForUpdater {
  platform?: string;
  isDesktop?: boolean;
  getAppVersion?: () => Promise<{ version: string; isPackaged: boolean; arch: string; platform: string }>;
  checkForDesktopUpdate?: (repo?: string) => Promise<{
    found: boolean;
    currentVersion: string;
    latestVersion: string | null;
    title?: string;
    publishedAt?: string;
    body?: string;
    releaseUrl?: string;
    zipAsset?: { name: string; url: string; size: number };
    dmgAsset?: { name: string; url: string; size: number };
    winSetupAsset?: { name: string; url: string; size: number };
    winZipAsset?: { name: string; url: string; size: number };
    sha256SumsUrl?: string;
    error?: string;
  }>;
  downloadDesktopUpdate?: (payload: {
    url: string;
    fileName: string;
    sha256SumsUrl?: string;
  }) => Promise<{ ok: boolean; filePath?: string; sha256Verified?: boolean; error?: string }>;
  cancelDesktopUpdateDownload?: () => Promise<unknown>;
  installDesktopUpdate?: () => Promise<{ ok: boolean; mode?: string; error?: string }>;
  onCheckForUpdates?: (cb: () => void) => () => void;
  onUpdateProgress?: (
    cb: (progress: { percent: number; receivedBytes: number; totalBytes: number }) => void,
  ) => () => void;
}

const LAST_SEEN_VERSION_KEY = 'kinovault-last-seen-version-v1';

interface UseAppUpdaterOptions {
  autoCheckUpdates: boolean;
  skippedUpdateVersion: string;
  onSkipVersion: (version: string) => void;
  onBeforeDesktopInstall?: () => Promise<void> | void;
  onOpenUpdateModal?: () => void;
}

export function useAppUpdater({
  autoCheckUpdates,
  skippedUpdateVersion,
  onSkipVersion,
  onBeforeDesktopInstall,
  onOpenUpdateModal,
}: UseAppUpdaterOptions) {
  const bridge = (window as unknown as { kinovault?: DesktopBridgeForUpdater }).kinovault;
  const isDesktop = Boolean(bridge?.isDesktop);
  const isAndroid = !isDesktop && isNativeAndroid();
  const [desktopPlatform, setDesktopPlatform] = useState<'darwin' | 'win32' | 'other'>(() =>
    bridge?.platform === 'win32' ? 'win32' : bridge?.platform === 'darwin' ? 'darwin' : 'other',
  );

  const [appVersion, setAppVersion] = useState<string>(() => getCurrentAppVersion());
  const [status, setStatus] = useState<UpdaterStatus>('idle');
  const [updateInfo, setUpdateInfo] = useState<AvailableUpdateInfo | null>(null);
  const [progress, setProgress] = useState<{
    percent: number;
    receivedBytes: number;
    totalBytes: number;
  } | null>(null);
  const [sha256Verified, setSha256Verified] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [justUpdatedVersion, setJustUpdatedVersion] = useState<string | null>(null);

  const lastCheckMsRef = useRef(0);
  const statusRef = useRef(status);
  statusRef.current = status;
  const checkingRef = useRef(false);
  const onOpenUpdateModalRef = useRef(onOpenUpdateModal);
  onOpenUpdateModalRef.current = onOpenUpdateModal;

  // Detect first run after an upgrade -> show one-time "Aktualisiert auf vX.Y.Z" notice
  useEffect(() => {
    try {
      const current = getCurrentAppVersion();
      const prev = localStorage.getItem(LAST_SEEN_VERSION_KEY);
      if (prev && prev !== current && compareSemver(current, prev) > 0) {
        setJustUpdatedVersion(current);
      }
      localStorage.setItem(LAST_SEEN_VERSION_KEY, current);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Load authoritative Electron app version on desktop
  useEffect(() => {
    if (!isDesktop || !bridge?.getAppVersion) return;
    void bridge
      .getAppVersion()
      .then((res) => {
        if (res?.version) setAppVersion(res.version);
        if (res?.platform === 'win32' || res?.platform === 'darwin') {
          setDesktopPlatform(res.platform);
        }
      })
      .catch(() => {});
  }, [isDesktop, bridge]);

  const checkNow = useCallback(
    async (manual = false) => {
      if (checkingRef.current) return;
      const now = Date.now();
      const minCooldown = isDesktop ? 6 * 60 * 60 * 1000 : 15 * 60 * 1000;
      if (!manual && lastCheckMsRef.current > 0 && now - lastCheckMsRef.current < minCooldown) {
        return;
      }

      checkingRef.current = true;
      lastCheckMsRef.current = now;
      setStatus('checking');
      setErrorMessage(null);

      try {
        if (isDesktop && bridge?.checkForDesktopUpdate) {
          const res = await bridge.checkForDesktopUpdate(GITHUB_REPO);
          setLastCheckedAt(new Date().toISOString());

          if (res.error) {
            setStatus('error');
            setErrorMessage(res.error);
            return;
          }

          const currentVer = res.currentVersion || appVersion;
          setAppVersion(currentVer);

          if (!res.found || !res.latestVersion || compareSemver(res.latestVersion, currentVer) <= 0) {
            setUpdateInfo(null);
            setStatus('up_to_date');
            return;
          }

          const parsedHighlights = parseGitHubReleaseBody(res.body);
          const isWin = desktopPlatform === 'win32';
          const asset = isWin
            ? res.winSetupAsset ?? res.winZipAsset
            : res.zipAsset ?? res.dmgAsset;
          const info: AvailableUpdateInfo = {
            platform: 'desktop',
            currentVersion: currentVer,
            latestVersion: res.latestVersion,
            title: res.title || `KinoVault v${res.latestVersion}`,
            releasedAt: res.publishedAt ? res.publishedAt.slice(0, 10) : undefined,
            highlights:
              parsedHighlights.length > 0
                ? parsedHighlights
                : CHANGELOG[0]?.highlights ?? [
                    { type: 'feature', text: tr(`Neue Version v${res.latestVersion} bereit zur Installation.`, `New version v${res.latestVersion} ready to install.`) },
                  ],
            releaseUrl: res.releaseUrl || GITHUB_RELEASES_URL,
            assetName: asset?.name,
            assetSize: asset?.size,
            assetUrl: asset?.url,
            dmgUrl: isWin ? undefined : res.dmgAsset?.url,
            sha256SumsUrl: res.sha256SumsUrl,
          };

          setUpdateInfo(info);
          setBannerDismissed(false);
          setStatus('available');
          return;
        }

        if (isAndroid) {
          const androidRes = await checkForAndroidApkUpdate();
          setLastCheckedAt(new Date().toISOString());

          if (!androidRes.available || !androidRes.info) {
            setUpdateInfo(null);
            setStatus('up_to_date');
            return;
          }

          setUpdateInfo(androidRes.info);
          setBannerDismissed(false);
          setStatus('available');
          return;
        }

        // PWA / Web update check
        const webRes = await checkForWebUpdate();
        setLastCheckedAt(new Date().toISOString());

        if (!webRes.available || !webRes.info) {
          setUpdateInfo(null);
          setStatus('up_to_date');
          return;
        }

        setUpdateInfo(webRes.info);
        setBannerDismissed(false);
        setStatus('available');
      } catch (err) {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : tr('Update-Prüfung fehlgeschlagen.', 'Update check failed.'),
        );
      } finally {
        checkingRef.current = false;
      }
    },
    [isDesktop, isAndroid, bridge, appVersion, desktopPlatform],
  );

  // Listen for Service Worker waiting update event (PWA only)
  useEffect(() => {
    if (isDesktop || isAndroid) return;
    const onSwWaiting = () => {
      void checkNow(true);
    };
    window.addEventListener('kinovault:sw-waiting', onSwWaiting);
    return () => window.removeEventListener('kinovault:sw-waiting', onSwWaiting);
  }, [isDesktop, isAndroid, checkNow]);

  // Listen for macOS menu / tray "Nach Updates suchen…" and download progress
  useEffect(() => {
    if (!isDesktop || !bridge) return;
    const unsubCheck = bridge.onCheckForUpdates?.(() => {
      void checkNow(true).then(() => {
        onOpenUpdateModalRef.current?.();
      });
    });
    const unsubProgress = bridge.onUpdateProgress?.((p) => {
      setProgress(p);
    });
    return () => {
      unsubCheck?.();
      unsubProgress?.();
    };
  }, [isDesktop, bridge, checkNow]);

  // Startup & visibility auto-check
  useEffect(() => {
    if (!autoCheckUpdates) return;
    const timer = setTimeout(() => {
      void checkNow(false);
    }, 3500);

    const onVis = () => {
      if (!isDesktop && document.visibilityState === 'visible') {
        void checkNow(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);

    // The desktop app can run for days; checkNow's 6h cooldown throttles these ticks.
    // Never re-check over a found, downloading or ready update.
    const interval = isDesktop
      ? setInterval(() => {
          if (['idle', 'up_to_date', 'error'].includes(statusRef.current)) void checkNow(false);
        }, 30 * 60 * 1000)
      : undefined;

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [autoCheckUpdates, isDesktop, checkNow]);

  const downloadAndPrepareDesktop = useCallback(async () => {
    if (!isDesktop || !bridge?.downloadDesktopUpdate || !updateInfo?.assetUrl || !updateInfo.assetName) {
      return;
    }

    setStatus('downloading');
    setErrorMessage(null);
    setProgress({ percent: 0, receivedBytes: 0, totalBytes: updateInfo.assetSize ?? 0 });
    setSha256Verified(false);

    try {
      const res = await bridge.downloadDesktopUpdate({
        url: updateInfo.assetUrl,
        fileName: updateInfo.assetName,
        sha256SumsUrl: updateInfo.sha256SumsUrl,
      });

      if (!res.ok) {
        setStatus('error');
        setErrorMessage(res.error || tr('Download fehlgeschlagen.', 'Download failed.'));
        return;
      }

      setSha256Verified(Boolean(res.sha256Verified));
      setProgress({
        percent: 100,
        receivedBytes: updateInfo.assetSize ?? 1,
        totalBytes: updateInfo.assetSize ?? 1,
      });
      setStatus('ready_to_install');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : tr('Download abgebrochen.', 'Download cancelled.'));
    }
  }, [isDesktop, bridge, updateInfo]);

  const cancelDownload = useCallback(async () => {
    await bridge?.cancelDesktopUpdateDownload?.().catch(() => {});
    setProgress(null);
    setStatus(updateInfo ? 'available' : 'idle');
  }, [bridge, updateInfo]);

  const installNow = useCallback(async () => {
    setErrorMessage(null);
    if (isAndroid) {
      const targetUrl = updateInfo?.assetUrl || updateInfo?.releaseUrl || GITHUB_RELEASES_URL;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!isDesktop) {
      setStatus('installing');
      await applyPwaUpdate();
      return;
    }

    if (!bridge?.installDesktopUpdate) return;
    setStatus('installing');
    try {
      await onBeforeDesktopInstall?.();
      const res = await bridge.installDesktopUpdate();
      if (!res.ok) {
        setStatus('error');
        setErrorMessage(res.error || tr('Installation fehlgeschlagen.', 'Installation failed.'));
      } else if (res.mode === 'opened_installer' || res.mode === 'opened_release') {
        setStatus('ready_to_install');
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : tr('Installation fehlgeschlagen.', 'Installation failed.'));
    }
  }, [isAndroid, isDesktop, bridge, onBeforeDesktopInstall, updateInfo]);

  const skipVersion = useCallback(
    (version: string) => {
      onSkipVersion(version);
      setBannerDismissed(true);
    },
    [onSkipVersion],
  );

  const isSkipped =
    Boolean(updateInfo) &&
    !updateInfo?.isBuildOnlyUpdate &&
    Boolean(skippedUpdateVersion) &&
    skippedUpdateVersion === updateInfo?.latestVersion;

  const hasVisibleUpdate =
    Boolean(updateInfo) &&
    !isSkipped &&
    (status === 'available' ||
      status === 'downloading' ||
      status === 'ready_to_install' ||
      status === 'installing');

  return {
    isDesktop,
    isAndroid,
    desktopPlatform,
    appVersion,
    status,
    updateInfo,
    progress,
    sha256Verified,
    lastCheckedAt,
    errorMessage,
    bannerDismissed,
    hasVisibleUpdate,
    justUpdatedVersion,
    checkNow,
    downloadAndPrepareDesktop,
    cancelDownload,
    installNow,
    skipVersion,
    dismissBanner: () => setBannerDismissed(true),
    clearJustUpdated: () => setJustUpdatedVersion(null),
  };
}
