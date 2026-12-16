import type { AppSettings, CustomList, MediaItem, MediaType, TasteProfile, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { dedupeWatchlistEntries } from '../utils/dedupe';
import { pruneTombstones } from '../utils/syncSnapshotMerge';
import { DEFAULT_CLOUD_SYNC_URL, normalizeCloudUrl } from './cloudSyncService';

const CLEANUP_MIGRATION_KEY = 'kinovault-cleaned-v1';

let activeStorageUserId: string | null = null;
let guestStorageActive = false;

export function setActiveStorageUserId(userId: string | null): void {
  activeStorageUserId = userId ? userId.trim() : null;
  guestStorageActive = false;
}

/** Gast-Modus: Bibliothek unter den `kinovault:anon:*`-Keys speichern. */
export function activateGuestStorage(): void {
  activeStorageUserId = null;
  guestStorageActive = true;
}

/** Ohne Account und ohne Gast-Modus (Welcome-Screen, Logout) wird nichts geschrieben. */
export function canPersistLocally(): boolean {
  return Boolean(activeStorageUserId) || guestStorageActive;
}

export function getActiveStorageUserId(): string | null {
  return activeStorageUserId;
}

export function getScopedStorageKey(suffix: string): string {
  return activeStorageUserId
    ? `kinovault:u:${activeStorageUserId}:${suffix}`
    : `kinovault:anon:${suffix}`;
}

const STARTER_DEMO_IDS = new Set([
  'curated-dune-messiah',
  'curated-severance',
  'curated-frieren-s2',
  'curated-past-lives',
  'curated-andor',
]);

const STARTER_DEMO_ADDED_AT = new Set([
  '2026-12-01T18:00:00Z',
  '2026-11-12T20:00:00Z',
  '2026-10-20T16:30:00Z',
  '2026-11-05T12:00:00Z',
  '2026-10-15T14:00:00Z',
]);

export const DEFAULT_SETTINGS: AppSettings = {
  letterboxdUsername: '',
  letterboxdAutoSync: false,
  letterboxdImportReviews: false,
  anilistUsername: '',
  anilistAutoSync: false,
  tmdbApiKey: '',
  omdbApiKey: '',
  geminiApiKey: '',
  preferredRatingSource: 'auto',
  region: 'DE',
  language: 'de',
  enabledMediaTypes: ['movie', 'tv', 'anime'],
  onboardingCompleted: true,
  mySubscriptions: ['netflix', 'crunchyroll', 'prime', 'disney'],
  theme: 'dark',
  seasonalThemeEnabled: true,
  seasonalTheme: 'auto',
  seasonalParticles: true,
  mascotEnabled: true,
  desktopTrayEnabled: true,
  desktopNotificationsEnabled: true,
  globalRollyShortcutEnabled: true,
  cloudSyncEnabled: false,
  cloudSyncUrl: DEFAULT_CLOUD_SYNC_URL,
  cloudSyncCode: '',
  cloudSyncIncludeApiKeys: false,
  autoCheckUpdates: true,
  skippedUpdateVersion: '',
};

/**
 * Keeps only genuine Letterboxd entries, removes all starter/demo/test items,
 * clears all reviews/notes, and resets any test episode/season tracking progress.
 */
export function keepOnlyLetterboxdEntries(entries: WatchlistEntry[]): {
  entries: WatchlistEntry[];
  removedCount: number;
  clearedNotesCount: number;
} {
  let removedCount = 0;
  let clearedNotesCount = 0;
  const cleaned: WatchlistEntry[] = [];

  for (const entry of entries) {
    const isStarterFake =
      STARTER_DEMO_IDS.has(entry.id) &&
      (entry.source === 'curated' || STARTER_DEMO_ADDED_AT.has(entry.addedAt));
    const isGenuineLetterboxd =
      !isStarterFake && (entry.syncedFromLetterboxd === true || entry.source === 'letterboxd');

    if (!isGenuineLetterboxd) {
      removedCount++;
      continue;
    }

    if (entry.notes?.trim()) {
      clearedNotesCount++;
    }

    const normalizedStatus =
      entry.watchStatus === 'watching'
        ? entry.watchedAt || entry.userRating
          ? 'watched'
          : 'watchlist'
        : entry.watchStatus;

    cleaned.push({
      ...entry,
      watchStatus: normalizedStatus,
      notes: undefined,
      currentSeason: undefined,
      currentEpisodeInSeason: undefined,
      episodeNumberingMode: undefined,
      watchedEpisodes: normalizedStatus === 'watched' && entry.mediaType === 'movie' ? 1 : 0,
    });
  }

  const deduped = dedupeWatchlistEntries(cleaned);
  return {
    entries: deduped.entries,
    removedCount: removedCount + deduped.removedCount,
    clearedNotesCount,
  };
}

/**
 * Clears all personal notes / imported reviews across every entry in the library.
 */
export function clearAllEntryNotes(entries: WatchlistEntry[]): {
  entries: WatchlistEntry[];
  clearedCount: number;
} {
  let clearedCount = 0;
  const next = entries.map((e) => {
    if (e.notes?.trim()) {
      clearedCount++;
      return { ...e, notes: undefined, updatedAt: new Date().toISOString() };
    }
    return e;
  });
  return { entries: next, clearedCount };
}

const WRONG_CURATED_IMAGE_HASHES = [
  'gEU2QniE6E77NI6lCU6MxlNBvIx',
  'xJHokMbljvjADYdit5fK5VQsXEG',
  '8Gxv8gSFCU0XGDykEGv7zR1n2ua',
  'fm6KqXpk3M2HVveHwCrBSSBaO0V',
  '1pdfLvkbY9ohJlCjQH2CZjjYVvJ',
  'xOMo8BRK7PfcJv9JCnx7s5hj0PX',
  '8Vt6mWEReuy4Of61Lnj5Xj704m8',
  '4HodYYKEIsGOdinkGi2Ucz6X9i0',
  '74xTEgt7R36Fpooo50r9T25onhq',
  'b0PlSFdDwbyK0cf5RxwDpaOJQvQ',
];

const WRONG_CURATED_TRAILERS = new Set([
  'zSWdZVtXT7E',
  'uYPbbksJxIg',
  'Way9Dexny3w',
  'shW9i6k8cB0',
  'mqqft2x_Aa4',
]);

const CURATED_HEAL_IDS = new Set([
  'curated-project-hail-mary',
  'curated-odyssey-nolan',
  'curated-dune-messiah',
  'curated-spiderverse-beyond',
  'curated-batman-2',
  'curated-past-lives',
]);

const CURATED_HEAL_BY_ID = new Map(
  CURATED_CATALOG.filter((c) => CURATED_HEAL_IDS.has(c.id)).map((c) => [c.id, c]),
);

const CURATED_HEAL_BY_TITLE = new Map<string, MediaItem>([
  ['project hail mary', CURATED_HEAL_BY_ID.get('curated-project-hail-mary')!],
  ['the odyssey', CURATED_HEAL_BY_ID.get('curated-odyssey-nolan')!],
  ['dune: messiah', CURATED_HEAL_BY_ID.get('curated-dune-messiah')!],
  ['dune: part three', CURATED_HEAL_BY_ID.get('curated-dune-messiah')!],
  ['spider-man: beyond the spider-verse', CURATED_HEAL_BY_ID.get('curated-spiderverse-beyond')!],
  ['the batman: part ii', CURATED_HEAL_BY_ID.get('curated-batman-2')!],
  ['past lives', CURATED_HEAL_BY_ID.get('curated-past-lives')!],
]);

function hasWrongCuratedHash(url?: string): boolean {
  if (!url) return false;
  return WRONG_CURATED_IMAGE_HASHES.some((h) => url.includes(h));
}

export function loadEntriesWithDedupeInfo(): {
  entries: WatchlistEntry[];
  removedCount: number;
  cleanupSummary?: { removedCount: number; clearedNotesCount: number };
} {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('entries'));
    if (!raw) return { entries: [], removedCount: 0 };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { entries: [], removedCount: 0 };

    // One-time migration: strip seeded demo entries, test series/episode progress & reviews
    if (!localStorage.getItem(CLEANUP_MIGRATION_KEY)) {
      const cleaned = keepOnlyLetterboxdEntries(parsed as WatchlistEntry[]);
      saveEntries(cleaned.entries);
      localStorage.setItem(CLEANUP_MIGRATION_KEY, 'done');
      return {
        entries: cleaned.entries,
        removedCount: 0,
        cleanupSummary:
          cleaned.removedCount > 0 || cleaned.clearedNotesCount > 0
            ? { removedCount: cleaned.removedCount, clearedNotesCount: cleaned.clearedNotesCount }
            : undefined,
      };
    }

    // Heal any stale buggy episodes=1 cache on airing anime and stale curated placeholder posters/banners/trailers
    let healed = false;
    const sanitized = (parsed as WatchlistEntry[]).map((e) => {
      let next = e;
      if (
        next.mediaType === 'anime' &&
        next.statusTag === 'airing' &&
        next.episodes === 1 &&
        (!next.seasonEpisodes || (next.seasonEpisodes.length === 1 && next.seasonEpisodes[0] === 1))
      ) {
        healed = true;
        next = {
          ...next,
          episodes:
            next.nextEpisode?.episode && next.nextEpisode.episode > 1 ? next.nextEpisode.episode - 1 : undefined,
          seasonEpisodes: undefined,
        };
      }

      const healTarget =
        CURATED_HEAL_BY_ID.get(next.id) ||
        (next.mediaType === 'movie' ? CURATED_HEAL_BY_TITLE.get(next.title.trim().toLowerCase()) : undefined);

      if (healTarget) {
        const wrongPoster = hasWrongCuratedHash(next.posterUrl);
        const wrongBackdrop =
          hasWrongCuratedHash(next.backdropUrl) ||
          (healTarget.id === 'curated-past-lives' &&
            Boolean(next.backdropUrl && next.backdropUrl === next.posterUrl));
        const wrongTrailer = Boolean(next.trailerYoutubeId && WRONG_CURATED_TRAILERS.has(next.trailerYoutubeId));

        if (wrongPoster || wrongBackdrop || wrongTrailer) {
          healed = true;
          next = {
            ...next,
            posterUrl: wrongPoster || !next.posterUrl ? healTarget.posterUrl : next.posterUrl,
            backdropUrl: wrongBackdrop || !next.backdropUrl ? healTarget.backdropUrl : next.backdropUrl,
            tmdbId: healTarget.tmdbId ?? next.tmdbId,
            letterboxdSlug: healTarget.letterboxdSlug ?? next.letterboxdSlug,
            letterboxdUrl: healTarget.letterboxdUrl ?? next.letterboxdUrl,
            trailerYoutubeId: wrongTrailer ? undefined : next.trailerYoutubeId,
          };
        }
      }

      return next;
    });

    const { entries, removedCount } = dedupeWatchlistEntries(sanitized);
    if (removedCount > 0 || healed) {
      saveEntries(entries);
    }
    return { entries, removedCount };
  } catch {
    return { entries: [], removedCount: 0 };
  }
}

export function loadEntries(): WatchlistEntry[] {
  return loadEntriesWithDedupeInfo().entries;
}

export const STORAGE_ERROR_EVENT = 'kinovault:storage-error';

export function saveEntries(entries: WatchlistEntry[]): void {
  if (!canPersistLocally()) return;
  try {
    localStorage.setItem(getScopedStorageKey('entries'), JSON.stringify(entries));
  } catch {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(STORAGE_ERROR_EVENT));
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('settings'));
    if (!raw) return DEFAULT_SETTINGS;
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as AppSettings;
    if (!Array.isArray(merged.enabledMediaTypes) || merged.enabledMediaTypes.length === 0) {
      merged.enabledMediaTypes = ['movie', 'tv', 'anime'];
    }
    if (merged.onboardingCompleted === undefined) {
      merged.onboardingCompleted = true;
    }
    const normalizedCloudSyncUrl = normalizeCloudUrl(merged.cloudSyncUrl);
    if (merged.cloudSyncUrl !== normalizedCloudSyncUrl) {
      merged.cloudSyncUrl = normalizedCloudSyncUrl;
      saveSettings(merged);
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem('kinovault-theme', settings.theme);
    localStorage.setItem('kinovault-language', settings.language === 'en' ? 'en' : 'de');
    if (!canPersistLocally()) return;
    localStorage.setItem(getScopedStorageKey('settings'), JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function computeTasteProfile(entries: WatchlistEntry[]): TasteProfile {
  const genreWeights = new Map<string, number>();
  const preferredTypes: Record<MediaType, number> = { movie: 0, tv: 0, anime: 0 };

  let ratingSum = 0;
  let ratingCount = 0;
  let totalWatched = 0;
  let totalWatchlist = 0;
  let totalMinutes = 0;

  for (const entry of entries) {
    preferredTypes[entry.mediaType] = (preferredTypes[entry.mediaType] ?? 0) + 1;

    if (entry.watchStatus === 'watched') {
      totalWatched++;
      const eps = entry.mediaType === 'movie' ? 1 : Math.max(entry.watchedEpisodes || entry.episodes || 10, 1);
      const mins = entry.runtimeMinutes ?? (entry.mediaType === 'anime' ? 24 : entry.mediaType === 'tv' ? 45 : 115);
      totalMinutes += eps * mins;
    } else if (entry.watchStatus === 'watchlist') {
      totalWatchlist++;
    } else if (entry.watchStatus === 'watching') {
      const eps = Math.max(entry.watchedEpisodes || 1, 1);
      const mins = entry.runtimeMinutes ?? (entry.mediaType === 'anime' ? 24 : 45);
      totalMinutes += eps * mins;
    }

    if (entry.userRating) {
      ratingSum += entry.userRating;
      ratingCount++;
    }

    // Weight genres higher when highly rated or favorited
    const weight =
      (entry.userRating ? entry.userRating : 3.2) +
      (entry.favorite ? 2.5 : 0) +
      (entry.watchStatus === 'watched' || entry.watchStatus === 'watching' ? 1 : 0.4);

    for (const genre of entry.genres) {
      genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + weight);
    }
  }

  const topGenres = Array.from(genreWeights.entries())
    .map(([genre, score]) => ({ genre, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return {
    topGenres,
    preferredTypes,
    averageRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : 0,
    totalWatched,
    totalWatchlist,
    totalHoursEstimated: Math.round(totalMinutes / 60),
  };
}

export function scoreRecommendation(
  item: MediaItem,
  profile: TasteProfile,
  mySubscriptions: string[],
): { score: number; reason: string } {
  const topGenreNames = profile.topGenres.map((g) => g.genre);
  const matchingGenres = item.genres.filter((g) => topGenreNames.includes(g));
  const ratingBoost = (item.communityRating ?? 7.5) * 4;
  const genreBoost = matchingGenres.length * 16;
  const subMatch = item.providers.find(
    (p) => p.accessType === 'flatrate' && mySubscriptions.includes(p.id),
  );
  const subBoost = subMatch ? 12 : 0;
  const upcomingBoost = item.statusTag === 'upcoming' || item.statusTag === 'airing' ? 8 : 0;

  const score = Math.min(99, Math.round(52 + genreBoost + (ratingBoost - 25) + subBoost + upcomingBoost));

  if (matchingGenres.length >= 2) {
    return {
      score,
      reason: `Passt zu deinem Geschmack (${matchingGenres.slice(0, 2).join(' & ')})`,
    };
  }
  if (matchingGenres.length === 1) {
    return {
      score,
      reason: subMatch
        ? `${matchingGenres[0]} · Direkt auf ${subMatch.name}`
        : `Weil du ${matchingGenres[0]} magst`,
    };
  }
  if (subMatch) {
    return { score, reason: `In deinem ${subMatch.name}-Abo enthalten` };
  }
  if (item.statusTag === 'upcoming') {
    return { score, reason: 'Meisterwarteter Neu-Release' };
  }
  return { score, reason: 'Stark bewertet & im Trend' };
}

export function exportBackupJson(
  entries: WatchlistEntry[],
  settings: AppSettings,
  customLists: CustomList[] = [],
  topFourIds: string[] = [],
): void {
  const payload = {
    app: 'KinoVault',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: { ...settings, tmdbApiKey: '', omdbApiKey: '', geminiApiKey: '' }, // Never leak API keys in shared backups
    entries,
    customLists,
    topFourIds,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kinovault-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function loadDeletedIds(): Record<string, string> {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('deleted'));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return pruneTombstones(parsed);
  } catch {
    return {};
  }
}

export function saveDeletedIds(map: Record<string, string>): void {
  if (!canPersistLocally()) return;
  try {
    localStorage.setItem(getScopedStorageKey('deleted'), JSON.stringify(pruneTombstones(map)));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordDeletedId(id: string): Record<string, string> {
  const current = loadDeletedIds();
  current[id] = new Date().toISOString();
  saveDeletedIds(current);
  return current;
}

export function recordDeletedIds(ids: string[]): Record<string, string> {
  const current = loadDeletedIds();
  const now = new Date().toISOString();
  for (const id of ids) current[id] = now;
  saveDeletedIds(current);
  return current;
}

export function unrecordDeletedId(id: string): Record<string, string> {
  const current = loadDeletedIds();
  if (id in current) {
    delete current[id];
    saveDeletedIds(current);
  }
  return current;
}

export function parseBackupJson(rawText: string): {
  entries: WatchlistEntry[];
  customLists?: CustomList[];
  topFourIds?: string[];
  settings?: Partial<AppSettings>;
} {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed)) {
    return { entries: parsed as WatchlistEntry[] };
  }
  if (parsed && Array.isArray(parsed.entries)) {
    return {
      entries: parsed.entries as WatchlistEntry[],
      customLists: Array.isArray(parsed.customLists) ? (parsed.customLists as CustomList[]) : undefined,
      topFourIds: Array.isArray(parsed.topFourIds) ? (parsed.topFourIds as string[]).slice(0, 4) : undefined,
      settings: parsed.settings && typeof parsed.settings === 'object' ? (parsed.settings as Partial<AppSettings>) : undefined,
    };
  }
  throw new Error('Ungültiges KinoVault-Backup-Format.');
}
