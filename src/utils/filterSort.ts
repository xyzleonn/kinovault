import type { MediaType, RatingSource, WatchlistEntry, WatchStatus } from '../types/media';
import { tr } from './i18n';
import { getSortScore, resolveCardRating } from './ratingsHelper';
import { canPersistLocally, getScopedStorageKey } from '../services/storage';

export type SortKey =
  | 'updated'
  | 'added'
  | 'rating'
  | 'release'
  | 'title'
  | 'runtime'
  | 'box_office';

export type SortDirection = 'desc' | 'asc';

export type RatingFilter = 'all' | '4.5' | '4.0' | '3.5' | '3.0' | 'rated' | 'unrated';

export type ReleaseFilter =
  | 'all'
  | 'upcoming'
  | 'recent'
  | '2020s'
  | '2010s'
  | '2000s'
  | '1990s'
  | 'classic';

export interface WatchlistFilterState {
  typeFilter: MediaType | 'all';
  statusFilter: WatchStatus | 'all';
  ratingFilter: RatingFilter;
  releaseFilter: ReleaseFilter;
  genreFilter: string;
  providerFilter: string;
  onlyMySubs: boolean;
  onlyFavorites: boolean;
  onlyWithTrailer: boolean;
  query: string;
  sortBy: SortKey;
  sortDir: SortDirection;
}

export const DEFAULT_FILTER_STATE: WatchlistFilterState = {
  typeFilter: 'all',
  statusFilter: 'all',
  ratingFilter: 'all',
  releaseFilter: 'all',
  genreFilter: 'all',
  providerFilter: 'all',
  onlyMySubs: false,
  onlyFavorites: false,
  onlyWithTrailer: false,
  query: '',
  sortBy: 'updated',
  sortDir: 'desc',
};

export const SORT_OPTIONS: {
  id: SortKey;
  label: string;
  defaultDir: SortDirection;
  descHint: string;
  ascHint: string;
}[] = [
  { id: 'updated', get label() { return tr('Zuletzt aktualisiert', 'Recently updated'); }, defaultDir: 'desc', get descHint() { return tr('Neueste zuerst', 'Newest first'); }, get ascHint() { return tr('Älteste zuerst', 'Oldest first'); } },
  { id: 'rating', get label() { return tr('Bewertung', 'Rating'); }, defaultDir: 'desc', get descHint() { return tr('Beste zuerst', 'Best first'); }, get ascHint() { return tr('Niedrigste zuerst', 'Lowest first'); } },
  { id: 'release', get label() { return tr('Release / Jahr', 'Release / year'); }, defaultDir: 'desc', get descHint() { return tr('Neueste zuerst', 'Newest first'); }, get ascHint() { return tr('Älteste Klassiker zuerst', 'Oldest classics first'); } },
  { id: 'added', get label() { return tr('Hinzugefügt am', 'Date added'); }, defaultDir: 'desc', get descHint() { return tr('Neueste zuerst', 'Newest first'); }, get ascHint() { return tr('Älteste zuerst', 'Oldest first'); } },
  { id: 'title', get label() { return tr('Titel', 'Title'); }, defaultDir: 'asc', descHint: 'Z → A', ascHint: 'A → Z' },
  { id: 'runtime', get label() { return tr('Laufzeit', 'Runtime'); }, defaultDir: 'desc', get descHint() { return tr('Längste zuerst', 'Longest first'); }, get ascHint() { return tr('Kürzeste zuerst', 'Shortest first'); } },
  { id: 'box_office', get label() { return tr('Einspielergebnis', 'Box office'); }, defaultDir: 'desc', get descHint() { return tr('Höchstes zuerst', 'Highest first'); }, get ascHint() { return tr('Niedrigstes zuerst', 'Lowest first'); } },
];

export const RATING_FILTER_OPTIONS: { id: RatingFilter; label: string; shortLabel: string }[] = [
  { id: 'all', get label() { return tr('Alle', 'All'); }, get shortLabel() { return tr('Alle', 'All'); } },
  { id: '4.5', label: '★ 4.5+ / 9.0+', shortLabel: '≥ 4.5★' },
  { id: '4.0', label: '★ 4.0+ / 8.0+', shortLabel: '≥ 4.0★' },
  { id: '3.5', label: '★ 3.5+ / 7.0+', shortLabel: '≥ 3.5★' },
  { id: '3.0', label: '★ 3.0+ / 6.0+', shortLabel: '≥ 3.0★' },
  { id: 'rated', get label() { return tr('Nur bewertet', 'Rated only'); }, get shortLabel() { return tr('Bewertet', 'Rated'); } },
  { id: 'unrated', get label() { return tr('Noch unbewertet', 'Not yet rated'); }, get shortLabel() { return tr('Unbewertet', 'Unrated'); } },
];

export const RELEASE_FILTER_OPTIONS: { id: ReleaseFilter; label: string }[] = [
  { id: 'all', get label() { return tr('Alle Zeiten', 'All time'); } },
  { id: 'upcoming', get label() { return tr('Kommend / Bald', 'Upcoming / soon'); } },
  {
    id: 'recent',
    get label() {
      const y = new Date().getFullYear();
      return tr(`Neu (${y - 1}–${y})`, `New (${y - 1}–${y})`);
    },
  },
  { id: '2020s', get label() { return tr('2020er', '2020s'); } },
  { id: '2010s', get label() { return tr('2010er', '2010s'); } },
  { id: '2000s', get label() { return tr('2000er', '2000s'); } },
  { id: '1990s', get label() { return tr('1990er', '1990s'); } },
  { id: 'classic', get label() { return tr('Klassiker (< 1990)', 'Classics (< 1990)'); } },
];

export function loadSavedSort(): { sortBy: SortKey; sortDir: SortDirection } {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('sort'));
    if (!raw) return { sortBy: 'updated', sortDir: 'desc' };
    const parsed = JSON.parse(raw) as { sortBy?: SortKey; sortDir?: SortDirection };
    const validKey = SORT_OPTIONS.some((o) => o.id === parsed.sortBy) ? parsed.sortBy! : 'updated';
    const validDir = parsed.sortDir === 'asc' || parsed.sortDir === 'desc' ? parsed.sortDir : 'desc';
    return { sortBy: validKey, sortDir: validDir };
  } catch {
    return { sortBy: 'updated', sortDir: 'desc' };
  }
}

export function saveSortPreference(sortBy: SortKey, sortDir: SortDirection): void {
  if (!canPersistLocally()) return;
  try {
    localStorage.setItem(getScopedStorageKey('sort'), JSON.stringify({ sortBy, sortDir }));
  } catch {
    // Ignore storage errors
  }
}

export function extractLibraryGenres(entries: WatchlistEntry[], limit = 14): { genre: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    for (const g of e.genres) {
      const clean = g.trim();
      if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre, 'de'))
    .slice(0, limit);
}

export function countActiveDrawerFilters(state: WatchlistFilterState): number {
  let count = 0;
  if (state.ratingFilter !== 'all') count++;
  if (state.releaseFilter !== 'all') count++;
  if (state.genreFilter !== 'all') count++;
  if (state.providerFilter !== 'all') count++;
  if (state.onlyMySubs) count++;
  if (state.onlyFavorites) count++;
  if (state.onlyWithTrailer) count++;
  return count;
}

function getReleaseTimestamp(entry: WatchlistEntry): number | null {
  if (entry.releaseDate) {
    const ts = Date.parse(entry.releaseDate);
    if (!Number.isNaN(ts)) return ts;
  }
  if (entry.year) {
    return Date.UTC(entry.year, 0, 1);
  }
  return null;
}

export function applyWatchlistFiltersAndSort(
  entries: WatchlistEntry[],
  state: WatchlistFilterState,
  mySubscriptions: string[],
  preferredRatingSource: RatingSource,
): WatchlistEntry[] {
  const q = state.query.trim().toLowerCase();
  const todayIso = new Date().toISOString().slice(0, 10);

  const filtered = entries.filter((entry) => {
    if (state.typeFilter !== 'all' && entry.mediaType !== state.typeFilter) return false;
    if (state.statusFilter !== 'all' && entry.watchStatus !== state.statusFilter) return false;

    if (state.ratingFilter !== 'all') {
      const resolved = resolveCardRating(entry, entry, preferredRatingSource);
      const score10 = resolved?.normalized10 ?? 0;
      if (state.ratingFilter === 'rated' && !resolved) return false;
      if (state.ratingFilter === 'unrated' && Boolean(entry.userRating)) return false;
      if (state.ratingFilter === '4.5' && score10 < 9.0) return false;
      if (state.ratingFilter === '4.0' && score10 < 8.0) return false;
      if (state.ratingFilter === '3.5' && score10 < 7.0) return false;
      if (state.ratingFilter === '3.0' && score10 < 6.0) return false;
    }

    if (state.releaseFilter !== 'all') {
      const yr = entry.year ?? (entry.releaseDate ? Number.parseInt(entry.releaseDate.slice(0, 4), 10) : undefined);
      const isUpcoming =
        entry.statusTag === 'upcoming' ||
        Boolean(entry.releaseDate && entry.releaseDate > todayIso) ||
        Boolean(yr && yr > new Date().getFullYear());

      if (state.releaseFilter === 'upcoming' && !isUpcoming) return false;
      if (state.releaseFilter === 'recent' && (!yr || yr < new Date().getFullYear() - 1 || yr > new Date().getFullYear())) return false;
      if (state.releaseFilter === '2020s' && (!yr || yr < 2020 || yr > 2029)) return false;
      if (state.releaseFilter === '2010s' && (!yr || yr < 2010 || yr > 2019)) return false;
      if (state.releaseFilter === '2000s' && (!yr || yr < 2000 || yr > 2009)) return false;
      if (state.releaseFilter === '1990s' && (!yr || yr < 1990 || yr > 1999)) return false;
      if (state.releaseFilter === 'classic' && (!yr || yr >= 1990)) return false;
    }

    if (state.genreFilter !== 'all') {
      if (!entry.genres.some((g) => g.toLowerCase() === state.genreFilter.toLowerCase())) return false;
    }

    if (state.onlyMySubs) {
      const hasSub = entry.providers.some(
        (p) => p.accessType === 'flatrate' && mySubscriptions.includes(p.id),
      );
      if (!hasSub) return false;
    }

    if (state.providerFilter !== 'all') {
      if (!entry.providers.some((p) => p.id === state.providerFilter)) return false;
    }

    if (state.onlyFavorites && !entry.favorite) return false;
    if (state.onlyWithTrailer && !entry.trailerYoutubeId && !entry.trailerUrl) return false;

    if (q) {
      const hit =
        entry.title.toLowerCase().includes(q) ||
        entry.originalTitle?.toLowerCase().includes(q) ||
        entry.genres.some((g) => g.toLowerCase().includes(q)) ||
        entry.facts?.directors?.some((d) => d.toLowerCase().includes(q)) ||
        entry.facts?.studios?.some((s) => s.toLowerCase().includes(q)) ||
        entry.notes?.toLowerCase().includes(q);
      if (!hit) return false;
    }

    return true;
  });

  const dirMul = state.sortDir === 'asc' ? 1 : -1;

  // Keep entries with missing numeric sort values cleanly at the end regardless of direction
  const compareNullableNum = (
    aVal: number | null | undefined,
    bVal: number | null | undefined,
    allowNegative = false,
  ) => {
    const aHas = typeof aVal === 'number' && Number.isFinite(aVal) && (allowNegative || aVal > 0);
    const bHas = typeof bVal === 'number' && Number.isFinite(bVal) && (allowNegative || bVal > 0);
    if (!aHas && !bHas) return 0;
    if (!aHas) return 1;
    if (!bHas) return -1;
    return (aVal! - bVal!) * dirMul;
  };

  return filtered.sort((a, b) => {
    switch (state.sortBy) {
      case 'rating': {
        const ra = getSortScore(a, a, preferredRatingSource);
        const rb = getSortScore(b, b, preferredRatingSource);
        return compareNullableNum(ra || null, rb || null) || a.title.localeCompare(b.title, 'de');
      }
      case 'release': {
        const ta = getReleaseTimestamp(a);
        const tb = getReleaseTimestamp(b);
        return compareNullableNum(ta, tb, true) || a.title.localeCompare(b.title, 'de');
      }
      case 'title':
        return a.title.localeCompare(b.title, 'de') * dirMul;
      case 'runtime':
        return compareNullableNum(a.runtimeMinutes, b.runtimeMinutes) || a.title.localeCompare(b.title, 'de');
      case 'box_office':
        return (
          compareNullableNum(a.facts?.boxOfficeUsd, b.facts?.boxOfficeUsd) ||
          a.title.localeCompare(b.title, 'de')
        );
      case 'added':
        return a.addedAt.localeCompare(b.addedAt) * dirMul;
      case 'updated':
      default:
        return a.updatedAt.localeCompare(b.updatedAt) * dirMul;
    }
  });
}
