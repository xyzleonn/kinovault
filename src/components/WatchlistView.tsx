import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { MediaCard } from './MediaCard';
import { WatchlistFilterBar } from './WatchlistFilterBar';
import { CustomListsStrip, TopFourShowcase } from './ListsPanel';
import {
  applyWatchlistFiltersAndSort,
  DEFAULT_FILTER_STATE,
  extractLibraryGenres,
  loadSavedSort,
  saveSortPreference,
  type WatchlistFilterState,
} from '../utils/filterSort';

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

  useEffect(() => {
    saveSortPreference(filterState.sortBy, filterState.sortDir);
  }, [filterState.sortBy, filterState.sortDir]);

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

  const activeList = useMemo(
    () => (activeListId === 'all' ? null : customLists.find((l) => l.id === activeListId) ?? null),
    [activeListId, customLists],
  );

  const filtered = useMemo(() => {
    const base = activeList
      ? activeList.itemIds
          .map((id) => entries.find((e) => e.id === id))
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
  }, [entries, activeList, filterState, settings.mySubscriptions, settings.preferredRatingSource]);

  return (
    <section aria-label="Meine Watchlist & Bibliothek">
      {/* Stats Strip */}
      <div className="stats-strip">
        <div className="stat-tile">
          <span className="stat-label">Watchlist</span>
          <span className="stat-value">
            {profile.totalWatchlist} <span className="stat-sub">offen</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Schaue ich</span>
          <span className="stat-value">
            {statusCounts.watching} <span className="stat-sub">aktiv</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Gesehen</span>
          <span className="stat-value">
            {profile.totalWatched}{' '}
            <span className="stat-sub">~{profile.totalHoursEstimated} Std.</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Ø Bewertung</span>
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
              {settings.letterboxdUsername ? `@${settings.letterboxdUsername}` : 'bereit'}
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
          <span>Lade fehlende Letterboxd-Poster &amp; Infos automatisch… ({enrichingCount} offen)</span>
        </div>
      )}

      {/* Grid or Empty State */}
      {filtered.length > 0 ? (
        <div className="media-grid">
          {filtered.map((entry, idx) => (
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
              onQuickAdd={() => {}}
              onToggleWatched={onToggleWatched}
              onIncrementEpisode={onIncrementEpisode}
              onRequestPoster={onRequestPoster}
              onBrokenPoster={onBrokenPoster}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h3>{entries.length === 0 ? 'Deine Bibliothek ist noch leer' : 'Keine Einträge für diesen Filter'}</h3>
          <p>
            {entries.length === 0
              ? 'Verbinde deinen Letterboxd-Account (Live-Sync oder ZIP-Import) oder suche nach Filmen, Serien und Anime.'
              : 'Passe deine Filter an, synchronisiere deinen Letterboxd-Account oder suche nach neuen Filmen, Serien und Anime.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {entries.length > 0 && (
              <button type="button" className="btn" onClick={resetAllFilters}>
                Filter zurücksetzen
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={onOpenLetterboxd}>
              Letterboxd syncen
            </button>
            <button type="button" className="btn" onClick={onGoSearch}>
              Titel suchen
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
