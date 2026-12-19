import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowDownCircle,
  BarChart3,
  Bookmark,
  Calendar,
  Compass,
  Dices,
  Globe,
  Link2,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomList,
  MediaItem,
  ReleaseEvent,
  SyncSummary,
  WatchlistEntry,
  WatchStatus,
} from './types/media';
import {
  clearAllEntryNotes,
  computeTasteProfile,
  DEFAULT_SETTINGS,
  getScopedStorageKey,
  activateGuestStorage,
  STORAGE_ERROR_EVENT,
  keepOnlyLetterboxdEntries,
  loadDeletedIds,
  loadEntriesWithDedupeInfo,
  loadSettings,
  recordDeletedId,
  recordDeletedIds,
  saveDeletedIds,
  saveEntries,
  saveSettings,
  unrecordDeletedId,
} from './services/storage';
import { applySyncResult, reviveDeleted } from './utils/libraryChanges';
import { snapshotFingerprint, TOP_FOUR_STAMP_KEY } from './utils/syncSnapshotMerge';
import {
  DEFAULT_CLOUD_SYNC_URL,
  fetchCloudAccount,
  formatShortToken,
  generateSyncCode,
  isValidUserToken,
  mergeCloudSnapshots,
  normalizeUserToken,
  pullCloudSnapshot,
  pushCloudSnapshot,
  AccountGoneError,
  registerCloudAccount,
  type CloudAccountCheckResult,
  type CloudSyncSnapshot,
} from './services/cloudSyncService';
import {
  activateSessionStorage,
  clearStoredSession,
  clearUserScopedLocalData,
  computeUserId,
  hasLegacyLocalData,
  loadStoredSession,
  migrateLegacyDataToUser,
  migrateAnonymousDataToUser,
  migrateUserScopedData,
  readLegacySyncCode,
  saveStoredSession,
  type UserSession,
} from './services/accountService';

const GUEST_MODE_KEY = 'kinovault:guest-mode';

/** Ohne Account gilt die zuletzt gewählte Sprache (Umschalter auf dem Welcome-Screen). */
function storedLanguage(): AppSettings['language'] {
  try {
    return localStorage.getItem('kinovault-language') === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function loggedOutSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, language: storedLanguage() };
}
import {
  createCustomList,
  loadCustomLists,
  loadTopFourIds,
  moveItemInList,
  removeEntryFromAllLists,
  saveCustomLists,
  saveTopFourIds,
  toggleItemInList,
  toggleTopFour,
} from './services/listsStorage';
import {
  createEntryMatcher,
  dedupeMediaList,
  dedupeWatchlistEntries,
  isSameMediaItem,
  mergeMediaItems,
} from './utils/dedupe';
import { formatCountdown, localDate } from './utils/formatters';
import { setUiLanguage, tr, tx } from './utils/i18n';
import { resolveTotalEpisodes, resolveTotalSeasons, totalToSeasonEpisode } from './utils/watchTime';
import { fetchJustWatchDiscoverPage, fetchLiveAnimeDiscover, fetchTmdbDiscover } from './services/mediaApi';
import { syncLetterboxdLive } from './services/letterboxdService';
import { syncAniListLive } from './services/anilistSyncService';
import { DiscoverView } from './components/DiscoverView';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen';
import { usePosterEnricher } from './hooks/usePosterEnricher';
import { useAppUpdater, type DesktopBridgeForUpdater } from './hooks/useAppUpdater';
import { resolveActiveSeason, SEASON_META } from './utils/seasons';
import { isNativeAndroid } from './utils/platform';
import { MobileFunctionMenu, type MobileFunctionMenuAction } from './components/MobileFunctionMenu';

const loadWatchlistView = () => import('./components/WatchlistView');
const loadPickForMeView = () => import('./components/PickForMeView');
const loadReleaseCalendarView = () => import('./components/ReleaseCalendarView');
const loadStatsView = () => import('./components/StatsView');
const loadSearchView = () => import('./components/SearchView');

const WatchlistView = lazy(() => loadWatchlistView().then((m) => ({ default: m.WatchlistView })));
const PickForMeView = lazy(() => loadPickForMeView().then((m) => ({ default: m.PickForMeView })));
const ReleaseCalendarView = lazy(() =>
  loadReleaseCalendarView().then((m) => ({ default: m.ReleaseCalendarView })),
);
const StatsView = lazy(() => loadStatsView().then((m) => ({ default: m.StatsView })));
const SearchView = lazy(() => loadSearchView().then((m) => ({ default: m.SearchView })));

const DetailModal = lazy(() =>
  import('./components/DetailModal').then((m) => ({ default: m.DetailModal })),
);
const LetterboxdModal = lazy(() =>
  import('./components/LetterboxdModal').then((m) => ({ default: m.LetterboxdModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const AddCustomModal = lazy(() =>
  import('./components/AddCustomModal').then((m) => ({ default: m.AddCustomModal })),
);
const UpdateModal = lazy(() =>
  import('./components/UpdateModal').then((m) => ({ default: m.UpdateModal })),
);
const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal })),
);
const OnboardingWizard = lazy(() =>
  import('./components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard })),
);
const RollyMascot = lazy(() =>
  import('./components/RollyMascot').then((m) => ({ default: m.RollyMascot })),
);

type TabId = 'discover' | 'watchlist' | 'pick' | 'calendar' | 'stats' | 'search';

const TAB_LOADERS: Partial<Record<TabId, () => Promise<unknown>>> = {
  watchlist: loadWatchlistView,
  pick: loadPickForMeView,
  calendar: loadReleaseCalendarView,
  stats: loadStatsView,
  search: loadSearchView,
};

function prefetchTab(tabId: TabId): void {
  void TAB_LOADERS[tabId]?.();
}

function TabLoadingSkeleton() {
  return (
    <div className="tab-loading-skeleton" aria-busy="true" aria-label={tr('Ansicht wird geladen…', 'Loading view…')}>
      <div className="tab-loading-skeleton__bar skeleton-box" />
      <div className="media-grid">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="media-card media-card--skeleton" aria-hidden="true">
            <div className="media-card__poster-wrap skeleton-box" />
            <div className="media-card__body">
              <div className="skeleton-line skeleton-line--title" />
              <div className="skeleton-line skeleton-line--meta" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ToastState {
  message: string;
  undoEntry?: WatchlistEntry;
}

interface DesktopBridge extends DesktopBridgeForUpdater {
  platform?: string;
  isMac?: boolean;
  isDesktop?: boolean;
  setMenuLanguage?: (language: string) => void;
  syncDesktopState?: (payload: {
    trayEnabled: boolean;
    globalShortcutEnabled: boolean;
    watching: Array<{ id: string; title: string; progressLabel?: string }>;
    upcoming: Array<{ id: string; title: string; whenLabel: string }>;
    availableUpdateVersion?: string;
  }) => Promise<unknown>;
  writeAutoBackup?: (snapshot: {
    version: number;
    userId?: string;
    exportedAt: string;
    entries: WatchlistEntry[];
    customLists: CustomList[];
    topFourIds: string[];
    settings: AppSettings;
  }) => Promise<unknown>;
  readAutoBackup?: (userId?: string) => Promise<{
    entries?: WatchlistEntry[];
    customLists?: CustomList[];
    topFourIds?: string[];
    settings?: Partial<AppSettings>;
  } | null>;
  sendNotification?: (payload: { title: string; body: string; itemId?: string }) => Promise<unknown>;
  onOpenSettings?: (cb: () => void) => () => void;
  onOpenRolly?: (cb: () => void) => () => void;
  onIncrementEpisode?: (cb: (entryId: string) => void) => () => void;
  onOpenItem?: (cb: (entryId: string) => void) => () => void;
  onQuickRoll?: (cb: () => void) => () => void;
}

function getDesktopBridge(): DesktopBridge | undefined {
  return (window as unknown as { kinovault?: DesktopBridge }).kinovault;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>(
    () => new URLSearchParams(location.search).get('tab') === 'calendar' ? 'calendar' : 'discover',
  );
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_RELEASE_CALENDAR') setActiveTab('calendar');
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const [discoverResetSignal, setDiscoverResetSignal] = useState(0);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    let cancelled = false;
    let handle: { remove: () => Promise<void> } | null = null;

    void CapacitorApp.addListener('backButton', () => {
      const openDialogs = document.querySelectorAll('dialog[open]');
      if (openDialogs.length > 0) {
        const topDialog = openDialogs[openDialogs.length - 1] as HTMLDialogElement;
        topDialog.close();
        return;
      }
      if (
        window.history.state &&
        typeof window.history.state === 'object' &&
        'kvDiscoverFocus' in window.history.state
      ) {
        window.history.back();
        return;
      }
      if (activeTabRef.current !== 'discover') {
        setActiveTab('discover');
        return;
      }
      void CapacitorApp.minimizeApp();
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      cancelled = true;
      void handle?.remove();
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  const [initialAuth] = useState(() => {
    const existing = loadStoredSession();
    if (existing) {
      activateSessionStorage(existing);
    } else {
      activateSessionStorage(null);
    }
    const hasHashToken =
      typeof window !== 'undefined' &&
      /(?:login|sync)=([^&#]+)/.test(window.location.hash);
    const needsAsyncBoot = !existing && (hasHashToken || hasLegacyLocalData());
    let guest = false;
    try {
      guest = !existing && localStorage.getItem(GUEST_MODE_KEY) === 'active';
    } catch {
      // Ignore storage errors
    }
    if (guest) activateGuestStorage();
    return { existing, needsAsyncBoot, guest };
  });

  const [session, setSession] = useState<UserSession | null>(() => initialAuth.existing);
  const [guestMode, setGuestMode] = useState(() => initialAuth.guest);
  const guestModeRef = useRef(initialAuth.guest);
  guestModeRef.current = guestMode;
  const [authBooting, setAuthBooting] = useState<boolean>(() => initialAuth.needsAsyncBoot);
  const [initialAuthError, setInitialAuthError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'error'>('idle');
  const sessionRef = useRef<UserSession | null>(session);
  sessionRef.current = session;

  const [initialBoot] = useState(() =>
    initialAuth.existing || initialAuth.guest
      ? loadEntriesWithDedupeInfo()
      : { entries: [], removedCount: 0 },
  );
  const [entries, setEntries] = useState<WatchlistEntry[]>(() => initialBoot.entries);
  const [customLists, setCustomLists] = useState<CustomList[]>(() =>
    initialAuth.existing || initialAuth.guest ? loadCustomLists() : [],
  );
  const [topFourIds, setTopFourIds] = useState<string[]>(() =>
    initialAuth.existing || initialAuth.guest ? loadTopFourIds() : [],
  );
  const [deletedIds, setDeletedIds] = useState<Record<string, string>>(() =>
    initialAuth.existing || initialAuth.guest ? loadDeletedIds() : {},
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    initialAuth.existing || initialAuth.guest ? loadSettings() : loggedOutSettings(),
  );

  // Modals & Desktop Signals
  const [detailState, setDetailState] = useState<{ item: MediaItem | null; autoPlay: boolean }>({
    item: null,
    autoPlay: false,
  });
  const [letterboxdOpen, setLetterboxdOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customAddOpen, setCustomAddOpen] = useState(false);
  const [updateModalMode, setUpdateModalMode] = useState<'update' | 'changelog' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const [rollyOpenSignal, setRollyOpenSignal] = useState(0);
  const [rollyReady, setRollyReady] = useState(false);
  const [quickRollSignal, setQuickRollSignal] = useState(0);
  const canWriteBackupRef = useRef(initialBoot.entries.length > 0);
  const entriesDirtyRef = useRef(false);
  const entriesSaveTimerRef = useRef<number | null>(null);
  const skipNextCloudPushRef = useRef(false);
  /** Inhalt, den der Server nachweislich hat; spart Schreibzugriffe (KV-Tageskontingent). */
  const syncedFingerprintRef = useRef<string | null>(null);
  const hasMountedSyncEffectRef = useRef(false);
  const lastCloudPullMsRef = useRef(0);
  const lastLocalMutationAtRef = useRef<string>(
    initialAuth.existing || initialAuth.guest
      ? (() => {
          try {
            return localStorage.getItem(getScopedStorageKey('sync-updated-at')) || '';
          } catch {
            return '';
          }
        })()
      : '',
  );
  const markLocalMutation = useCallback((iso?: string) => {
    const ts = iso || new Date().toISOString();
    lastLocalMutationAtRef.current = ts;
    if (sessionRef.current) {
      try {
        localStorage.setItem(getScopedStorageKey('sync-updated-at'), ts);
      } catch {
        // Ignore storage errors
      }
    }
    return ts;
  }, []);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const customListsRef = useRef(customLists);
  customListsRef.current = customLists;
  const topFourIdsRef = useRef(topFourIds);
  topFourIdsRef.current = topFourIds;
  const deletedIdsRef = useRef(deletedIds);
  deletedIdsRef.current = deletedIds;
  setUiLanguage(settings.language);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    if (bridge.isMac) {
      document.documentElement.dataset.platform = 'macos';
    }
    let cancelled = false;

    if (initialAuth.existing && initialBoot.entries.length === 0 && bridge.readAutoBackup) {
      bridge
        .readAutoBackup(initialAuth.existing.userId)
        .then((snap) => {
          if (cancelled || !snap || !Array.isArray(snap.entries) || snap.entries.length === 0) {
            return;
          }
          const { entries: cleaned } = dedupeWatchlistEntries(snap.entries);
          setEntries(cleaned);
          if (Array.isArray(snap.customLists)) setCustomLists(snap.customLists);
          if (Array.isArray(snap.topFourIds)) setTopFourIds(snap.topFourIds);
          if (snap.settings) setSettings((prev) => ({ ...prev, ...snap.settings }));
          setToast({ message: tr(`Auto-Backup wiederhergestellt: ${cleaned.length} Titel ✓`, `Auto-backup restored: ${cleaned.length} titles ✓`) });
        })
        .catch(() => {
          // Ignore backup read errors
        })
        .finally(() => {
          canWriteBackupRef.current = true;
        });
    } else {
      canWriteBackupRef.current = true;
    }

    const unsubs = [
      bridge.onOpenSettings?.(() => setSettingsOpen(true)),
      bridge.onOpenRolly?.(() => {
        setSettings((prev) => (prev.mascotEnabled ? prev : { ...prev, mascotEnabled: true }));
        setRollyOpenSignal((n) => n + 1);
      }),
      bridge.onIncrementEpisode?.((entryId) => {
        if (typeof entryId === 'string') handleIncrementEpisodeRef.current(entryId);
      }),
      bridge.onOpenItem?.((entryId) => {
        const found =
          entriesRef.current.find((e) => e.id === entryId) ??
          liveDiscoverPoolRef.current.find((m) => m.id === entryId);
        if (found) openDetailRef.current(found);
      }),
      bridge.onQuickRoll?.(() => {
        setActiveTab('pick');
        setQuickRollSignal((n) => n + 1);
      }),
    ];

    return () => {
      cancelled = true;
      for (const unsub of unsubs) unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live Discovery Data
  const [liveAnimeTrending, setLiveAnimeTrending] = useState<MediaItem[]>([]);
  const [liveAnimeUpcoming, setLiveAnimeUpcoming] = useState<MediaItem[]>([]);
  const [liveAnimeAiring, setLiveAnimeAiring] = useState<ReleaseEvent[]>([]);
  const [liveTmdbTrending, setLiveTmdbTrending] = useState<MediaItem[]>([]);
  const [liveTmdbUpcoming, setLiveTmdbUpcoming] = useState<MediaItem[]>([]);
  const [liveJustWatchDiscover, setLiveJustWatchDiscover] = useState<MediaItem[]>([]);
  const [liveJustWatchCursor, setLiveJustWatchCursor] = useState<string | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [quickSyncing, setQuickSyncing] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, undoEntry?: WatchlistEntry) => {
    setToast({ message, undoEntry });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (initialBoot.cleanupSummary) {
      const { removedCount, clearedNotesCount } = initialBoot.cleanupSummary;
      showToast(
        tr(`Bibliothek bereinigt: ${removedCount} Demo-/Test-Einträge & ${clearedNotesCount} Reviews entfernt ✓`, `Library cleaned: removed ${removedCount} demo/test entries & ${clearedNotesCount} reviews ✓`),
      );
    } else if (initialBoot.removedCount > 0) {
      showToast(
        tr(
          `${initialBoot.removedCount} doppelte ${initialBoot.removedCount === 1 ? 'Serie' : 'Serien / Titel'} automatisch zusammengeführt ✓`,
          `Automatically merged ${initialBoot.removedCount} duplicate ${initialBoot.removedCount === 1 ? 'series' : 'series / titles'} ✓`,
        ),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Defer RollyMascot bundle until idle after initial paint (or immediately when triggered via shortcut)
  useEffect(() => {
    if (rollyOpenSignal > 0) {
      setRollyReady(true);
      return;
    }
    if (rollyReady) return;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(() => setRollyReady(true), { timeout: 900 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = globalThis.setTimeout(() => setRollyReady(true), 500);
    return () => globalThis.clearTimeout(timer);
  }, [rollyReady, rollyOpenSignal]);

  useEffect(() => {
    const onStorageError = () =>
      setToast({
        message: tx(
          settingsRef.current.language,
          'Speicher voll: Änderungen konnten auf diesem Gerät nicht gesichert werden.',
          'Storage full: changes could not be saved on this device.',
        ),
      });
    window.addEventListener(STORAGE_ERROR_EVENT, onStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onStorageError);
  }, []);

  const cancelPendingSaves = useCallback(() => {
    if (entriesSaveTimerRef.current !== null) {
      window.clearTimeout(entriesSaveTimerRef.current);
      entriesSaveTimerRef.current = null;
    }
    entriesDirtyRef.current = false;
  }, []);

  // Persist entries (debounced 300ms to avoid main-thread lag during rapid updates, flushed on hide/exit)
  useEffect(() => {
    if (!sessionRef.current && !guestModeRef.current) return;
    entriesDirtyRef.current = true;
    entriesSaveTimerRef.current = window.setTimeout(() => {
      entriesSaveTimerRef.current = null;
      if (!sessionRef.current && !guestModeRef.current) return;
      saveEntries(entriesRef.current);
      entriesDirtyRef.current = false;
    }, 300);
    return () => {
      if (entriesSaveTimerRef.current !== null) {
        window.clearTimeout(entriesSaveTimerRef.current);
        entriesSaveTimerRef.current = null;
      }
    };
  }, [entries]);

  useEffect(() => {
    const flushEntries = () => {
      if (!entriesDirtyRef.current || (!sessionRef.current && !guestModeRef.current)) return;
      saveEntries(entriesRef.current);
      entriesDirtyRef.current = false;
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushEntries();
      }
    };
    window.addEventListener('pagehide', flushEntries);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushEntries);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushEntries();
    };
  }, []);

  useEffect(() => {
    if (!sessionRef.current && !guestModeRef.current) return;
    saveCustomLists(customLists);
  }, [customLists]);

  useEffect(() => {
    if (!sessionRef.current && !guestModeRef.current) return;
    saveTopFourIds(topFourIds);
  }, [topFourIds]);

  // Debounced atomic macOS/Windows file backup (scoped per userId)
  useEffect(() => {
    const bridge = getDesktopBridge();
    const activeUserId = session?.userId;
    if (!bridge?.writeAutoBackup || !canWriteBackupRef.current || !activeUserId) return;
    const timer = setTimeout(() => {
      void bridge.writeAutoBackup?.({
        version: 2,
        userId: activeUserId,
        exportedAt: new Date().toISOString(),
        entries,
        customLists,
        topFourIds,
        settings,
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [session?.userId, entries, customLists, topFourIds, settings]);

  const accountOpenRef = useRef(accountOpen);
  accountOpenRef.current = accountOpen;
  const accountGoneRef = useRef<(token: string) => void>(() => {});

  const performCloudSync = useCallback(
    async (overrideCode?: string, overrideUrl?: string) => {
      const activeSession = sessionRef.current;
      const code = normalizeUserToken(
        overrideCode ?? activeSession?.token ?? settingsRef.current.cloudSyncCode,
      );
      const url =
        overrideUrl ?? activeSession?.cloudUrl ?? (settingsRef.current.cloudSyncUrl || DEFAULT_CLOUD_SYNC_URL);
      if (!code || !isValidUserToken(code)) return;

      setCloudSyncStatus('syncing');
      try {
        const localSnap: CloudSyncSnapshot = {
          version: 2,
          updatedAt: lastLocalMutationAtRef.current || new Date(0).toISOString(),
          entries: entriesRef.current,
          customLists: customListsRef.current,
          topFourIds: topFourIdsRef.current,
          deletedIds: deletedIdsRef.current,
          settings: settingsRef.current,
          profile: activeSession
            ? {
                displayName: activeSession.displayName,
                createdAt: activeSession.createdAt,
              }
            : undefined,
        };

        const pulled = await pullCloudSnapshot(url, code);
        const includeKeys = settingsRef.current.cloudSyncIncludeApiKeys;
        const mergedLocal =
          pulled.exists && pulled.snapshot
            ? mergeCloudSnapshots(localSnap, pulled.snapshot, { includeApiKeys: includeKeys })
            : localSnap;

        const remote = pulled.exists ? pulled.snapshot : undefined;
        const unchanged =
          remote &&
          snapshotFingerprint(mergedLocal, includeKeys) ===
            snapshotFingerprint(mergeCloudSnapshots(remote, remote, { includeApiKeys: includeKeys }), includeKeys);
        const finalSnap = unchanged
          ? { ...mergedLocal, updatedAt: remote.updatedAt }
          : await pushCloudSnapshot(url, code, mergedLocal, includeKeys);
        syncedFingerprintRef.current = snapshotFingerprint(finalSnap, includeKeys);
        // Logout oder Kontowechsel während des Syncs: Ergebnis gehört nicht mehr hierher
        if (sessionRef.current?.userId !== activeSession?.userId) return;

        if (sessionRef.current && finalSnap.profile?.displayName !== undefined) {
          const cloudName = finalSnap.profile.displayName.trim();
          if (cloudName !== sessionRef.current.displayName) {
            const updatedSess: UserSession = { ...sessionRef.current, displayName: cloudName };
            sessionRef.current = updatedSess;
            setSession(updatedSess);
            saveStoredSession(updatedSess);
          }
        }

        // Änderungen, die während der Requests passiert sind, nicht überschreiben
        const changedMeanwhile =
          entriesRef.current !== localSnap.entries ||
          customListsRef.current !== localSnap.customLists ||
          topFourIdsRef.current !== localSnap.topFourIds ||
          deletedIdsRef.current !== localSnap.deletedIds ||
          settingsRef.current !== localSnap.settings;
        const applied = changedMeanwhile
          ? mergeCloudSnapshots(
              {
                ...localSnap,
                updatedAt: new Date().toISOString(),
                entries: entriesRef.current,
                customLists: customListsRef.current,
                topFourIds: topFourIdsRef.current,
                deletedIds: deletedIdsRef.current,
                settings: settingsRef.current,
              },
              finalSnap,
              { includeApiKeys: includeKeys },
            )
          : finalSnap;

        // Bei eingemischten Änderungen muss der Push-Effekt sie noch hochladen
        skipNextCloudPushRef.current = !changedMeanwhile;
        markLocalMutation(applied.updatedAt);
        setEntries(applied.entries);
        setCustomLists(applied.customLists);
        setTopFourIds(applied.topFourIds);
        if (applied.deletedIds) {
          setDeletedIds(applied.deletedIds);
          saveDeletedIds(applied.deletedIds);
        }
        setSettings((prev) => ({
          ...prev,
          ...(applied.settings ?? {}),
          cloudSyncEnabled: true,
          cloudSyncCode: code,
          cloudSyncUrl: url,
          cloudSyncLastAt: new Date().toISOString(),
        }));
        lastCloudPullMsRef.current = Date.now();
        setCloudSyncStatus('idle');
      } catch (err) {
        setCloudSyncStatus('error');
        if (err instanceof AccountGoneError) accountGoneRef.current(code);
        throw err;
      }
    },
    [markLocalMutation],
  );

  const performCloudSyncRef = useRef(performCloudSync);
  performCloudSyncRef.current = performCloudSync;

  const activateAuthenticatedSession = useCallback(
    async (
      nextSession: UserSession,
      cloudResult?: CloudAccountCheckResult,
      isNewAccount = false,
    ) => {
      // Offene Gast-Änderungen sichern (z. B. Login-Link während des Gast-Modus)
      if (guestModeRef.current) saveEntries(entriesRef.current);
      cancelPendingSaves();
      // Gast-Daten liegen auch nach dem Verlassen des Gast-Modus noch unter den anon-Keys
      if (isNewAccount) {
        migrateAnonymousDataToUser(nextSession.userId);
      }
      syncedFingerprintRef.current = null;
      activateSessionStorage(nextSession);
      saveStoredSession(nextSession);
      localStorage.setItem('kinovault-cleaned-v1', 'done');

      sessionRef.current = nextSession;
      setSession(nextSession);
      guestModeRef.current = false;
      setGuestMode(false);
      try {
        localStorage.removeItem(GUEST_MODE_KEY);
      } catch {
        // Ignore storage errors
      }
      canWriteBackupRef.current = true;

      let preferredLang: 'de' | 'en' = 'de';
      try {
        if (localStorage.getItem('kinovault-language') === 'en') preferredLang = 'en';
      } catch {
        // Ignore storage errors
      }

      if (cloudResult?.exists && cloudResult.snapshot) {
        const snap = cloudResult.snapshot;
        const nextSettings: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...(snap.settings ?? {}),
          onboardingCompleted: true,
          cloudSyncEnabled: true,
          cloudSyncCode: nextSession.token,
          cloudSyncUrl: nextSession.cloudUrl,
          cloudSyncLastAt: new Date().toISOString(),
        };
        const { entries: cleaned } = dedupeWatchlistEntries(snap.entries ?? []);
        saveEntries(cleaned);
        saveCustomLists(snap.customLists ?? []);
        saveTopFourIds(snap.topFourIds ?? []);
        saveDeletedIds(snap.deletedIds ?? {});
        saveSettings(nextSettings);

        skipNextCloudPushRef.current = true;
        markLocalMutation(snap.updatedAt || new Date().toISOString());
        entriesRef.current = cleaned;
        customListsRef.current = snap.customLists ?? [];
        topFourIdsRef.current = snap.topFourIds ?? [];
        deletedIdsRef.current = snap.deletedIds ?? {};
        settingsRef.current = nextSettings;
        setEntries(cleaned);
        setCustomLists(snap.customLists ?? []);
        setTopFourIds(snap.topFourIds ?? []);
        setDeletedIds(snap.deletedIds ?? {});
        setSettings(nextSettings);
        lastCloudPullMsRef.current = Date.now();
        setCloudSyncStatus('idle');
      } else {
        const booted = loadEntriesWithDedupeInfo();
        const loadedLists = loadCustomLists();
        const loadedTop4 = loadTopFourIds();
        const loadedDeleted = loadDeletedIds();
        const baseSettings = loadSettings();
        const loadedSettings: AppSettings = {
          ...baseSettings,
          language: isNewAccount ? preferredLang : baseSettings.language,
          onboardingCompleted: isNewAccount ? false : true,
          cloudSyncEnabled: true,
          cloudSyncCode: nextSession.token,
          cloudSyncUrl: nextSession.cloudUrl,
        };
        saveSettings(loadedSettings);

        if (isNewAccount) {
          markLocalMutation();
        } else {
          try {
            lastLocalMutationAtRef.current =
              localStorage.getItem(getScopedStorageKey('sync-updated-at')) || '';
          } catch {
            lastLocalMutationAtRef.current = '';
          }
        }

        skipNextCloudPushRef.current = true;
        entriesRef.current = booted.entries;
        customListsRef.current = loadedLists;
        topFourIdsRef.current = loadedTop4;
        deletedIdsRef.current = loadedDeleted;
        settingsRef.current = loadedSettings;
        setEntries(booted.entries);
        setCustomLists(loadedLists);
        setTopFourIds(loadedTop4);
        setDeletedIds(loadedDeleted);
        setSettings(loadedSettings);

        void performCloudSyncRef.current(nextSession.token, nextSession.cloudUrl).catch(() => {
          // Silent background sync if offline
        });
      }
    },
    [cancelPendingSaves, markLocalMutation],
  );

  const enterGuestMode = useCallback(() => {
    cancelPendingSaves();
    activateGuestStorage();
    // Neue Gäste haben keine Alt-Daten: die einmalige Bereinigung darf sie nicht treffen
    try {
      localStorage.setItem('kinovault-cleaned-v1', 'done');
    } catch {
      // Ignore storage errors
    }
    const { entries: guestEntries } = loadEntriesWithDedupeInfo();
    const guestLists = loadCustomLists();
    const guestTop4 = loadTopFourIds();
    const guestDeleted = loadDeletedIds();
    // Die Wahl auf dem Welcome-Screen ist neuer als gespeicherte Gast-Einstellungen
    const guestSettings: AppSettings = { ...loadSettings(), language: storedLanguage() };
    saveSettings(guestSettings);
    entriesRef.current = guestEntries;
    customListsRef.current = guestLists;
    topFourIdsRef.current = guestTop4;
    deletedIdsRef.current = guestDeleted;
    settingsRef.current = guestSettings;
    setEntries(guestEntries);
    setCustomLists(guestLists);
    setTopFourIds(guestTop4);
    setDeletedIds(guestDeleted);
    setSettings(guestSettings);
    guestModeRef.current = true;
    setGuestMode(true);
    try {
      localStorage.setItem(GUEST_MODE_KEY, 'active');
    } catch {
      // Ignore storage errors
    }
    setInitialAuthError(null);
  }, [cancelPendingSaves]);

  const leaveGuestMode = useCallback(() => {
    saveEntries(entriesRef.current);
    cancelPendingSaves();
    activateSessionStorage(null);
    guestModeRef.current = false;
    setGuestMode(false);
    try {
      localStorage.removeItem(GUEST_MODE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [cancelPendingSaves]);

  const handleLogout = useCallback(
    (wipeLocalData: boolean) => {
      cancelPendingSaves();
      const prevUserId = sessionRef.current?.userId;
      activateSessionStorage(null);
      clearStoredSession();
      if (wipeLocalData && prevUserId) {
        clearUserScopedLocalData(prevUserId);
      }
      sessionRef.current = null;
      lastLocalMutationAtRef.current = '';
      hasMountedSyncEffectRef.current = false;
      setSession(null);
      setEntries([]);
      setCustomLists([]);
      setTopFourIds([]);
      setDeletedIds({});
      setSettings(loggedOutSettings());
      setCloudSyncStatus('idle');
      setAccountOpen(false);
      setSettingsOpen(false);
    },
    [cancelPendingSaves],
  );

  accountGoneRef.current = (token: string) => {
    // Im Account-Dialog laufen Löschen/Rotation selbst; veraltete Requests ignorieren
    if (accountOpenRef.current || sessionRef.current?.token !== token) return;
    saveEntries(entriesRef.current);
    handleLogout(false);
    setInitialAuthError(
      tr('Dieser Account wurde gelöscht oder sein Token ersetzt. Melde dich mit dem neuen Token an.', 'This account was deleted or its token was replaced. Sign in with the new token.'),
    );
  };

  const handleUpdateDisplayName = useCallback(
    (rawName: string) => {
      const active = sessionRef.current;
      if (!active) return;
      const cleanName = rawName.trim().slice(0, 32);
      const next: UserSession = { ...active, displayName: cleanName };
      sessionRef.current = next;
      setSession(next);
      saveStoredSession(next);
      markLocalMutation();
      void performCloudSyncRef.current(next.token, next.cloudUrl).catch(() => {});
    },
    [markLocalMutation],
  );

  const handleRotateToken = useCallback(
    async (nextSession: UserSession) => {
      const prevUserId = sessionRef.current?.userId;
      cancelPendingSaves();
      if (prevUserId && prevUserId !== nextSession.userId) {
        migrateUserScopedData(prevUserId, nextSession.userId);
      }
      activateSessionStorage(nextSession);
      saveStoredSession(nextSession);
      sessionRef.current = nextSession;
      setSession(nextSession);
      setSettings((prev) => ({
        ...prev,
        cloudSyncEnabled: true,
        cloudSyncCode: nextSession.token,
        cloudSyncUrl: nextSession.cloudUrl,
      }));
    },
    [cancelPendingSaves],
  );

  // Auth Bootstrap: #login= / #sync= Hash URL, Legacy-Data Migration, and Background Cloud Sync
  useEffect(() => {
    let cancelled = false;

    const bootstrapAuth = async () => {
      const hashMatch = window.location.hash.match(/(?:login|sync)=([^&#]+)/);
      if (hashMatch) {
        let decoded = hashMatch[1];
        try {
          decoded = decodeURIComponent(hashMatch[1]);
        } catch {
          // Keep raw segment if malformed percent-encoding
        }
        const rawCode = normalizeUserToken(decoded);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        if (!isValidUserToken(rawCode)) {
          const invalidMsg = tr('Ungültiger KinoVault Login-Link (Token-Format ungültig).', 'Invalid KinoVault login link (invalid token format).');
          if (!cancelled) {
            if (sessionRef.current) setToast({ message: invalidMsg });
            else setInitialAuthError(invalidMsg);
          }
        } else {
          try {
            const targetUrl = sessionRef.current?.cloudUrl || DEFAULT_CLOUD_SYNC_URL;
            const check = await fetchCloudAccount(targetUrl, rawCode);
            if (!check.exists) {
              const notFoundMsg =
                tr('Kein Account mit diesem Token gefunden. Prüfe den Link oder erstelle einen neuen Account.', 'No account found for this token. Check the link or create a new account.');
              if (!cancelled) {
                if (sessionRef.current) setToast({ message: notFoundMsg });
                else setInitialAuthError(notFoundMsg);
              }
            } else {
              const uid = check.userId || (await computeUserId(rawCode));
              const nextSess: UserSession = {
                token: rawCode,
                userId: uid,
                displayName: check.profile?.displayName?.trim() || '',
                createdAt: check.profile?.createdAt || new Date().toISOString(),
                cloudUrl: targetUrl,
              };
              const current = sessionRef.current;
              const confirmed =
                !current ||
                current.token === rawCode ||
                window.confirm(
                  tx(
                    settingsRef.current.language,
                    'Dieser Link meldet dich mit einem ANDEREN KinoVault-Account an.\n\nÖffne ihn nur, wenn er von dir selbst stammt. Ohne dein bisheriges Token kommst du nicht mehr in deinen jetzigen Account.\n\nAccount wechseln?',
                    'This link signs you in to a DIFFERENT KinoVault account.\n\nOnly continue if you created it yourself. Without your current token you cannot get back into your current account.\n\nSwitch account?',
                  ),
                );
              if (!cancelled && confirmed) {
                setInitialAuthError(null);
                await activateAuthenticatedSession(nextSess, check);
                setToast({ message: tr('Mit KinoVault User-Token angemeldet & synchronisiert ✓', 'Signed in with KinoVault user token & synced ✓') });
              }
            }
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : tr('Token-Login fehlgeschlagen.', 'Token login failed.');
            if (!cancelled) {
              if (sessionRef.current) setToast({ message: errMsg });
              else setInitialAuthError(errMsg);
            }
          } finally {
            if (!cancelled) setAuthBooting(false);
          }
          return;
        }
      }

      if (!sessionRef.current && hasLegacyLocalData()) {
        const legacyCode = readLegacySyncCode();
        const token = isValidUserToken(legacyCode)
          ? normalizeUserToken(legacyCode)
          : generateSyncCode();
        const userId = await computeUserId(token);
        migrateLegacyDataToUser(userId);
        const migratedSess: UserSession = {
          token,
          userId,
          displayName: '',
          createdAt: new Date().toISOString(),
          cloudUrl: DEFAULT_CLOUD_SYNC_URL,
        };
        if (!cancelled) {
          await activateAuthenticatedSession(migratedSess);
          void registerCloudAccount(DEFAULT_CLOUD_SYNC_URL, token, {
            snapshot: {
              version: 2,
              updatedAt: new Date().toISOString(),
              entries: entriesRef.current,
              customLists: customListsRef.current,
              topFourIds: topFourIdsRef.current,
              deletedIds: deletedIdsRef.current,
              settings: settingsRef.current,
            },
            includeApiKeys: settingsRef.current.cloudSyncIncludeApiKeys,
          }).catch(() => {});
          setToast({
            message:
              tr('Bestehende Daten wurden automatisch in deinen neuen User-Token-Account übernommen ✓', 'Your existing data was moved into your new user token account ✓'),
          });
        }
      } else if (sessionRef.current) {
        void performCloudSyncRef.current().catch(() => {
          // Silent background pull error on offline startup
        });
      }

      if (!cancelled) setAuthBooting(false);
    };

    void bootstrapAuth();

    const triggerRefreshPull = () => {
      if (!sessionRef.current) return;
      if (Date.now() - lastCloudPullMsRef.current < 15000) return;
      void performCloudSyncRef.current().catch(() => {
        // Silent background error
      });
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') triggerRefreshPull();
    };
    window.addEventListener('online', triggerRefreshPull);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.removeEventListener('online', triggerRefreshPull);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activateAuthenticatedSession]);

  const syncableSettingsKey = useMemo(() => {
    const { cloudSyncLastAt: _lastAt, ...rest } = settings;
    return JSON.stringify(rest);
  }, [settings]);

  // Debounced live Cloud-Sync push after local edits (always active when logged in)
  useEffect(() => {
    if (!session) {
      hasMountedSyncEffectRef.current = false;
      return;
    }
    if (!hasMountedSyncEffectRef.current) {
      hasMountedSyncEffectRef.current = true;
      return;
    }
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }

    const includeKeys = settingsRef.current.cloudSyncIncludeApiKeys;
    const fingerprint = snapshotFingerprint(
      {
        version: 2,
        updatedAt: '',
        entries,
        customLists,
        topFourIds,
        deletedIds,
        settings: settingsRef.current,
        profile: { displayName: session.displayName },
      },
      includeKeys,
    );
    // Keine inhaltliche Änderung (z. B. nur neu geladen): nichts hochladen
    if (fingerprint === syncedFingerprintRef.current) return;

    const mutationAt = markLocalMutation();

    const timer = setTimeout(() => {
      const code = session.token;
      const url = session.cloudUrl || DEFAULT_CLOUD_SYNC_URL;
      const currentSettings = settingsRef.current;
      const snap: CloudSyncSnapshot = {
        version: 2,
        updatedAt: mutationAt,
        entries,
        customLists,
        topFourIds,
        deletedIds,
        settings: currentSettings,
        profile: {
          displayName: session.displayName,
          createdAt: session.createdAt,
        },
      };
      setCloudSyncStatus('syncing');
      // Während der Upload läuft, ist der Serverstand unbekannt
      syncedFingerprintRef.current = null;
      void pushCloudSnapshot(url, code, snap, currentSettings.cloudSyncIncludeApiKeys)
        .then((pushed) => {
          syncedFingerprintRef.current = fingerprint;
          setCloudSyncStatus('idle');
          markLocalMutation(pushed.updatedAt || mutationAt);
          setSettings((prev) => ({ ...prev, cloudSyncLastAt: new Date().toISOString() }));
        })
        .catch((err) => {
          setCloudSyncStatus('error');
          if (err instanceof AccountGoneError) accountGoneRef.current(code);
        });
    }, 1500);

    return () => clearTimeout(timer);
  }, [session, entries, customLists, topFourIds, deletedIds, syncableSettingsKey, markLocalMutation]);

  const activeSeason = useMemo(() => resolveActiveSeason(settings), [settings]);

  useEffect(() => {
    saveSettings(settings);
    document.documentElement.lang = settings.language === 'en' ? 'en' : 'de';
    getDesktopBridge()?.setMenuLanguage?.(settings.language);
    const meta = document.querySelector('meta[name="color-scheme"]');
    const themeColors = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    if (settings.theme === 'dark' || settings.theme === 'light') {
      document.documentElement.dataset.theme = settings.theme;
      if (meta) meta.setAttribute('content', settings.theme);
      themeColors.forEach((themeColor) => {
        themeColor.content = settings.theme === 'light' ? '#f5f4ef' : '#090b10';
      });
    } else {
      delete document.documentElement.dataset.theme;
      if (meta) meta.setAttribute('content', 'dark light');
      themeColors.forEach((themeColor) => {
        themeColor.content = themeColor.media.includes('light') ? '#f5f4ef' : '#090b10';
      });
    }
    if (activeSeason !== 'none') {
      document.documentElement.dataset.season = activeSeason;
    } else {
      delete document.documentElement.dataset.season;
    }
  }, [settings, activeSeason]);

  // Fetch live AniList & optional TMDB discovery feeds
  useEffect(() => {
    let cancelled = false;
    setLoadingLive(true);

    const tasks: Promise<void>[] = [
      fetchLiveAnimeDiscover().then((res) => {
        if (cancelled) return;
        setLiveAnimeTrending(res.trending);
        setLiveAnimeUpcoming(res.upcoming);
        setLiveAnimeAiring(res.airingEvents);
        // Hydrate any curated anime entries in user's library with fresh live AniList cover/banner URLs
        if (Object.keys(res.hydratedById).length > 0) {
          setEntries((prev) => {
            let changed = false;
            const next = prev.map((entry) => {
              if (!entry.anilistId) return entry;
              const live = res.hydratedById[entry.anilistId];
              if (!live) return entry;
              const nextPoster = live.posterUrl || entry.posterUrl;
              const nextBackdrop = live.backdropUrl || entry.backdropUrl;
              const nextTrailer = live.trailerYoutubeId || entry.trailerYoutubeId;
              const nextEp = live.nextEpisode || entry.nextEpisode;
              if (
                nextPoster === entry.posterUrl &&
                nextBackdrop === entry.backdropUrl &&
                nextTrailer === entry.trailerYoutubeId &&
                nextEp === entry.nextEpisode
              ) {
                return entry;
              }
              changed = true;
              return {
                ...entry,
                posterUrl: nextPoster,
                backdropUrl: nextBackdrop,
                trailerYoutubeId: nextTrailer,
                nextEpisode: nextEp,
              };
            });
            return changed ? next : prev;
          });
        }
      }),
      fetchJustWatchDiscoverPage({
        kind: 'movies_tv',
        region: settings.region,
        page: 1,
      }).then((res) => {
        if (cancelled) return;
        setLiveJustWatchDiscover(res.items);
        setLiveJustWatchCursor(res.nextCursor);
      }),
    ];

    if (settings.tmdbApiKey.trim()) {
      tasks.push(
        fetchTmdbDiscover(settings.tmdbApiKey, settings.region).then((res) => {
          if (cancelled) return;
          setLiveTmdbTrending(res.trending);
          setLiveTmdbUpcoming(res.upcoming);
        }),
      );
    } else {
      setLiveTmdbTrending([]);
      setLiveTmdbUpcoming([]);
    }

    Promise.allSettled(tasks).finally(() => {
      if (!cancelled) setLoadingLive(false);
    });

    return () => {
      cancelled = true;
    };
  }, [settings.tmdbApiKey, settings.region]);

  // Auto-sync Letterboxd & AniList on startup if enabled (sequential so merges never clobber)
  useEffect(() => {
    const runLb = settings.letterboxdAutoSync && Boolean(settings.letterboxdUsername.trim());
    const runAl = settings.anilistAutoSync && Boolean(settings.anilistUsername.trim());
    if (!runLb && !runAl) return;

    let cancelled = false;
    (async () => {
      let current = entries;
      const notices: string[] = [];

      if (runLb) {
        try {
          const { entries: merged, summary } = await syncLetterboxdLive(settings.letterboxdUsername, current, {
            importReviews: settings.letterboxdImportReviews,
          });
          if (cancelled) return;
          current = merged;
          setSettings((prev) => ({ ...prev, letterboxdLastSync: new Date().toISOString() }));
          if (summary.added > 0) notices.push(`Letterboxd +${summary.added}`);
        } catch {
          // Silent fail on background startup auto-sync
        }
      }

      if (runAl) {
        try {
          const { entries: merged, summary, resolvedUsername } = await syncAniListLive(
            settings.anilistUsername,
            current,
          );
          if (cancelled) return;
          current = merged;
          setSettings((prev) => ({
            ...prev,
            anilistUsername: resolvedUsername,
            anilistLastSync: new Date().toISOString(),
          }));
          if (summary.added > 0) notices.push(`AniList +${summary.added}`);
        } catch {
          // Silent fail on background startup auto-sync
        }
      }

      if (!cancelled) {
        if (current !== entries) {
          setEntries((prev) => applySyncResult(prev, entries, current, loadDeletedIds()));
        }
        if (notices.length > 0) {
          showToast(tr(`Auto-Sync: ${notices.join(' · ')} neue Titel synchronisiert.`, `Auto-sync: ${notices.join(' · ')} new titles synced.`));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Run only once on mount when auto-sync is enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const profile = useMemo(() => computeTasteProfile(entries), [entries]);

  const patchEntryById = useCallback((id: string, patch: Partial<WatchlistEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const { prioritizeEntry, repairBrokenPoster, enrichingCount } = usePosterEnricher(
    entries,
    settings,
    patchEntryById,
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeRatingSource = useCallback(
    (source: AppSettings['preferredRatingSource']) => {
      updateSettings({ preferredRatingSource: source });
    },
    [updateSettings],
  );
  const handleOpenCustomAdd = useCallback(() => setCustomAddOpen(true), []);
  const handleOpenLetterboxd = useCallback(() => setLetterboxdOpen(true), []);
  const handleGoSearch = useCallback(() => setActiveTab('search'), []);
  const handleGoPickForMe = useCallback(() => setActiveTab('pick'), []);

  const updater = useAppUpdater({
    autoCheckUpdates: settings.autoCheckUpdates,
    skippedUpdateVersion: settings.skippedUpdateVersion,
    onSkipVersion: (ver) => updateSettings({ skippedUpdateVersion: ver }),
    onBeforeDesktopInstall: async () => {
      const bridge = getDesktopBridge();
      if (bridge?.writeAutoBackup && canWriteBackupRef.current) {
        await bridge.writeAutoBackup({
          version: 2,
          exportedAt: new Date().toISOString(),
          entries: entriesRef.current,
          customLists: customListsRef.current,
          topFourIds: topFourIdsRef.current,
          settings: settingsRef.current,
        });
      }
    },
    onOpenUpdateModal: () => setUpdateModalMode('update'),
  });

  const matchEntry = useMemo(() => createEntryMatcher(entries), [entries]);
  const findEntryForItem = useCallback(
    (item: MediaItem | null) => matchEntry(item),
    [matchEntry],
  );

  const upsertEntry = useCallback(
    (item: MediaItem, patch: Partial<WatchlistEntry>) => {
      const now = new Date().toISOString();
      setEntries((prev) => {
        const idx = prev.findIndex((e) => isSameMediaItem(e, item));

        if (idx >= 0) {
          const existingId = prev[idx].id;
          unrecordDeletedId(existingId);
          const updated = [...prev];
          const mergedBase = mergeMediaItems(updated[idx], item);
          updated[idx] = {
            ...updated[idx],
            ...mergedBase,
            ...patch,
            id: existingId,
            updatedAt: now,
          };
          return updated;
        }

        unrecordDeletedId(item.id);
        const created: WatchlistEntry = {
          ...item,
          watchStatus: patch.watchStatus ?? 'watchlist',
          watchedEpisodes: patch.watchedEpisodes ?? 0,
          addedAt: now,
          updatedAt: now,
          ...patch,
        };
        return [created, ...prev];
      });
    },
    [],
  );

  const handleQuickAdd = useCallback(
    (item: MediaItem) => {
      upsertEntry(item, { watchStatus: 'watchlist' });
      showToast(tr(`„${item.title}“ zur Watchlist hinzugefügt.`, `Added “${item.title}” to your watchlist.`));
    },
    [upsertEntry, showToast],
  );

  const handleToggleWatched = useCallback(
    (item: MediaItem) => {
      const existing = findEntryForItem(item);
      if (existing?.watchStatus === 'watched') {
        upsertEntry(existing, { watchStatus: 'watchlist' });
        showToast(tr(`„${item.title}“ zurück auf Watchlist verschoben.`, `Moved “${item.title}” back to your watchlist.`));
      } else {
        upsertEntry(existing ?? item, {
          watchStatus: 'watched',
          watchedAt: localDate(),
          watchedEpisodes: item.episodes ?? (item.mediaType === 'movie' ? 1 : existing?.watchedEpisodes ?? 1),
        });
        showToast(tr(`„${item.title}“ als gesehen markiert ✓`, `Marked “${item.title}” as watched ✓`));
      }
    },
    [findEntryForItem, upsertEntry, showToast],
  );

  const handleIncrementEpisode = useCallback(
    (entryId: string) => {
      const entry = entries.find((e) => e.id === entryId);
      if (!entry) return;
      const totalEps = resolveTotalEpisodes(entry);
      const totalSeasons = resolveTotalSeasons(entry);
      const nextEp = totalEps ? Math.min(totalEps, entry.watchedEpisodes + 1) : entry.watchedEpisodes + 1;
      const completed = Boolean(totalEps && nextEp >= totalEps);
      const nextPos = totalToSeasonEpisode({
        watchedTotal: nextEp,
        seasonEpisodes: entry.seasonEpisodes,
        totalEpisodes: totalEps,
        totalSeasons,
        mediaType: entry.mediaType,
      });
      upsertEntry(entry, {
        watchedEpisodes: nextEp,
        currentSeason: nextPos.season,
        currentEpisodeInSeason:
          entry.episodeNumberingMode === 'absolute' ? nextEp : nextPos.episodeInSeason,
        watchStatus: completed ? 'watched' : 'watching',
        ...(completed ? { watchedAt: localDate() } : {}),
      });
      const posLabel =
        totalSeasons > 1 && entry.episodeNumberingMode !== 'absolute'
          ? tr(`S${nextPos.season} · Folge ${nextPos.episodeInSeason}`, `S${nextPos.season} · Episode ${nextPos.episodeInSeason}`)
          : tr(`Folge ${nextEp}`, `Episode ${nextEp}`);
      showToast(
        completed
          ? tr(`„${entry.title}“ komplett gesehen ✓`, `Finished “${entry.title}” ✓`)
          : tr(`„${entry.title}“ · ${posLabel} markiert`, `“${entry.title}” · ${posLabel} marked`),
      );
    },
    [entries, upsertEntry, showToast],
  );

  const handleIncrementEpisodeRef = useRef<(entryId: string) => void>(() => {});
  handleIncrementEpisodeRef.current = handleIncrementEpisode;

  const undoMembershipRef = useRef<{ id: string; listIds: string[]; topFour: boolean } | null>(null);

  const touchTopFour = useCallback(() => {
    setDeletedIds(recordDeletedId(TOP_FOUR_STAMP_KEY));
  }, []);

  const handleRemoveEntry = useCallback(
    (id: string) => {
      const target = entries.find((e) => e.id === id);
      if (!target) return;
      undoMembershipRef.current = {
        id,
        listIds: customListsRef.current.filter((l) => l.itemIds.includes(id)).map((l) => l.id),
        topFour: topFourIdsRef.current.includes(id),
      };
      setEntries((prev) => prev.filter((e) => e.id !== id));
      setCustomLists((prev) => removeEntryFromAllLists(prev, id));
      setTopFourIds((prev) => prev.filter((tid) => tid !== id));
      if (undoMembershipRef.current.topFour) recordDeletedId(TOP_FOUR_STAMP_KEY);
      setDeletedIds(recordDeletedId(id));
      showToast(tr(`„${target.title}“ entfernt.`, `Removed “${target.title}”.`), target);
    },
    [entries, showToast],
  );

  const handleCreateList = useCallback(
    (name: string, emoji: string, ranked: boolean, description?: string) => {
      const created = createCustomList(name, emoji, ranked, description);
      setCustomLists((prev) => [created, ...prev]);
      showToast(tr(`Liste „${created.emoji} ${created.name}“ erstellt.`, `Created list “${created.emoji} ${created.name}”.`));
    },
    [showToast],
  );

  const handleDeleteList = useCallback(
    (listId: string) => {
      setCustomLists((prev) => prev.filter((l) => l.id !== listId));
      setDeletedIds(recordDeletedId(listId));
      showToast(tr('Liste gelöscht.', 'List deleted.'));
    },
    [showToast],
  );

  const handleMoveInList = useCallback((listId: string, entryId: string, delta: -1 | 1) => {
    setCustomLists((prev) => moveItemInList(prev, listId, entryId, delta));
  }, []);

  const handleToggleTopFourById = useCallback((entryId: string) => {
    setTopFourIds((prev) => toggleTopFour(prev, entryId));
    touchTopFour();
  }, [touchTopFour]);

  const handleToggleTopFourItem = useCallback(
    (item: MediaItem) => {
      const existing = findEntryForItem(item);
      if (!existing) {
        upsertEntry(item, { watchStatus: 'watchlist' });
      }
      const targetId = existing ? existing.id : item.id;
      setTopFourIds((prev) => toggleTopFour(prev, targetId));
      touchTopFour();
    },
    [findEntryForItem, upsertEntry, touchTopFour],
  );

  const handleToggleItemInList = useCallback(
    (listId: string, item: MediaItem) => {
      const existing = findEntryForItem(item);
      if (!existing) {
        upsertEntry(item, { watchStatus: 'watchlist' });
      }
      const targetId = existing ? existing.id : item.id;
      setCustomLists((prev) => toggleItemInList(prev, listId, targetId));
    },
    [findEntryForItem, upsertEntry],
  );

  const handleQuickLetterboxdRefresh = async () => {
    const hasLb = Boolean(settings.letterboxdUsername.trim());
    const hasAl = Boolean(settings.anilistUsername.trim());
    if (!hasLb && !hasAl) {
      setLetterboxdOpen(true);
      return;
    }
    setQuickSyncing(true);
    try {
      let current = entries;
      const parts: string[] = [];
      if (hasLb) {
        const { entries: merged, summary } = await syncLetterboxdLive(settings.letterboxdUsername, current, {
          importReviews: settings.letterboxdImportReviews,
        });
        current = merged;
        updateSettings({ letterboxdLastSync: new Date().toISOString() });
        parts.push(`Letterboxd +${summary.added}/${summary.updated} upd`);
      }
      if (hasAl) {
        const { entries: merged, summary, resolvedUsername } = await syncAniListLive(
          settings.anilistUsername,
          current,
        );
        current = merged;
        updateSettings({ anilistUsername: resolvedUsername, anilistLastSync: new Date().toISOString() });
        parts.push(`AniList +${summary.added}/${summary.updated} upd`);
      }
      setEntries((prev) => applySyncResult(prev, entries, current, loadDeletedIds()));
      showToast(tr(`Sync abgeschlossen: ${parts.join(' · ')}`, `Sync complete: ${parts.join(' · ')}`));
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr('Sync fehlgeschlagen.', 'Sync failed.'));
    } finally {
      setQuickSyncing(false);
    }
  };

  const handleSyncComplete = (nextEntries: WatchlistEntry[], summary: SyncSummary) => {
    setEntries(reviveDeleted(nextEntries, loadDeletedIds()));
    showToast(tr(`Sync abgeschlossen: +${summary.added} neu, ${summary.updated} aktualisiert.`, `Sync complete: +${summary.added} new, ${summary.updated} updated.`));
  };

  const openDetail = useCallback((item: MediaItem, autoPlay = false) => {
    setDetailState({ item, autoPlay });
  }, []);
  const openDetailRef = useRef(openDetail);
  openDetailRef.current = openDetail;

  const liveDiscoverPool = useMemo(
    () =>
      dedupeMediaList([
        ...liveTmdbTrending,
        ...liveTmdbUpcoming,
        ...liveJustWatchDiscover,
        ...liveAnimeTrending,
        ...liveAnimeUpcoming,
      ]),
    [liveTmdbTrending, liveTmdbUpcoming, liveJustWatchDiscover, liveAnimeTrending, liveAnimeUpcoming],
  );
  const liveDiscoverPoolRef = useRef(liveDiscoverPool);
  liveDiscoverPoolRef.current = liveDiscoverPool;

  const handleDedupeLibrary = useCallback(() => {
    const { entries: cleaned, removedCount } = dedupeWatchlistEntries(entries);
    if (removedCount > 0) {
      setEntries(cleaned);
      showToast(tr(`${removedCount} Duplikat${removedCount === 1 ? '' : 'e'} zusammengeführt ✓`, `Merged ${removedCount} duplicate${removedCount === 1 ? '' : 's'} ✓`));
    } else {
      showToast(tr('Keine Duplikate gefunden — deine Bibliothek ist sauber ✓', 'No duplicates found — your library is clean ✓'));
    }
    return removedCount;
  }, [entries, showToast]);

  const handleKeepOnlyLetterboxd = useCallback(() => {
    const res = keepOnlyLetterboxdEntries(entries);
    const now = new Date().toISOString();
    const before = new Map(entries.map((e) => [e.id, JSON.stringify(e)]));
    setEntries(
      res.entries.map((e) => (before.get(e.id) === JSON.stringify(e) ? e : { ...e, updatedAt: now })),
    );
    // Zusammengeführte Duplikate nicht markieren, sonst verschwindet auch der Überlebende
    const gone = entries.filter((e) => !res.entries.some((kept) => isSameMediaItem(kept, e)));
    setDeletedIds(recordDeletedIds(gone.map((e) => e.id)));
    showToast(
      tr(`Nur Letterboxd behalten: ${res.removedCount} Demo-/Test-Einträge & ${res.clearedNotesCount} Reviews entfernt ✓`, `Kept Letterboxd only: removed ${res.removedCount} demo/test entries & ${res.clearedNotesCount} reviews ✓`),
    );
    return res;
  }, [entries, showToast]);

  const handleClearAllNotes = useCallback(() => {
    const res = clearAllEntryNotes(entries);
    setEntries(res.entries);
    showToast(
      res.clearedCount > 0
        ? tr(`${res.clearedCount} Reviews / Notizen geleert ✓`, `Cleared ${res.clearedCount} reviews / notes ✓`)
        : tr('Keine Reviews oder Notizen vorhanden.', 'There are no reviews or notes.'),
    );
    return res.clearedCount;
  }, [entries, showToast]);

  const handleResetLibrary = useCallback(() => {
    const now = new Date().toISOString();
    setDeletedIds(recordDeletedIds([...entries.map((e) => e.id), TOP_FOUR_STAMP_KEY]));
    setEntries([]);
    setTopFourIds([]);
    setCustomLists((prev) => prev.map((l) => ({ ...l, itemIds: [], updatedAt: now })));
    showToast(tr('Komplette Bibliothek auf 0 Einträge zurückgesetzt.', 'Entire library reset to 0 entries.'));
  }, [entries, showToast]);

  // Sync macOS Menu Bar Tray & Global Rolly Shortcut
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge?.syncDesktopState) return;

    const watching = entries
      .filter((e) => e.watchStatus === 'watching')
      .slice(0, 5)
      .map((e) => {
        let progressLabel = '';
        if (e.mediaType !== 'movie') {
          const seasons = resolveTotalSeasons(e);
          if (seasons > 1 && e.episodeNumberingMode !== 'absolute' && e.currentSeason && e.currentEpisodeInSeason) {
            progressLabel = tr(`S${e.currentSeason} · F${e.currentEpisodeInSeason}`, `S${e.currentSeason} · E${e.currentEpisodeInSeason}`);
          } else {
            progressLabel = tr(`F${e.watchedEpisodes}${e.episodes ? `/${e.episodes}` : ''}`, `E${e.watchedEpisodes}${e.episodes ? `/${e.episodes}` : ''}`);
          }
        }
        return { id: e.id, title: e.title, progressLabel: progressLabel || undefined };
      });

    const nowMs = Date.now();
    const horizonMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    const candidates: Array<{ id: string; title: string; ts: number; whenLabel: string }> = [];

    for (const e of entries) {
      if (e.watchStatus === 'dropped') continue;
      if (e.nextEpisode?.airingAt) {
        const ts = Date.parse(e.nextEpisode.airingAt);
        if (Number.isFinite(ts) && ts >= nowMs - 2 * 3600 * 1000 && ts <= horizonMs) {
          candidates.push({
            id: e.id,
            title: tr(`${e.title} (F${e.nextEpisode.episode})`, `${e.title} (E${e.nextEpisode.episode})`),
            ts,
            whenLabel: formatCountdown(e.nextEpisode.airingAt)?.text ?? tr('Bald', 'Soon'),
          });
          continue;
        }
      }
      if (e.releaseDate) {
        const ts = Date.parse(e.releaseDate);
        if (Number.isFinite(ts) && ts >= nowMs - 24 * 3600 * 1000 && ts <= horizonMs) {
          candidates.push({
            id: e.id,
            title: e.title,
            ts,
            whenLabel: formatCountdown(e.releaseDate)?.text ?? e.releaseDate,
          });
        }
      }
    }

    for (const ev of liveAnimeAiring) {
      if (ev.date && candidates.length < 10) {
        const ts = Date.parse(ev.date);
        const owned = entries.find(
          (e) => e.id === ev.media.id || (ev.media.anilistId && e.anilistId === ev.media.anilistId),
        );
        if (owned && Number.isFinite(ts) && ts >= nowMs && ts <= horizonMs && !candidates.some((c) => c.id === owned.id)) {
          candidates.push({
            id: owned.id,
            title: `${owned.title}${ev.label ? ` · ${ev.label}` : ''}`,
            ts,
            whenLabel: formatCountdown(ev.date)?.text ?? ev.label,
          });
        }
      }
    }

    candidates.sort((a, b) => a.ts - b.ts);
    const upcoming = candidates.slice(0, 5).map(({ id, title, whenLabel }) => ({ id, title, whenLabel }));

    void bridge.syncDesktopState({
      trayEnabled: settings.desktopTrayEnabled,
      globalShortcutEnabled: settings.globalRollyShortcutEnabled,
      watching,
      upcoming,
      availableUpdateVersion:
        updater.hasVisibleUpdate && updater.updateInfo ? updater.updateInfo.latestVersion : '',
    });
  }, [
    entries,
    liveAnimeAiring,
    settings.desktopTrayEnabled,
    settings.globalRollyShortcutEnabled,
    updater.hasVisibleUpdate,
    updater.updateInfo,
    settings.language,
  ]);

  // Native macOS Notifications for releases / episodes in the next 24h
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!settings.desktopNotificationsEnabled || !bridge?.sendNotification) return;

    const STORAGE_KEY = 'kinovault-notified-v1';
    let seen: Record<string, number> = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) seen = JSON.parse(raw) as Record<string, number>;
    } catch {
      seen = {};
    }

    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(seen)) {
      if (typeof v === 'number' && v >= weekAgo) cleaned[k] = v;
    }

    let changed = false;
    for (const e of entries) {
      if (e.watchStatus === 'dropped') continue;
      if (e.nextEpisode?.airingAt) {
        const ts = Date.parse(e.nextEpisode.airingAt);
        if (Number.isFinite(ts) && ts >= now - 2 * 3600 * 1000 && ts <= now + 24 * 3600 * 1000) {
          const key = `${e.id}:ep:${e.nextEpisode.episode}`;
          if (!cleaned[key]) {
            cleaned[key] = now;
            changed = true;
            void bridge.sendNotification({
              title: tr(`Neue Folge · ${e.title}`, `New episode · ${e.title}`),
              body: tr(`Folge ${e.nextEpisode.episode} (${formatCountdown(e.nextEpisode.airingAt)?.text ?? 'bald'})`, `Episode ${e.nextEpisode.episode} (${formatCountdown(e.nextEpisode.airingAt)?.text ?? 'soon'})`),
              itemId: e.id,
            });
          }
        }
      } else if (e.releaseDate) {
        const ts = Date.parse(e.releaseDate);
        if (Number.isFinite(ts) && ts >= now - 2 * 3600 * 1000 && ts <= now + 24 * 3600 * 1000) {
          const key = `${e.id}:rel:${e.releaseDate}`;
          if (!cleaned[key]) {
            cleaned[key] = now;
            changed = true;
            void bridge.sendNotification({
              title: `Release · ${e.title}`,
              body: tr(`${formatCountdown(e.releaseDate)?.text ?? 'Heute'} verfügbar`, `Available ${formatCountdown(e.releaseDate)?.text ?? 'today'}`),
              itemId: e.id,
            });
          }
        }
      }
    }

    if (changed) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // Ignore quota errors
      }
    }
  }, [entries, settings.desktopNotificationsEnabled]);

  const handleMarkWatching = useCallback(
    (item: MediaItem) => {
      upsertEntry(item, { watchStatus: 'watching' });
      showToast(tr(`„${item.title}“ auf „Schaue ich“ gesetzt 🎬`, `“${item.title}” set to “Watching” 🎬`));
    },
    [upsertEntry, showToast],
  );

  const toggleSeasonalThemeQuick = () => {
    const nextEnabled = !settings.seasonalThemeEnabled || settings.seasonalTheme === 'off';
    updateSettings({
      seasonalThemeEnabled: nextEnabled,
      seasonalTheme: nextEnabled && settings.seasonalTheme === 'off' ? 'auto' : settings.seasonalTheme,
    });
  };

  const handleMobileMenuAction = useCallback(
    (action: MobileFunctionMenuAction) => {
      setMobileMenuOpen(false);
      switch (action) {
        case 'calendar':
          setActiveTab('calendar');
          break;
        case 'account':
          setAccountOpen(true);
          break;
        case 'settings':
          setSettingsOpen(true);
          break;
        case 'sync':
          handleOpenLetterboxd();
          break;
        case 'language':
          updateSettings({ language: settings.language === 'en' ? 'de' : 'en' });
          break;
        case 'seasonal-theme':
          toggleSeasonalThemeQuick();
          break;
        case 'update':
          setUpdateModalMode('update');
          break;
      }
    },
    [handleOpenLetterboxd, settings.language, toggleSeasonalThemeQuick, updateSettings],
  );

  const currentDetailEntry = findEntryForItem(detailState.item);

  if (authBooting) {
    return (
      <div className="auth-welcome-shell">
        <div className="auth-welcome-card" style={{ textAlign: 'center', padding: '2.25rem' }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{tr('KinoVault wird geladen…', 'Loading KinoVault…')}</p>
        </div>
      </div>
    );
  }

  if (!session) {
    if (!guestMode) {
      return (
        <WelcomeAuthScreen
          initialError={initialAuthError}
          initialMode={initialAuthError ? 'login' : 'create'}
          onAuthenticated={activateAuthenticatedSession}
          onGuestMode={enterGuestMode}
        />
      );
    }
  }

  if (session && settings.onboardingCompleted === false) {
    return (
      <Suspense fallback={null}>
        <OnboardingWizard
          settings={settings}
          entries={entries}
          liveDiscoverPool={liveDiscoverPool}
          onUpdateSettings={updateSettings}
          onSyncComplete={handleSyncComplete}
          onAddFavorites={(favItems) => {
            for (const item of favItems) {
              upsertEntry(item, {
                favorite: true,
                watchStatus: 'watched',
                userRating: 5,
              });
            }
          }}
          onFinish={(selectedTypes) => {
            updateSettings({
              enabledMediaTypes: selectedTypes.length > 0 ? selectedTypes : ['movie', 'tv', 'anime'],
              onboardingCompleted: true,
            });
          }}
        />
      </Suspense>
    );
  }

  // External sync identity (Letterboxd/AniList) — deliberately distinct from the
  // KinoVault login identity shown in the account pill.
  const connectedSyncService = settings.letterboxdUsername
    ? 'Letterboxd'
    : settings.anilistUsername
      ? 'AniList'
      : null;
  const connectedSyncUser = settings.letterboxdUsername
    ? `@${settings.letterboxdUsername}`
    : settings.anilistUsername
      ? `@${settings.anilistUsername}`
      : null;
  const accountDisplayName = session
    ? session.displayName || formatShortToken(session.token)
    : tx(settings.language, 'Gastmodus', 'Guest mode');
  const accountInitial = (accountDisplayName.trim().charAt(0) || '?').toUpperCase();
  const cloudSyncStatusLabel =
    cloudSyncStatus === 'syncing'
      ? tx(settings.language, 'Cloud-Sync läuft', 'Cloud sync running')
      : cloudSyncStatus === 'error'
        ? tx(settings.language, 'Cloud-Sync-Fehler', 'Cloud sync error')
        : tx(settings.language, 'Cloud-Sync aktiv', 'Cloud sync active');

  // SEASON_META ist deutsch; nur die übersetzbaren Jahreszeiten überschreiben
  const seasonNames: Partial<Record<string, string>> =
    settings.language === 'en' ? { spring: 'Spring', summer: 'Summer', autumn: 'Autumn' } : {};

  return (
    <div className="app-shell">
      <SeasonalOverlay season={activeSeason} particlesEnabled={settings.seasonalParticles} />
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => {
              if (activeTab === 'discover') setDiscoverResetSignal((n) => n + 1);
              else setActiveTab('discover');
            }}
          >
            <span className="brand-dots" aria-hidden="true">
              <span className="brand-dot brand-dot--orange" />
              <span className="brand-dot brand-dot--green" />
              <span className="brand-dot brand-dot--blue" />
            </span>
            <span>
              <span className="brand-title">KinoVault</span>
              <span className="brand-sub">{tx(settings.language, 'Film · Serie · Anime', 'Movie · Series · Anime')}</span>
            </span>
          </button>

          <nav className="nav-tabs" aria-label={tx(settings.language, 'Hauptnavigation', 'Main navigation')}>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'discover' ? 'page' : undefined}
              onClick={() => {
                if (activeTab === 'discover') setDiscoverResetSignal((n) => n + 1);
                else setActiveTab('discover');
              }}
            >
              <Compass size={16} />
              {tx(settings.language, 'Entdecken', 'Discover')}
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'watchlist' ? 'page' : undefined}
              onPointerEnter={() => prefetchTab('watchlist')}
              onFocus={() => prefetchTab('watchlist')}
              onClick={() => setActiveTab('watchlist')}
            >
              <Bookmark size={16} />
              {tx(settings.language, 'Meine Liste', 'My List')}
              <span className="nav-badge">{entries.length}</span>
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'pick' ? 'page' : undefined}
              onPointerEnter={() => prefetchTab('pick')}
              onFocus={() => prefetchTab('pick')}
              onClick={() => setActiveTab('pick')}
            >
              <Dices size={16} />
              Pick for Me
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'calendar' ? 'page' : undefined}
              onPointerEnter={() => prefetchTab('calendar')}
              onFocus={() => prefetchTab('calendar')}
              onClick={() => setActiveTab('calendar')}
            >
              <Calendar size={16} />
              {tx(settings.language, 'Kalender', 'Calendar')}
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'stats' ? 'page' : undefined}
              onPointerEnter={() => prefetchTab('stats')}
              onFocus={() => prefetchTab('stats')}
              onClick={() => setActiveTab('stats')}
            >
              <BarChart3 size={16} />
              Stats
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={activeTab === 'search' ? 'page' : undefined}
              onPointerEnter={() => prefetchTab('search')}
              onFocus={() => prefetchTab('search')}
              onClick={() => setActiveTab('search')}
            >
              <Search size={16} />
              {tx(settings.language, 'Suchen', 'Search')}
            </button>
          </nav>

          <button
            ref={mobileMenuTriggerRef}
            type="button"
            className="btn btn--icon mobile-function-menu-trigger"
            onClick={() => setMobileMenuOpen(true)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-function-menu"
            aria-label={tx(settings.language, 'Funktionsmenü öffnen', 'Open function menu')}
            title={tx(settings.language, 'Funktionsmenü', 'Function menu')}
          >
            <Menu size={17} />
          </button>

          <div className="topbar-actions">
            <button
              type="button"
              className={`btn btn--sm btn--pill season-toggle-pill ${activeSeason !== 'none' ? 'season-toggle-pill--on' : ''}`}
              onClick={toggleSeasonalThemeQuick}
              aria-pressed={activeSeason !== 'none'}
              title={
                activeSeason !== 'none'
                  ? tr(
                      `Seasonal Theme aktiv: ${SEASON_META[activeSeason].label} (Klicken zum Ausschalten)`,
                      `Seasonal theme active: ${seasonNames[activeSeason] ?? SEASON_META[activeSeason].label} (click to turn off)`,
                    )
                  : tr('Seasonal Theme aktivieren', 'Enable seasonal theme')
              }
            >
              {activeSeason !== 'none' ? (
                <>
                  <span aria-hidden="true">{SEASON_META[activeSeason].emoji}</span>
                  <span className="season-toggle-label">{seasonNames[activeSeason] ?? SEASON_META[activeSeason].shortLabel}</span>
                </>
              ) : (
                <>
                  <Sparkles size={13} />
                  <span className="season-toggle-label">{tr('Saison aus', 'Season off')}</span>
                </>
              )}
            </button>
            <div className="sync-cluster">
              <button
                type="button"
                className="sync-cluster__main"
                onClick={() => setLetterboxdOpen(true)}

                title={tx(
                  settings.language,
                  'Letterboxd- oder AniList-Account verbinden bzw. importieren',
                  'Connect or import a Letterboxd or AniList account',
                )}
              >
                <Link2 size={13} aria-hidden="true" />
                {connectedSyncService ? (
                  <>
                    <span className="sync-cluster__service">{connectedSyncService}</span>
                    <span className="sync-cluster__user">{connectedSyncUser}</span>
                  </>
                ) : (
                  <span className="sync-cluster__service">
                    {tx(settings.language, 'Accounts Sync', 'Accounts sync')}
                  </span>
                )}
              </button>

              {connectedSyncUser && (
                <>
                  <span className="sync-cluster__divider" aria-hidden="true" />
                  <button
                    type="button"
                    className="sync-cluster__refresh"
                    onClick={() => void handleQuickLetterboxdRefresh()}
                    disabled={quickSyncing}
                    aria-label={tx(
                      settings.language,
                      'Verbundene externe Accounts jetzt neu synchronisieren',
                      'Re-sync connected external accounts now',
                    )}
                    title={tx(
                      settings.language,
                      'Letterboxd / AniList jetzt neu synchronisieren',
                      'Re-sync Letterboxd / AniList now',
                    )}
                  >
                    <RefreshCw size={14} className={quickSyncing ? 'spin' : ''} />
                  </button>
                </>
              )}
            </div>

            {updater.hasVisibleUpdate && updater.updateInfo && (
              <button
                type="button"
                className="btn btn--sm btn--pill update-topbar-pill"
                onClick={() => setUpdateModalMode('update')}
                title={tr(`Update auf v${updater.updateInfo.latestVersion} verfügbar`, `Update to v${updater.updateInfo.latestVersion} available`)}
              >
                <ArrowDownCircle size={14} />
                <span>Update v{updater.updateInfo.latestVersion}</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn--sm btn--pill account-pill"
              onClick={() => (guestMode ? leaveGuestMode() : setAccountOpen(true))}

              title={tx(
                settings.language,
                guestMode
                  ? 'Lokal gespeichert · Klicken zum Account erstellen'
                  : `KinoVault-Login: ${accountDisplayName} · ${cloudSyncStatusLabel} (Klicken zum Verwalten)`,
                guestMode
                  ? 'Saved locally · click to create an account'
                  : `KinoVault login: ${accountDisplayName} · ${cloudSyncStatusLabel} (click to manage)`,
              )}
            >
              <span className="account-pill__avatar" data-initial={accountInitial} aria-hidden="true" />
              <span className="account-pill__label">{accountDisplayName}</span>
              <span
                className={`account-pill__dot ${
                  cloudSyncStatus === 'syncing'
                    ? 'account-pill__dot--syncing'
                    : cloudSyncStatus === 'error'
                      ? 'account-pill__dot--error'
                      : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              className="btn btn--sm btn--pill"
              onClick={() =>
                updateSettings({ language: settings.language === 'en' ? 'de' : 'en' })
              }
              aria-label={tx(settings.language, 'Sprache wechseln (Deutsch / Englisch)', 'Switch language (German / English)')}
              title={tx(settings.language, 'Auf Englisch wechseln', 'Switch to German')}
              style={{ fontWeight: 700, letterSpacing: '0.03em' }}
            >
              <Globe size={13} aria-hidden="true" />
              {settings.language === 'en' ? 'EN' : 'DE'}
            </button>

            <button
              type="button"
              className={`btn btn--icon ${updater.hasVisibleUpdate ? 'btn--has-update' : ''}`}
              onClick={() => setSettingsOpen(true)}
              aria-label={tx(settings.language, 'Einstellungen, Abos & Backup öffnen', 'Open settings, subscriptions & backup')}
              title={tx(settings.language, 'Einstellungen & Streaming-Abos', 'Settings & Streaming Subscriptions')}
            >
              <Settings size={17} />
            </button>
          </div>
        </div>
      </header>
      <MobileFunctionMenu
        isOpen={mobileMenuOpen}
        language={settings.language}
        hasUpdate={Boolean(updater.hasVisibleUpdate && updater.updateInfo)}
        triggerRef={mobileMenuTriggerRef}
        onAction={handleMobileMenuAction}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="main-content">
        {/* Hidden probe so column measurement never depends on which view is mounted. */}
        <div className="media-grid grid-column-probe" aria-hidden="true" />
        <Fragment key={settings.language}>
        {updater.hasVisibleUpdate && !updater.bannerDismissed && updater.updateInfo && (
          <div className="update-banner" role="region" aria-label={tr('App-Update verfügbar', 'App update available')}>
            <div className="update-banner__text">
              <Sparkles size={16} color="var(--accent)" />
              <span>
                <strong>
                  {updater.updateInfo.isBuildOnlyUpdate
                    ? tr('Neuer App-Build verfügbar', 'New app build available')
                    : tr(
                        `Update v${updater.updateInfo.latestVersion} verfügbar`,
                        `Update v${updater.updateInfo.latestVersion} available`,
                      )}
                </strong>{' '}
                {tr('— mit neuen Verbesserungen & Fixes', '— with new improvements & fixes')}
              </span>
            </div>
            <div className="update-banner__actions">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setUpdateModalMode('update')}
              >
                {tr('Was ist neu', "What's new")}
              </button>
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  if (updater.isDesktop) {
                    setUpdateModalMode('update');
                  } else {
                    void updater.installNow();
                  }
                }}
              >
                {tr('Jetzt aktualisieren', 'Update now')}
              </button>
              <button
                type="button"
                className="btn btn--icon btn--ghost"
                onClick={updater.dismissBanner}
                aria-label={tr('Update-Hinweis ausblenden', 'Dismiss update notice')}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {!updater.hasVisibleUpdate && updater.justUpdatedVersion && (
          <div className="update-banner update-banner--post" role="status">
            <div className="update-banner__text">
              <Sparkles size={16} color="var(--accent)" />
              <span>
                <strong>
                  {tr(
                    `Auf v${updater.justUpdatedVersion} aktualisiert!`,
                    `Updated to v${updater.justUpdatedVersion}!`,
                  )}
                </strong>{' '}
                {tr('Sieh dir die neuen Funktionen & Bugfixes an.', 'Check out the new features & bug fixes.')}
              </span>
            </div>
            <div className="update-banner__actions">
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  updater.clearJustUpdated();
                  setUpdateModalMode('changelog');
                }}
              >
                {tr('Was ist neu ansehen', "See what's new")}
              </button>
              <button
                type="button"
                className="btn btn--icon btn--ghost"
                onClick={updater.clearJustUpdated}
                aria-label={tr('Hinweis schließen', 'Close notice')}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}
        {activeTab === 'discover' ? (
          <DiscoverView
            entries={entries}
            profile={profile}
            settings={settings}
            liveAnimeTrending={liveAnimeTrending}
            liveAnimeUpcoming={liveAnimeUpcoming}
            liveTmdbTrending={liveTmdbTrending}
            liveTmdbUpcoming={liveTmdbUpcoming}
            liveJustWatchDiscover={liveJustWatchDiscover}
            liveJustWatchCursor={liveJustWatchCursor}
            loadingLive={loadingLive}
            resetSignal={discoverResetSignal}
            onChangeRatingSource={handleChangeRatingSource}
            onOpenDetail={openDetail}
            onQuickAdd={handleQuickAdd}
            onToggleWatched={handleToggleWatched}
            onIncrementEpisode={handleIncrementEpisode}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : (
          <Suspense fallback={<TabLoadingSkeleton />}>
            {activeTab === 'watchlist' && (
              <WatchlistView
                entries={entries}
                profile={profile}
                settings={settings}
                enrichingCount={enrichingCount}
                customLists={customLists}
                topFourIds={topFourIds}
                onCreateList={handleCreateList}
                onDeleteList={handleDeleteList}
                onMoveInList={handleMoveInList}
                onToggleTopFour={handleToggleTopFourById}
                onRequestPoster={prioritizeEntry}
                onBrokenPoster={repairBrokenPoster}
                onChangeRatingSource={handleChangeRatingSource}
                onOpenDetail={openDetail}
                onToggleWatched={handleToggleWatched}
                onIncrementEpisode={handleIncrementEpisode}
                onOpenCustomAdd={handleOpenCustomAdd}
                onOpenLetterboxd={handleOpenLetterboxd}
                onGoSearch={handleGoSearch}
              />
            )}

            {activeTab === 'pick' && (
              <PickForMeView
                entries={entries}
                liveDiscoverPool={liveDiscoverPool}
                settings={settings}
                quickRollSignal={quickRollSignal}
                onOpenDetail={openDetail}
                onQuickAdd={handleQuickAdd}
                onMarkWatching={handleMarkWatching}
              />
            )}

            {activeTab === 'calendar' && (
              <ReleaseCalendarView
                entries={entries}
                language={settings.language}
                liveAnimeAiring={liveAnimeAiring}
                liveAnimeUpcoming={liveAnimeUpcoming}
                liveJustWatchUpcoming={liveJustWatchDiscover}
                liveTmdbUpcoming={liveTmdbUpcoming}
                onOpenDetail={openDetail}
                onQuickAdd={handleQuickAdd}
              />
            )}

            {activeTab === 'stats' && (
              <StatsView entries={entries} topFourIds={topFourIds} settings={settings} />
            )}

            {activeTab === 'search' && (
              <SearchView
                entries={entries}
                settings={settings}
                onOpenDetail={openDetail}
                onQuickAdd={handleQuickAdd}
                onToggleWatched={handleToggleWatched}
                onOpenCustomAdd={handleOpenCustomAdd}
              />
            )}
          </Suspense>
        )}
        </Fragment>
      </main>

      {/* Lazy Native <dialog> Modals (mounted on demand for minimal initial memory & JS) */}
      <Suspense fallback={null}>
        {detailState.item && (
          <DetailModal
            item={detailState.item}
            entry={currentDetailEntry}
            allEntries={entries}
            autoPlayTrailer={detailState.autoPlay}
            settings={settings}
            customLists={customLists}
            topFourIds={topFourIds}
            onToggleItemInList={handleToggleItemInList}
            onToggleTopFour={handleToggleTopFourItem}
            onSwitchItem={(nextItem) => openDetail(nextItem, false)}
            onQuickAddItem={handleQuickAdd}
            onToggleWatchedItem={handleToggleWatched}
            onClose={() => setDetailState({ item: null, autoPlay: false })}
            onSaveEntry={upsertEntry}
            onPersistEnriched={(id, patch) => patchEntryById(id, patch)}
            onRemoveEntry={handleRemoveEntry}
          />
        )}

        {letterboxdOpen && (
          <LetterboxdModal
            isOpen={letterboxdOpen}
            settings={settings}
            entries={entries}
            onClose={() => setLetterboxdOpen(false)}
            onUpdateSettings={updateSettings}
            onSyncComplete={handleSyncComplete}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            isOpen={settingsOpen}
            settings={settings}
            entries={entries}
            customLists={customLists}
            topFourIds={topFourIds}
            appVersion={updater.appVersion}
            isDesktop={updater.isDesktop}
            isAndroid={updater.isAndroid}
            desktopPlatform={updater.desktopPlatform}
            updaterStatus={updater.status}
            availableUpdateVersion={updater.hasVisibleUpdate ? updater.updateInfo?.latestVersion : undefined}
            lastCheckedAt={updater.lastCheckedAt}
            updateError={updater.errorMessage}
            onCheckUpdates={() => void updater.checkNow(true)}
            onOpenUpdateModal={() => {
              setSettingsOpen(false);
              setUpdateModalMode('update');
            }}
            onOpenChangelog={() => {
              setSettingsOpen(false);
              setUpdateModalMode('changelog');
            }}
            accountLabel={accountDisplayName}
            onOpenAccountModal={() => (guestMode ? leaveGuestMode() : setAccountOpen(true))}
            onClose={() => setSettingsOpen(false)}
            onUpdateSettings={updateSettings}
            onCloudSyncNow={performCloudSync}
            onDedupeLibrary={handleDedupeLibrary}
            onKeepOnlyLetterboxd={handleKeepOnlyLetterboxd}
            onClearAllNotes={handleClearAllNotes}
            onResetLibrary={handleResetLibrary}
            onRestoreBackup={(restored, restoredLists, restoredTop4) => {
              const { entries: cleaned } = dedupeWatchlistEntries(restored);
              const deleted = loadDeletedIds();
              setEntries(reviveDeleted(cleaned, deleted));
              if (Array.isArray(restoredLists)) setCustomLists(reviveDeleted(restoredLists, deleted));
              if (Array.isArray(restoredTop4)) {
                setTopFourIds(restoredTop4);
                touchTopFour();
              }
              showToast(tr(`${cleaned.length} Einträge wiederhergestellt.`, `Restored ${cleaned.length} entries.`));
            }}
          />
        )}

        {accountOpen && session && (
          <AccountModal
            isOpen={accountOpen}
            session={session}
            language={settings.language}
            lastSyncedAt={settings.cloudSyncLastAt}
            entryCount={entries.length}
            onClose={() => setAccountOpen(false)}
            onUpdateDisplayName={handleUpdateDisplayName}
            onSyncNow={() => performCloudSync()}
            onSwitchAccount={async (nextSess, cloudRes) => {
              await activateAuthenticatedSession(nextSess, cloudRes);
              showToast(
                tr(`Angemeldet als ${nextSess.displayName || formatShortToken(nextSess.token)} ✓`, `Signed in as ${nextSess.displayName || formatShortToken(nextSess.token)} ✓`),
              );
            }}
            onRotateToken={handleRotateToken}
            onLogout={handleLogout}
          />
        )}

        {updateModalMode && (
          <UpdateModal
            mode={updateModalMode}
            appVersion={updater.appVersion}
            isDesktop={updater.isDesktop}
            isAndroid={updater.isAndroid}
            desktopPlatform={updater.desktopPlatform}
            status={updater.status}
            updateInfo={updater.updateInfo}
            progress={updater.progress}
            sha256Verified={updater.sha256Verified}
            errorMessage={updater.errorMessage}
            lastCheckedAt={updater.lastCheckedAt}
            onClose={() => setUpdateModalMode(null)}
            onCheckNow={() => void updater.checkNow(true)}
            onDownloadDesktop={() => void updater.downloadAndPrepareDesktop()}
            onCancelDownload={() => void updater.cancelDownload()}
            onInstallNow={() => void updater.installNow()}
            onSkipVersion={updater.skipVersion}
          />
        )}

        {customAddOpen && (
          <AddCustomModal
            isOpen={customAddOpen}
            language={settings.language}
            onClose={() => setCustomAddOpen(false)}
            onAddCustom={(item, status: WatchStatus) => {
              upsertEntry(item, { watchStatus: status });
              showToast(tr(`„${item.title}“ hinzugefügt.`, `Added “${item.title}”.`));
            }}
          />
        )}

        {settings.mascotEnabled && rollyReady && (
          <RollyMascot
            season={activeSeason}
            entries={entries}
            liveDiscoverPool={liveDiscoverPool}
            profile={profile}
            settings={settings}
            openSignal={rollyOpenSignal}
            onOpenDetail={openDetail}
            onQuickAdd={handleQuickAdd}
            onGoPickForMe={handleGoPickForMe}
          />
        )}
      </Suspense>

      {/* Fixed iPhone / Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className="mobile-bottom-btn"
          aria-current={activeTab === 'discover' ? 'page' : undefined}
          onClick={() => {
            if (activeTab === 'discover') setDiscoverResetSignal((n) => n + 1);
            else setActiveTab('discover');
          }}
        >
          <Compass size={19} />
          <span>{tx(settings.language, 'Entdecken', 'Discover')}</span>
        </button>
        <button
          type="button"
          className="mobile-bottom-btn"
          aria-current={activeTab === 'watchlist' ? 'page' : undefined}
          onClick={() => setActiveTab('watchlist')}
        >
          <Bookmark size={19} />
          <span>{tx(settings.language, 'Liste', 'List')}</span>
          <span className="mobile-bottom-badge">{entries.length}</span>
        </button>
        <button
          type="button"
          className="mobile-bottom-btn"
          aria-current={activeTab === 'pick' ? 'page' : undefined}
          onClick={() => setActiveTab('pick')}
        >
          <Dices size={19} />
          <span>Pick</span>
        </button>
        <button
          type="button"
          className="mobile-bottom-btn"
          aria-current={activeTab === 'stats' ? 'page' : undefined}
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 size={19} />
          <span>Stats</span>
        </button>
        <button
          type="button"
          className="mobile-bottom-btn"
          aria-current={activeTab === 'search' ? 'page' : undefined}
          onClick={() => setActiveTab('search')}
        >
          <Search size={19} />
          <span>{tx(settings.language, 'Suchen', 'Search')}</span>
        </button>
      </nav>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span style={{ flex: 1 }}>{toast.message}</span>
          {toast.undoEntry && (
            <button
              type="button"
              className="btn btn--sm btn--primary"
              onClick={() => {
                if (toast.undoEntry) {
                  const restored = toast.undoEntry;
                  // Neues `updatedAt`, damit die schon synchronisierte Löschung nicht gewinnt
                  const now = new Date().toISOString();
                  setDeletedIds(unrecordDeletedId(restored.id));
                  setEntries((prev) => [{ ...restored, updatedAt: now }, ...prev]);
                  const membership = undoMembershipRef.current;
                  if (membership?.id === restored.id) {
                    setCustomLists((prev) =>
                      prev.map((l) =>
                        membership.listIds.includes(l.id) && !l.itemIds.includes(restored.id)
                          ? { ...l, itemIds: [...l.itemIds, restored.id], updatedAt: now }
                          : l,
                      ),
                    );
                    if (membership.topFour) {
                      setTopFourIds((prev) =>
                        prev.includes(restored.id) ? prev : toggleTopFour(prev, restored.id),
                      );
                      touchTopFour();
                    }
                  }
                }
                setToast(null);
              }}
            >
              <Undo2 size={13} /> {tr('Rückgängig', 'Undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export default App;
