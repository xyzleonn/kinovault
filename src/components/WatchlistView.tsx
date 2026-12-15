import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import type {
  AppSettings,
  CustomList,
  MediaItem,
  RatingSource,
  TasteProfile,
  WatchlistEntry,
  WatchStatus,
} from '../types/media';
import { useDiscoverColumns } from '../hooks/useDiscoverFeed';
import { MediaCard } from './MediaCard';
import { WatchlistFilterBar } from './WatchlistFilterBar';
import { CustomListsStrip, TopFourShowcase } from './ListsPanel';
import { tr, tx } from '../utils/i18n';
import {
  applyWatchlistFiltersAndSort,
  DEFAULT_FILTER_STATE,
  extractLibraryGenres,
  loadSavedSort,
  saveSortPreference,
  type WatchlistFilterState,
} from '../utils/filterSort';

// Target chunk size; rounded up to complete grid rows so no ragged row appears.
const WATCHLIST_PAGE_TARGET = 40;
const NOOP = () => {};

interface WatchlistViewProps {
  entries: WatchlistEntry[];
  profile: TasteProfile;
  settings: AppSettings;
  enrichingCount: number;
  customLists: CustomList[];
  topFourIds: string[];
  onCreateList: (name: string, emoji: string, ranked: boolean, description?: string) => void;
  onDeleteList: (listId: string) => void;
  onMoveInList: (listId: string, entryId: string, delta: -1 | 1) => void;
  onToggleTopFour: (entryId: string) => void;
  onRequestPoster: (entryId: string) => void;
  onBrokenPoster: (entryId: string) => void;
  onChangeRatingSource: (source: RatingSource) => void;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onToggleWatched: (item: MediaItem) => void;
  onIncrementEpisode: (entryId: string) => void;
  onOpenCustomAdd: () => void;
  onOpenLetterboxd: () => void;
  onGoSearch: () => void;
}

export function WatchlistView({
  entries,
  profile,
  settings,
  enrichingCount,
  customLists,
  topFourIds,
  onCreateList,
  onDeleteList,
  onMoveInList,
  onToggleTopFour,
  onRequestPoster,
  onBrokenPoster,
  onChangeRatingSource,
  onOpenDetail,
  onToggleWatched,
  onIncrementEpisode,
  onOpenCustomAdd,
  onOpenLetterboxd,
  onGoSearch,
}: WatchlistViewProps) {
  const [activeListId, setActiveListId] = useState<string | 'all'>('all');
  const [filterState, setFilterState] = useState<WatchlistFilterState>(() => {
    const saved = loadSavedSort();
    return {
      ...DEFAULT_FILTER_STATE,
      sortBy: saved.sortBy,
      sortDir: saved.sortDir,
    };
  });
  const { columns } = useDiscoverColumns();
  const watchlistPageSize = useMemo(
    () => Math.ceil(WATCHLIST_PAGE_TARGET / columns) * columns,
    [columns],
  );
  const [visibleCount, setVisibleCount] = useState(watchlistPageSize);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveSortPreference(filterState.sortBy, filterState.sortDir);
  }, [filterState.sortBy, filterState.sortDir]);

  useEffect(() => {
    setVisibleCount(watchlistPageSize);
  }, [activeListId, filterState, watchlistPageSize]);

  const updateFilterState = useCallback((patch: Partial<WatchlistFilterState>) => {
    setFilterState((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetAllFilters = useCallback(() => {
    setFilterState((prev) => ({
      ...DEFAULT_FILTER_STATE,
      sortBy: prev.sortBy,
      sortDir: prev.sortDir,
    }));
  }, []);

  const letterboxdCount = useMemo(
    () => entries.filter((e) => e.syncedFromLetterboxd).length,
    [entries],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<WatchStatus, number> = {
      watchlist: 0,
      watching: 0,
      watched: 0,
      on_hold: 0,
      dropped: 0,
    };
    for (const e of entries) {
      counts[e.watchStatus] = (counts[e.watchStatus] ?? 0) + 1;
    }
    return counts;
  }, [entries]);

  const availableGenres = useMemo(() => extractLibraryGenres(entries, 14), [entries]);

  const entryById = useMemo(
    () => new Map(entries.map((e) => [e.id, e])),
    [entries],
  );

  const activeList = useMemo(
    () => (activeListId === 'all' ? null : customLists.find((l) => l.id === activeListId) ?? null),
    [activeListId, customLists],
  );

  const filtered = useMemo(() => {
    const base = activeList
      ? activeList.itemIds
          .map((id) => entryById.get(id))
          .filter((e): e is WatchlistEntry => Boolean(e))
      : entries;

    const result = applyWatchlistFiltersAndSort(
      base,
      filterState,
      settings.mySubscriptions,
      settings.preferredRatingSource,
    );

    if (activeList?.ranked && filterState.sortBy === 'updated' && !filterState.query.trim()) {
      const rankMap = new Map(activeList.itemIds.map((id, idx) => [id, idx]));
      return [...result].sort((a, b) => (rankMap.get(a.id) ?? 999) - (rankMap.get(b.id) ?? 999));
    }
    return result;
  }, [entries, entryById, activeList, filterState, settings.mySubscriptions, settings.preferredRatingSource]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );
  const hasMoreItems = visibleCount < filtered.length;

  useEffect(() => {
    if (!hasMoreItems) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisibleCount(filtered.length);
      return;
    }
    const observer = new IntersectionObserver(
      (obsEntries) => {
        if (obsEntries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filtered.length, prev + watchlistPageSize));
        }
      },
      { rootMargin: '500px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreItems, filtered.length, watchlistPageSize]);

  const lang = settings.language;

  return (
    <section aria-label={tx(lang, 'Meine Watchlist & Bibliothek', 'My Watchlist & Library')}>
      {/* Stats Strip */}
      <div className="stats-strip">
        <div className="stat-tile">
          <span className="stat-label">Watchlist</span>
          <span className="stat-value">
            {profile.totalWatchlist} <span className="stat-sub">{tx(lang, 'offen', 'queued')}</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">{tx(lang, 'Schaue ich', 'Watching')}</span>
          <span className="stat-value">
            {statusCounts.watching} <span className="stat-sub">{tx(lang, 'aktiv', 'active')}</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">{tx(lang, 'Gesehen', 'Watched')}</span>
          <span className="stat-value">
            {profile.totalWatched}{' '}
            <span className="stat-sub">~{profile.totalHoursEstimated} {tx(lang, 'Std.', 'hrs')}</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">{tx(lang, 'Ø Bewertung', 'Avg Rating')}</span>
          <span className="stat-value">
            {profile.averageRating > 0 ? profile.averageRating.toFixed(1) : '–'}
            <Star size={16} fill="var(--gold)" color="var(--gold)" />
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Letterboxd Sync</span>
          <span className="stat-value">
            {letterboxdCount}{' '}
            <span className="stat-sub">
              {settings.letterboxdUsername ? `@${settings.letterboxdUsername}` : tx(lang, 'bereit', 'ready')}
            </span>
          </span>
        </div>
      </div>

      {/* Top 4 Showcase & Custom Lists */}
      <TopFourShowcase
        entries={entries}
        topFourIds={topFourIds}
        onOpenDetail={onOpenDetail}
        onToggleTopFour={onToggleTopFour}
      />

      <CustomListsStrip
        lists={customLists}
        activeListId={activeListId}
        onSelectList={setActiveListId}
        onCreateList={onCreateList}
        onDeleteList={onDeleteList}
      />

      {/* Upgraded Studio Filter & Sort Menu */}
      <WatchlistFilterBar
        state={filterState}
        totalCount={entries.length}
        filteredCount={filtered.length}
        typeCounts={profile.preferredTypes}
        statusCounts={statusCounts}
        availableGenres={availableGenres}
        preferredRatingSource={settings.preferredRatingSource}
        onChangeState={updateFilterState}
        onResetAll={resetAllFilters}
        onChangeRatingSource={onChangeRatingSource}
        onOpenCustomAdd={onOpenCustomAdd}
      />

      {enrichingCount > 0 && (
        <div className="enriching-pill">
          <Loader2 size={14} className="spin" color="var(--accent)" />
          <span>{tr('Lade fehlende Letterboxd-Poster & Infos automatisch…', 'Loading missing Letterboxd posters & info automatically…')} ({enrichingCount} {tr('offen', 'left')})</span>
        </div>
      )}

      {/* Grid or Empty State */}
      {filtered.length > 0 ? (
        <>
          <div className="media-grid">
            {visibleItems.map((entry, idx) => (
              <MediaCard
                key={entry.id}
                item={entry}
                entry={entry}
                mySubscriptions={settings.mySubscriptions}
                preferredRatingSource={settings.preferredRatingSource}
                rankNumber={activeList?.ranked ? idx + 1 : undefined}
                onMoveRank={
                  activeList?.ranked
                    ? (delta) => onMoveInList(activeList.id, entry.id, delta)
                    : undefined
                }
                onOpenDetail={onOpenDetail}
                onQuickAdd={NOOP}
                onToggleWatched={onToggleWatched}
                onIncrementEpisode={onIncrementEpisode}
                onRequestPoster={onRequestPoster}
                onBrokenPoster={onBrokenPoster}
              />
            ))}
          </div>
          {hasMoreItems && (
            <div ref={sentinelRef} className="discover-sentinel" aria-hidden="true" />
          )}
        </>
      ) : (
        <div className="empty-state">
          <h3>{entries.length === 0 ? tr('Deine Bibliothek ist noch leer', 'Your library is still empty') : tr('Keine Einträge für diesen Filter', 'No entries for this filter')}</h3>
          <p>
            {entries.length === 0
              ? tr('Verbinde deinen Letterboxd-Account (Live-Sync oder ZIP-Import) oder suche nach Filmen, Serien und Anime.', 'Connect your Letterboxd account (live sync or ZIP import) or search for movies, series and anime.')
              : tr('Passe deine Filter an, synchronisiere deinen Letterboxd-Account oder suche nach neuen Filmen, Serien und Anime.', 'Adjust your filters, sync your Letterboxd account or search for new movies, series and anime.')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {entries.length > 0 && (
              <button type="button" className="btn" onClick={resetAllFilters}>
                {tr('Filter zurücksetzen', 'Reset filters')}
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={onOpenLetterboxd}>
              {tr('Letterboxd syncen', 'Sync Letterboxd')}
            </button>
            <button type="button" className="btn" onClick={onGoSearch}>
              {tr('Titel suchen', 'Search titles')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
