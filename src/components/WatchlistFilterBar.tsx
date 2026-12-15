import { useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Calendar,
  Film,
  Heart,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  X,
} from 'lucide-react';
import type { MediaType, RatingSource, WatchStatus } from '../types/media';
import { AppSelect } from './AppSelect';
import { SUBSCRIPTION_OPTIONS } from '../services/streamingHelpers';
import { getWatchStatusLabel } from '../utils/formatters';
import { RATING_SOURCE_OPTIONS } from '../utils/ratingsHelper';
import {
  countActiveDrawerFilters,
  DEFAULT_FILTER_STATE,
  RATING_FILTER_OPTIONS,
  RELEASE_FILTER_OPTIONS,
  SORT_OPTIONS,
  type RatingFilter,
  type ReleaseFilter,
  type SortKey,
  type WatchlistFilterState,
} from '../utils/filterSort';
import { getUiLanguage, tr } from '../utils/i18n';

interface WatchlistFilterBarProps {
  state: WatchlistFilterState;
  totalCount: number;
  filteredCount: number;
  typeCounts: Record<MediaType, number>;
  statusCounts: Record<WatchStatus, number>;
  availableGenres: { genre: string; count: number }[];
  preferredRatingSource: RatingSource;
  onChangeState: (patch: Partial<WatchlistFilterState>) => void;
  onResetAll: () => void;
  onChangeRatingSource: (source: RatingSource) => void;
  onOpenCustomAdd: () => void;
}

export function WatchlistFilterBar({
  state,
  totalCount,
  filteredCount,
  typeCounts,
  statusCounts,
  availableGenres,
  preferredRatingSource,
  onChangeState,
  onResetAll,
  onChangeRatingSource,
  onOpenCustomAdd,
}: WatchlistFilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeDrawerCount = countActiveDrawerFilters(state);
  const currentSortMeta = SORT_OPTIONS.find((s) => s.id === state.sortBy) ?? SORT_OPTIONS[0];
  const dirLabel = state.sortDir === 'desc' ? currentSortMeta.descHint : currentSortMeta.ascHint;

  const handleSortKeyChange = (nextKey: SortKey) => {
    const meta = SORT_OPTIONS.find((s) => s.id === nextKey);
    onChangeState({
      sortBy: nextKey,
      sortDir: meta?.defaultDir ?? 'desc',
    });
  };

  const toggleSortDir = () => {
    onChangeState({ sortDir: state.sortDir === 'desc' ? 'asc' : 'desc' });
  };

  // Build removable active filter badges
  const activeBadges: { key: string; label: string; onClear: () => void }[] = [];
  if (state.ratingFilter !== 'all') {
    const label = RATING_FILTER_OPTIONS.find((o) => o.id === state.ratingFilter)?.shortLabel ?? state.ratingFilter;
    activeBadges.push({
      key: 'rating',
      label: `${tr('Bewertung', 'Rating')}: ${label}`,
      onClear: () => onChangeState({ ratingFilter: 'all' }),
    });
  }
  if (state.releaseFilter !== 'all') {
    const label = RELEASE_FILTER_OPTIONS.find((o) => o.id === state.releaseFilter)?.label ?? state.releaseFilter;
    activeBadges.push({
      key: 'release',
      label: `Release: ${label}`,
      onClear: () => onChangeState({ releaseFilter: 'all' }),
    });
  }
  if (state.genreFilter !== 'all') {
    activeBadges.push({
      key: 'genre',
      label: `Genre: ${state.genreFilter}`,
      onClear: () => onChangeState({ genreFilter: 'all' }),
    });
  }
  if (state.onlyMySubs) {
    activeBadges.push({
      key: 'subs',
      label: tr('In meinen Abos', 'On my services'),
      onClear: () => onChangeState({ onlyMySubs: false }),
    });
  }
  if (state.providerFilter !== 'all') {
    const name =
      state.providerFilter === 'kino'
        ? tr('Im Kino', 'In cinemas')
        : SUBSCRIPTION_OPTIONS.find((p) => p.id === state.providerFilter)?.name ?? state.providerFilter;
    activeBadges.push({
      key: 'provider',
      label: `${tr('Anbieter', 'Provider')}: ${name}`,
      onClear: () => onChangeState({ providerFilter: 'all' }),
    });
  }
  if (state.onlyFavorites) {
    activeBadges.push({
      key: 'fav',
      label: tr('Nur Favoriten', 'Favorites only'),
      onClear: () => onChangeState({ onlyFavorites: false }),
    });
  }
  if (state.onlyWithTrailer) {
    activeBadges.push({
      key: 'trailer',
      label: tr('Mit Trailer', 'With trailer'),
      onClear: () => onChangeState({ onlyWithTrailer: false }),
    });
  }

  const hasAnyFilter =
    activeBadges.length > 0 ||
    state.typeFilter !== 'all' ||
    state.statusFilter !== 'all' ||
    Boolean(state.query.trim());

  return (
    <div className="filter-studio">
      {/* 1. Primary Command Bar */}
      <div className="command-bar">
        <div className="segmented-control" role="group" aria-label={tr('Kategorie wählen', 'Choose category')}>
          {(
            [
              { id: 'all', label: tr('Alle', 'All'), count: totalCount },
              { id: 'movie', label: tr('Filme', 'Movies'), count: typeCounts.movie },
              { id: 'tv', label: tr('Serien', 'Series'), count: typeCounts.tv },
              { id: 'anime', label: 'Anime', count: typeCounts.anime },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="segmented-btn"
              aria-pressed={state.typeFilter === tab.id}
              onClick={() => onChangeState({ typeFilter: tab.id })}
            >
              <span>{tab.label}</span>
              <span className="segmented-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="command-search">
          <Search size={15} className="command-search__icon" />
          <input
            type="search"
            className="command-search__input"
            placeholder={tr('Titel, Genre, Regie oder Notiz…', 'Title, genre, director or note…')}
            value={state.query}
            onChange={(e) => onChangeState({ query: e.target.value })}
            aria-label={tr('In deiner Watchlist suchen', 'Search your watchlist')}
          />
          {state.query && (
            <button
              type="button"
              className="command-search__clear"
              onClick={() => onChangeState({ query: '' })}
              aria-label={tr('Suche leeren', 'Clear search')}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="command-controls">
          {/* Glued Sort Field + Ascending/Descending Toggle */}
          <div className="sort-combo" role="group" aria-label={tr('Sortierung und Richtung', 'Sorting and direction')}>
            <AppSelect
              variant="plain"
              ariaLabel={tr('Sortierkriterium', 'Sort criterion')}
              value={state.sortBy}
              onChange={(v) => handleSortKeyChange(v as SortKey)}
              options={SORT_OPTIONS.map((opt) => ({ value: opt.id, label: `Sort: ${opt.label}` }))}
            />
            <button
              type="button"
              className="sort-dir-btn"
              onClick={toggleSortDir}
              aria-label={`${tr('Sortierrichtung umschalten (aktuell', 'Toggle sort direction (current')}: ${state.sortDir === 'desc' ? tr('Absteigend', 'Descending') : tr('Aufsteigend', 'Ascending')} – ${dirLabel})`}
              title={`${state.sortDir === 'desc' ? tr('Absteigend', 'Descending') : tr('Aufsteigend', 'Ascending')}: ${dirLabel} (${tr('Klicken zum Umkehren', 'click to reverse')})`}
            >
              {state.sortDir === 'desc' ? (
                <ArrowDownWideNarrow size={15} />
              ) : (
                <ArrowUpNarrowWide size={15} />
              )}
              <span>{state.sortDir === 'desc' ? tr('Abst.', 'Desc') : tr('Aufst.', 'Asc')}</span>
            </button>
          </div>

          <button
            type="button"
            className={`btn filter-toggle-btn ${drawerOpen || activeDrawerCount > 0 ? 'filter-toggle-btn--active' : ''}`}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            <span>Filter</span>
            {activeDrawerCount > 0 && <span className="filter-count-pill">{activeDrawerCount}</span>}
          </button>

          <button type="button" className="btn btn--primary" onClick={onOpenCustomAdd}>
            <Plus size={15} /> {tr('Anlegen', 'Add')}
          </button>
        </div>
      </div>

      {/* 2. Slim Status & Rating Source Strip */}
      <div className="status-strip">
        <div className="status-pills" role="group" aria-label={tr('Nach Status filtern', 'Filter by status')}>
          <button
            type="button"
            className="status-pill"
            aria-pressed={state.statusFilter === 'all'}
            onClick={() => onChangeState({ statusFilter: 'all' })}
          >
            {tr('Alle Status', 'All statuses')}
          </button>
          {(['watchlist', 'watching', 'watched', 'on_hold', 'dropped'] as WatchStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              className="status-pill"
              aria-pressed={state.statusFilter === st}
              onClick={() => onChangeState({ statusFilter: st })}
            >
              <span>{getWatchStatusLabel(st, getUiLanguage())}</span>
              <span className="status-pill__count">{statusCounts[st]}</span>
            </button>
          ))}
        </div>

        <div className="source-select-wrap" title={tr('Welche Bewertungsquelle auf Karten und beim Sortieren genutzt wird', 'Which rating source is used on cards and for sorting')}>
          <Star size={13} color="var(--gold)" />
          <AppSelect
            variant="plain"
            ariaLabel={tr('Bewertungsquelle auf Karten auswählen', 'Choose rating source shown on cards')}
            value={preferredRatingSource}
            onChange={(v) => onChangeRatingSource(v as RatingSource)}
            options={RATING_SOURCE_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
          />
        </div>
      </div>

      {/* 3. Smooth Expandable Studio Filter Drawer */}
      <div className={`filter-drawer ${drawerOpen ? 'filter-drawer--open' : ''}`}>
        <div className="filter-drawer__inner">
          <div className="filter-grid">
            {/* Section 1: Rating Filter */}
            <div className="filter-section">
              <div className="filter-section__title">
                <Star size={14} color="var(--gold)" /> {tr('Mindestbewertung', 'Minimum rating')}
              </div>
              <div className="filter-pills">
                {RATING_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="chip"
                    aria-pressed={state.ratingFilter === opt.id}
                    onClick={() => onChangeState({ ratingFilter: opt.id as RatingFilter })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 2: Release & Era */}
            <div className="filter-section">
              <div className="filter-section__title">
                <Calendar size={14} color="var(--accent)" /> {tr('Release & Zeitraum', 'Release & period')}
              </div>
              <div className="filter-pills">
                {RELEASE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="chip"
                    aria-pressed={state.releaseFilter === opt.id}
                    onClick={() => onChangeState({ releaseFilter: opt.id as ReleaseFilter })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 3: Streaming & Subscriptions */}
            <div className="filter-section">
              <div className="filter-section__title">
                <Film size={14} color="var(--tv-color)" /> {tr('Streaming & Abos', 'Streaming & subscriptions')}
              </div>
              <div className="filter-pills">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={state.onlyMySubs}
                  onClick={() => onChangeState({ onlyMySubs: !state.onlyMySubs })}
                >
                  <Sparkles size={13} /> {tr('In meinen Abos', 'On my services')}
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={state.providerFilter === 'all'}
                  onClick={() => onChangeState({ providerFilter: 'all' })}
                >
                  {tr('Alle Anbieter', 'All providers')}
                </button>
                {SUBSCRIPTION_OPTIONS.slice(0, 7).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="chip"
                    aria-pressed={state.providerFilter === p.id}
                    onClick={() =>
                      onChangeState({
                        providerFilter: state.providerFilter === p.id ? 'all' : p.id,
                      })
                    }
                  >
                    <span className="provider-dot" style={{ background: p.color }} />
                    {p.name.replace('Amazon Prime Video', 'Prime')}
                  </button>
                ))}
                <button
                  type="button"
                  className="chip"
                  aria-pressed={state.providerFilter === 'kino'}
                  onClick={() =>
                    onChangeState({
                      providerFilter: state.providerFilter === 'kino' ? 'all' : 'kino',
                    })
                  }
                >
                  {tr('Im Kino', 'In cinemas')}
                </button>
              </div>
            </div>

            {/* Section 4: Genres & Extras */}
            <div className="filter-section">
              <div className="filter-section__title">
                <Tag size={14} color="var(--anime-color)" /> Genres &amp; Extras
              </div>
              <div className="filter-pills">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={state.onlyFavorites}
                  onClick={() => onChangeState({ onlyFavorites: !state.onlyFavorites })}
                >
                  <Heart size={13} fill={state.onlyFavorites ? 'currentColor' : 'none'} /> {tr('Favoriten', 'Favorites')}
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={state.onlyWithTrailer}
                  onClick={() => onChangeState({ onlyWithTrailer: !state.onlyWithTrailer })}
                >
                  <Play size={12} fill={state.onlyWithTrailer ? 'currentColor' : 'none'} /> {tr('Mit Trailer', 'With trailer')}
                </button>
                {availableGenres.slice(0, 10).map((g) => (
                  <button
                    key={g.genre}
                    type="button"
                    className="chip"
                    aria-pressed={state.genreFilter === g.genre}
                    onClick={() =>
                      onChangeState({
                        genreFilter: state.genreFilter === g.genre ? 'all' : g.genre,
                      })
                    }
                  >
                    {g.genre}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Active Filter Summary & Result Counter */}
      {(hasAnyFilter || filteredCount !== totalCount) && (
        <div className="active-filters-bar">
          <span className="results-counter">
            {tr('Zeige', 'Showing')} <strong>{filteredCount}</strong> {tr('von', 'of')} {totalCount} {tr('Titeln', 'titles')} ·{' '}
            <span style={{ color: 'var(--text-muted)' }}>
              {currentSortMeta.label} ({dirLabel})
            </span>
          </span>

          <div className="active-filters-list">
            {activeBadges.map((badge) => (
              <button
                key={badge.key}
                type="button"
                className="active-filter-chip"
                onClick={badge.onClear}
                title={tr('Filter entfernen', 'Remove filter')}
              >
                {badge.label}
                <X size={12} />
              </button>
            ))}

            {hasAnyFilter && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  onResetAll();
                  onChangeState({
                    ratingFilter: DEFAULT_FILTER_STATE.ratingFilter,
                    releaseFilter: DEFAULT_FILTER_STATE.releaseFilter,
                  });
                }}
              >
                <RotateCcw size={13} /> {tr('Zurücksetzen', 'Reset')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
