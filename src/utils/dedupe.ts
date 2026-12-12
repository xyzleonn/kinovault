import type { MediaItem, MediaType, StreamingProvider, WatchlistEntry, WatchStatus } from '../types/media';

const ANIME_MOVIE_OR_SPECIAL_RE = /\b(the\s+movie|movie|film|gekijouban|ova|ona|specials?)\b/i;

const SERIES_SUFFIX_PATTERNS: RegExp[] = [
  // "Season 2", "Season 2 -Arise from the Shadow-", "Staffel 3", "Final Season Part 2"
  /[\s:\-–—]*(?:the\s+)?final\s+season.*$/i,
  /[\s:\-–—]*(?:season|staffel|series)\s*\d+.*$/i,
  // "2nd Season", "3rd Season", "4th Season"
  /[\s:\-–—]*\d+(?:st|nd|rd|th)\s+(?:season|cour|part).*$/i,
  // "Part 2", "Cour 2", "Teil 2"
  /[\s:\-–—]*(?:part|cour|teil)\s*(?:\d+|i{1,3}|iv|v)\b.*$/i,
  // Trailing standalone season roman numerals e.g. "Mob Psycho 100 II", "Kaguya-sama III"
  /[\s:\-–—]+(?:ii|iii|iv|v)$/i,
];

/**
 * Strips diacritics, unifies punctuation/quotes, and returns lowercase alphanumeric core.
 */
export function normalizeTitleAlnum(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Checks whether a title contains an explicit season/part/cour suffix.
 */
export function hasSeasonSuffix(title: string): boolean {
  const cleaned = title.trim();
  return SERIES_SUFFIX_PATTERNS.some((re) => re.test(cleaned));
}

/**
 * Extracts a clean display title without trailing "Season 2" / "2nd Season" / "Part 2" suffixes
 * for TV series and anime (never strips movie sequel titles).
 */
export function stripSeriesSeasonSuffix(title: string, mediaType: MediaType): string {
  const trimmed = title.trim();
  if (mediaType === 'movie' || ANIME_MOVIE_OR_SPECIAL_RE.test(trimmed)) {
    return trimmed;
  }

  let current = trimmed;
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const re of SERIES_SUFFIX_PATTERNS) {
      const next = current.replace(re, '').replace(/[\s:\-–—]+$/, '').trim();
      if (next.length >= 2 && next !== current) {
        current = next;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return current;
}

/**
 * Returns whether an item behaves as a serialized show (TV or episodic Anime) vs a standalone film/special.
 */
export function isSerializedItem(
  item: Pick<MediaItem, 'mediaType' | 'title' | 'episodes' | 'statusTag'>,
): boolean {
  if (item.mediaType === 'movie') return false;
  if (ANIME_MOVIE_OR_SPECIAL_RE.test(item.title)) return false;
  if (
    item.mediaType === 'anime' &&
    item.episodes === 1 &&
    item.statusTag !== 'airing' &&
    item.statusTag !== 'upcoming'
  ) {
    return false;
  }
  return true;
}

/**
 * Computes canonical base title keys for a MediaItem (including originalTitle aliases).
 */
export function getSeriesBaseTitleKeys(item: Pick<MediaItem, 'title' | 'originalTitle' | 'mediaType' | 'episodes'>): string[] {
  const keys = new Set<string>();
  const serialized = isSerializedItem(item);

  const candidates = [item.title, item.originalTitle].filter((v): v is string => Boolean(v?.trim()));
  for (const raw of candidates) {
    const base = serialized ? stripSeriesSeasonSuffix(raw, item.mediaType) : raw;
    const alnum = normalizeTitleAlnum(base);
    if (alnum.length >= 2) {
      keys.add(alnum);
    }
  }
  return Array.from(keys);
}

/**
 * Generates exact external-ID keys for fast matching.
 */
export function getExternalIdKeys(item: MediaItem): string[] {
  const keys: string[] = [];
  const ns = item.mediaType === 'movie' ? 'movie' : 'series';
  if (item.tmdbId) keys.push(`tmdb:${ns}:${item.tmdbId}`);
  if (item.imdbId) keys.push(`imdb:${item.imdbId.toLowerCase()}`);
  if (item.anilistId) keys.push(`anilist:${item.anilistId}`);
  if (item.tvmazeId) keys.push(`tvmaze:${item.tvmazeId}`);
  if (item.letterboxdSlug) keys.push(`lb:${item.letterboxdSlug.toLowerCase()}`);
  return keys;
}

/**
 * Determines whether two MediaItems represent the same film, TV series, or anime franchise.
 * - Cross-matches TVMaze (`tv`) and AniList (`anime`) copies of the same series.
 * - Groups multi-season TV/Anime entries (e.g. "DAN DA DAN" & "DAN DA DAN Season 2").
 * - Preserves distinct movie sequels ("Dune" vs "Dune: Part Two") and remakes by year ("Dune 1984" vs "Dune 2021").
 */
export function isSameMediaItem(a: MediaItem, b: MediaItem): boolean {
  if (a.id === b.id) return true;

  // 1. External ID match
  const aIds = getExternalIdKeys(a);
  const bIdSet = new Set(getExternalIdKeys(b));
  for (const idKey of aIds) {
    if (bIdSet.has(idKey)) return true;
  }

  // 2. Movie vs Movie matching (respecting sequels and remake years)
  const aMovie = a.mediaType === 'movie';
  const bMovie = b.mediaType === 'movie';
  if (aMovie !== bMovie) {
    // Allow matching only if one is a Letterboxd-imported TV miniseries marked as 'movie' with exact same title + year
    if (!(a.source === 'letterboxd' || b.source === 'letterboxd')) {
      return false;
    }
    const aNorm = normalizeTitleAlnum(a.title);
    const bNorm = normalizeTitleAlnum(b.title);
    if (!aNorm || aNorm !== bNorm) return false;
    return Boolean(a.year && b.year && Math.abs(a.year - b.year) <= 1);
  }

  if (aMovie && bMovie) {
    const aTitles = [a.title, a.originalTitle].map(normalizeTitleAlnum).filter((t) => t.length >= 2);
    const bTitleSet = new Set([b.title, b.originalTitle].map(normalizeTitleAlnum).filter((t) => t.length >= 2));
    const titleOverlap = aTitles.some((t) => bTitleSet.has(t));
    if (!titleOverlap) return false;
    // Different years (>1 yr apart) -> likely a remake (e.g. Dune 1984 vs 2021)
    if (a.year && b.year && Math.abs(a.year - b.year) > 1) return false;
    return true;
  }

  // 3. Series / Anime matching (TV <-> Anime cross-source + multi-season grouping)
  const aSerialized = isSerializedItem(a);
  const bSerialized = isSerializedItem(b);
  if (aSerialized !== bSerialized) {
    // Keep anime movies/OVAs separate from the TV series
    return false;
  }

  const aKeys = getSeriesBaseTitleKeys(a);
  const bKeySet = new Set(getSeriesBaseTitleKeys(b));
  for (const key of aKeys) {
    if (!bKeySet.has(key)) continue;
    // Do NOT merge distinct remakes/reboots (e.g. One Piece 1999 vs 2023, Hunter x Hunter 1999 vs 2011, The Office 2001 vs 2005)
    if (a.year && b.year && Math.abs(a.year - b.year) > 4) {
      const eitherHasSeasonSuffix = hasSeasonSuffix(a.title) || hasSeasonSuffix(b.title);
      const bothAnime = a.mediaType === 'anime' && b.mediaType === 'anime';
      // Multi-season anime can span >4 years only if one carries a season/part suffix or distinct AniList sequel naming
      if (!eitherHasSeasonSuffix) {
        if (!bothAnime) continue;
        // Two base-title anime >4 years apart (e.g. Hunter x Hunter 1999 vs 2011, Fruits Basket 2001 vs 2019) are remakes!
        continue;
      }
    }
    // Guard ultra-short titles (<3 chars, e.g. "86") with year proximity when both have years
    if (key.length < 3 && a.year && b.year && Math.abs(a.year - b.year) > 3) {
      continue;
    }
    return true;
  }

  return false;
}

function mergeProviders(a: StreamingProvider[], b: StreamingProvider[]): StreamingProvider[] {
  const seen = new Set<string>();
  const out: StreamingProvider[] = [];
  for (const p of [...a, ...b]) {
    const key = `${p.id}:${p.accessType}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

function scoreMediaRichness(item: MediaItem): number {
  let score = 0;
  if (item.source === 'curated') score += 25;
  if (item.mediaType === 'anime') score += 14; // Prefer AniList anime classification over TVMaze tv copy
  if (!hasSeasonSuffix(item.title)) score += 18; // Prefer base series title over "Season 2"
  if (item.posterUrl) score += 10;
  if (item.backdropUrl) score += 4;
  if (item.summaryDe) score += 8;
  if (item.overview && item.overview.length > 40) score += 5;
  if (item.trailerYoutubeId) score += 6;
  if (item.seasonEpisodes && item.seasonEpisodes.length > 0) score += 12;
  if (item.episodes && item.episodes > 0) score += 6;
  if (item.ratings) score += Object.keys(item.ratings).length * 4;
  if (item.providers.length > 0) score += 4;
  return score;
}

function mergeEpisodeStructure(primary: MediaItem, secondary: MediaItem): {
  episodes?: number;
  seasons?: number;
  seasonEpisodes?: number[];
} {
  // Distinct AniList season entries of the same franchise (e.g. Season 1 + Season 2)
  const isDistinctAniListSeasons =
    primary.mediaType === 'anime' &&
    secondary.mediaType === 'anime' &&
    Boolean(primary.anilistId && secondary.anilistId && primary.anilistId !== secondary.anilistId) &&
    isSerializedItem(primary) &&
    isSerializedItem(secondary);

  if (isDistinctAniListSeasons) {
    // Only combine two single-season AniList nodes that haven't already been aggregated into a multi-season list
    const primaryAlreadyMulti = (primary.seasonEpisodes?.length ?? 0) > 1 || (primary.seasons ?? 0) > 1;
    const secondaryAlreadyMulti = (secondary.seasonEpisodes?.length ?? 0) > 1 || (secondary.seasons ?? 0) > 1;

    if (!primaryAlreadyMulti && !secondaryAlreadyMulti) {
      const pEps = primary.seasonEpisodes?.[0] ?? primary.episodes ?? 0;
      const sEps = secondary.seasonEpisodes?.[0] ?? secondary.episodes ?? 0;

      if (pEps > 0 && sEps > 0) {
        const primaryEarlier = (primary.year ?? 9999) <= (secondary.year ?? 9999);
        const combined = primaryEarlier ? [pEps, sEps] : [sEps, pEps];
        const total = combined.reduce((sum, n) => sum + n, 0);
        return {
          seasonEpisodes: combined,
          seasons: combined.length,
          episodes: total,
        };
      }
    }
  }

  // Same show from different sources (e.g. Curated + AniList, or TVMaze + AniList)
  const seasonEpisodes =
    (primary.seasonEpisodes?.length ?? 0) >= (secondary.seasonEpisodes?.length ?? 0)
      ? primary.seasonEpisodes ?? secondary.seasonEpisodes
      : secondary.seasonEpisodes;

  const sumFromSeasons = seasonEpisodes?.reduce((sum, n) => sum + n, 0);
  const maxEp = Math.max(primary.episodes ?? 0, secondary.episodes ?? 0, sumFromSeasons ?? 0);
  const maxSeasons = Math.max(
    primary.seasons ?? 0,
    secondary.seasons ?? 0,
    seasonEpisodes?.length ?? 0,
  );

  return {
    seasonEpisodes: seasonEpisodes && seasonEpisodes.length > 0 ? seasonEpisodes : undefined,
    episodes: maxEp > 0 ? maxEp : undefined,
    seasons: maxSeasons > 0 ? maxSeasons : undefined,
  };
}

/**
 * Merges two duplicate MediaItems into one richer, canonical MediaItem.
 */
export function mergeMediaItems(a: MediaItem, b: MediaItem): MediaItem {
  const aWins = scoreMediaRichness(a) >= scoreMediaRichness(b);
  const primary = aWins ? a : b;
  const secondary = aWins ? b : a;

  const mediaType: MediaType =
    primary.mediaType === 'anime' || secondary.mediaType === 'anime'
      ? 'anime'
      : primary.mediaType;

  // Prefer the cleaner base title (without "Season 2" suffix)
  let title = primary.title;
  if (hasSeasonSuffix(primary.title) && !hasSeasonSuffix(secondary.title)) {
    title = secondary.title;
  } else if (hasSeasonSuffix(title) && isSerializedItem(primary)) {
    title = stripSeriesSeasonSuffix(title, mediaType);
  }

  // Earliest start year for a multi-season series
  const year =
    primary.year && secondary.year
      ? Math.min(primary.year, secondary.year)
      : primary.year ?? secondary.year;

  const epData = mergeEpisodeStructure(primary, secondary);

  // Pick the most upcoming/active statusTag and nextEpisode
  const statusTag =
    primary.statusTag === 'airing' || secondary.statusTag === 'airing'
      ? 'airing'
      : primary.statusTag === 'upcoming' || secondary.statusTag === 'upcoming'
        ? 'upcoming'
        : primary.statusTag ?? secondary.statusTag;

  const nextEpisode = primary.nextEpisode ?? secondary.nextEpisode;

  const mergedRatings = {
    ...(secondary.ratings ?? {}),
    ...(primary.ratings ?? {}),
  };

  const mergedFacts =
    primary.facts || secondary.facts
      ? {
          ...(secondary.facts ?? {}),
          ...(primary.facts ?? {}),
          directors: primary.facts?.directors?.length ? primary.facts.directors : secondary.facts?.directors,
          creators: primary.facts?.creators?.length ? primary.facts.creators : secondary.facts?.creators,
          studios: primary.facts?.studios?.length ? primary.facts.studios : secondary.facts?.studios,
          cast: primary.facts?.cast?.length ? primary.facts.cast : secondary.facts?.cast,
          countries: primary.facts?.countries?.length ? primary.facts.countries : secondary.facts?.countries,
          awards: primary.facts?.awards?.length ? primary.facts.awards : secondary.facts?.awards,
          highlights: primary.facts?.highlights?.length ? primary.facts.highlights : secondary.facts?.highlights,
          rankings: primary.facts?.rankings?.length ? primary.facts.rankings : secondary.facts?.rankings,
        }
      : undefined;

  return {
    ...secondary,
    ...primary,
    title,
    originalTitle: primary.originalTitle || secondary.originalTitle,
    mediaType,
    year,
    releaseDate: primary.releaseDate || secondary.releaseDate,
    posterUrl: primary.posterUrl || secondary.posterUrl,
    backdropUrl: primary.backdropUrl || secondary.backdropUrl,
    overview:
      (primary.overview?.length ?? 0) >= (secondary.overview?.length ?? 0)
        ? primary.overview || secondary.overview
        : secondary.overview,
    summaryDe: primary.summaryDe || secondary.summaryDe,
    genres: primary.genres.length >= secondary.genres.length ? primary.genres : secondary.genres,
    runtimeMinutes: primary.runtimeMinutes || secondary.runtimeMinutes,
    episodes: epData.episodes,
    seasons: epData.seasons,
    seasonEpisodes: epData.seasonEpisodes,
    communityRating: primary.communityRating ?? secondary.communityRating,
    ratings: Object.keys(mergedRatings).length > 0 ? mergedRatings : undefined,
    facts: mergedFacts,
    trailerYoutubeId: primary.trailerYoutubeId || secondary.trailerYoutubeId,
    trailerUrl: primary.trailerUrl || secondary.trailerUrl,
    providers: mergeProviders(primary.providers, secondary.providers),
    nextEpisode,
    statusTag,
    tmdbId: primary.tmdbId ?? secondary.tmdbId,
    imdbId: primary.imdbId ?? secondary.imdbId,
    anilistId: primary.anilistId ?? secondary.anilistId,
    tvmazeId: primary.tvmazeId ?? secondary.tvmazeId,
    letterboxdSlug: primary.letterboxdSlug ?? secondary.letterboxdSlug,
    letterboxdUrl: primary.letterboxdUrl ?? secondary.letterboxdUrl,
  };
}

const STATUS_PRIORITY: Record<WatchStatus, number> = {
  watched: 4,
  watching: 3,
  on_hold: 2,
  watchlist: 1,
  dropped: 0,
};

/**
 * Losslessly merges two duplicate WatchlistEntries, preserving all user tracking state.
 */
export function mergeWatchlistEntries(a: WatchlistEntry, b: WatchlistEntry): WatchlistEntry {
  const mergedMedia = mergeMediaItems(a, b);
  const keepId = a.syncedFromLetterboxd || !b.syncedFromLetterboxd ? a.id : b.id;

  const watchStatus: WatchStatus =
    STATUS_PRIORITY[a.watchStatus] >= STATUS_PRIORITY[b.watchStatus]
      ? a.watchStatus
      : b.watchStatus;

  const aEp = a.watchedEpisodes ?? 0;
  const bEp = b.watchedEpisodes ?? 0;
  const progressWinner = aEp >= bEp ? a : b;
  const watchedEpisodes = Math.max(aEp, bEp);

  const aUpdated = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
  const bUpdated = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
  const newer = aUpdated >= bUpdated ? a : b;
  const older = aUpdated >= bUpdated ? b : a;

  const noteA = a.notes?.trim() ?? '';
  const noteB = b.notes?.trim() ?? '';
  let notes: string | undefined;
  if (noteA && noteB && noteA !== noteB) {
    notes = `${noteA}\n---\n${noteB}`;
  } else {
    notes = noteA || noteB || undefined;
  }

  return {
    ...mergedMedia,
    id: keepId,
    watchStatus,
    watchedEpisodes,
    currentSeason: progressWinner.currentSeason ?? a.currentSeason ?? b.currentSeason,
    currentEpisodeInSeason:
      progressWinner.currentEpisodeInSeason ?? a.currentEpisodeInSeason ?? b.currentEpisodeInSeason,
    episodeNumberingMode:
      progressWinner.episodeNumberingMode ?? a.episodeNumberingMode ?? b.episodeNumberingMode,
    userRating: newer.userRating ?? older.userRating,
    favorite: Boolean(a.favorite || b.favorite),
    notes,
    watchedAt: newer.watchedAt ?? older.watchedAt,
    addedAt:
      a.addedAt && b.addedAt
        ? a.addedAt < b.addedAt
          ? a.addedAt
          : b.addedAt
        : a.addedAt || b.addedAt,
    updatedAt: newer.updatedAt || older.updatedAt,
    syncedFromLetterboxd: Boolean(a.syncedFromLetterboxd || b.syncedFromLetterboxd),
    letterboxdRewatch: Boolean(a.letterboxdRewatch || b.letterboxdRewatch),
  };
}

/**
 * Deduplicates a list of MediaItems, merging richer metadata & multi-season AniList nodes.
 */
export function dedupeMediaList(items: MediaItem[]): MediaItem[] {
  const result: MediaItem[] = [];
  for (const item of items) {
    const existingIdx = result.findIndex((existing) => isSameMediaItem(existing, item));
    if (existingIdx >= 0) {
      result[existingIdx] = mergeMediaItems(result[existingIdx], item);
    } else {
      result.push(item);
    }
  }
  return result;
}

/**
 * Deduplicates a user's WatchlistEntry library losslessly and reports how many duplicates were merged.
 */
/**
 * Title keys under which an item can be found as a duplicate candidate:
 * raw normalized titles (all media types) plus series base keys (non-movies).
 * Mirrors the indexing in `createEntryMatcher`.
 */
export function getDuplicateTitleKeys(item: MediaItem): string[] {
  const keys = new Set<string>();
  for (const rawTitle of [item.title, item.originalTitle]) {
    const alnum = normalizeTitleAlnum(rawTitle);
    if (alnum.length >= 2) keys.add(alnum);
  }
  if (item.mediaType !== 'movie') {
    for (const baseKey of getSeriesBaseTitleKeys(item)) {
      keys.add(baseKey);
    }
  }
  return Array.from(keys);
}

/**
 * Collects, in list order, the indexes of entries that could match `item`
 * (by id, external id, or title key). Callers must verify candidates with
 * `isSameMediaItem` — keys only narrow the search, they don't prove a match.
 */
export function collectDuplicateCandidateIndexes(
  item: MediaItem,
  byId: Map<string, number>,
  byExternalId: Map<string, number>,
  byTitleKey: Map<string, number[]>,
): number[] {
  const candidates = new Set<number>();
  const idIdx = byId.get(item.id);
  if (idIdx !== undefined) candidates.add(idIdx);
  for (const extKey of getExternalIdKeys(item)) {
    const extIdx = byExternalId.get(extKey);
    if (extIdx !== undefined) candidates.add(extIdx);
  }
  for (const titleKey of getDuplicateTitleKeys(item)) {
    const bucket = byTitleKey.get(titleKey);
    if (bucket) for (const idx of bucket) candidates.add(idx);
  }
  return Array.from(candidates).sort((a, b) => a - b);
}

/** Registers `entry` (at `idx`) in the duplicate-lookup indexes. */
export function registerDuplicateIndex(
  entry: MediaItem,
  idx: number,
  byId: Map<string, number>,
  byExternalId: Map<string, number>,
  byTitleKey: Map<string, number[]>,
): void {
  if (!byId.has(entry.id)) byId.set(entry.id, idx);
  for (const extKey of getExternalIdKeys(entry)) {
    if (!byExternalId.has(extKey)) byExternalId.set(extKey, idx);
  }
  for (const titleKey of getDuplicateTitleKeys(entry)) {
    const bucket = byTitleKey.get(titleKey);
    if (bucket) {
      if (!bucket.includes(idx)) bucket.push(idx);
    } else {
      byTitleKey.set(titleKey, [idx]);
    }
  }
}

export function dedupeWatchlistEntries(entries: WatchlistEntry[]): {
  entries: WatchlistEntry[];
  removedCount: number;
} {
  const result: WatchlistEntry[] = [];
  let removedCount = 0;

  // Indexed lookup instead of an O(n²) findIndex + isSameMediaItem scan per
  // entry: with ~400 entries the scan blew the Worker free-plan CPU budget
  // (503 / error 1102) during cloud sync merges.
  const byId = new Map<string, number>();
  const byExternalId = new Map<string, number>();
  const byTitleKey = new Map<string, number[]>();

  for (const entry of entries) {
    const candidates = collectDuplicateCandidateIndexes(entry, byId, byExternalId, byTitleKey);
    const existingIdx = candidates.find((idx) => isSameMediaItem(result[idx], entry));
    if (existingIdx !== undefined) {
      result[existingIdx] = mergeWatchlistEntries(result[existingIdx], entry);
      registerDuplicateIndex(result[existingIdx], existingIdx, byId, byExternalId, byTitleKey);
      removedCount++;
    } else {
      registerDuplicateIndex(entry, result.length, byId, byExternalId, byTitleKey);
      result.push(entry);
    }
  }

  return { entries: result, removedCount };
}

/**
 * Finds the matching WatchlistEntry in a user's library for any MediaItem.
 */
export function findMatchingEntry(
  entries: WatchlistEntry[],
  item: MediaItem | null | undefined,
): WatchlistEntry | undefined {
  if (!item) return undefined;
  return entries.find((entry) => isSameMediaItem(entry, item));
}

/**
 * Builds an indexed matcher for O(1) average WatchlistEntry lookups across large grids.
 */
export function createEntryMatcher(
  entries: WatchlistEntry[],
): (item: MediaItem | null | undefined) => WatchlistEntry | undefined {
  const byId = new Map<string, WatchlistEntry>();
  const byExtId = new Map<string, WatchlistEntry>();
  const byTitleKey = new Map<string, WatchlistEntry[]>();

  const pushTitleKey = (key: string, entry: WatchlistEntry) => {
    if (key.length < 2) return;
    const bucket = byTitleKey.get(key);
    if (bucket) {
      if (!bucket.includes(entry)) bucket.push(entry);
    } else {
      byTitleKey.set(key, [entry]);
    }
  };

  for (const entry of entries) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
    for (const extKey of getExternalIdKeys(entry)) {
      if (!byExtId.has(extKey)) byExtId.set(extKey, entry);
    }
    for (const rawTitle of [entry.title, entry.originalTitle]) {
      if (rawTitle) pushTitleKey(normalizeTitleAlnum(rawTitle), entry);
    }
    if (entry.mediaType !== 'movie') {
      for (const baseKey of getSeriesBaseTitleKeys(entry)) {
        pushTitleKey(baseKey, entry);
      }
    }
  }

  return (item: MediaItem | null | undefined) => {
    if (!item) return undefined;
    const direct = byId.get(item.id);
    if (direct) return direct;

    for (const extKey of getExternalIdKeys(item)) {
      const extHit = byExtId.get(extKey);
      if (extHit) return extHit;
    }

    const candidateKeys = new Set<string>();
    for (const rawTitle of [item.title, item.originalTitle]) {
      if (rawTitle) {
        const k = normalizeTitleAlnum(rawTitle);
        if (k.length >= 2) candidateKeys.add(k);
      }
    }
    if (item.mediaType !== 'movie') {
      for (const baseKey of getSeriesBaseTitleKeys(item)) {
        candidateKeys.add(baseKey);
      }
    }

    for (const key of candidateKeys) {
      const candidates = byTitleKey.get(key);
      if (!candidates) continue;
      for (const candidate of candidates) {
        if (isSameMediaItem(candidate, item)) {
          return candidate;
        }
      }
    }

    return undefined;
  };
}
