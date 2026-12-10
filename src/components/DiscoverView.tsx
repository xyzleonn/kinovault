import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, BookOpen, Calendar, Check, EyeOff, Flame, Play, Plus, Sparkles, Tv } from 'lucide-react';
import type { AppSettings, MediaItem, RatingSource, TasteProfile, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { ROLLY_VIBE_CATALOG } from '../data/rollyVibeCatalog';
import { scoreRecommendation } from '../services/storage';
import {
  fetchAnimeDiscoverPage,
  fetchJustWatchDiscoverPage,
  fetchLiveSimilarMovies,
  fetchTmdbDiscoverPage,
} from '../services/mediaApi';
import { useDiscoverFeed, type DiscoverPageCursor } from '../hooks/useDiscoverFeed';
import { ExpandableDiscoverSection } from './ExpandableDiscoverSection';
import { MediaCard } from './MediaCard';
import { GuidesBrowserSection } from './GuidesBrowserSection';
import { formatCountdown, formatGermanDate, MEDIA_TYPE_LABELS } from '../utils/formatters';
import { RATING_SOURCE_OPTIONS, resolveCardRating } from '../utils/ratingsHelper';
import { dedupeMediaList, findMatchingEntry } from '../utils/dedupe';

interface DiscoverViewProps {
  entries: WatchlistEntry[];
  profile: TasteProfile;
  settings: AppSettings;
  liveAnimeTrending: MediaItem[];
  liveAnimeUpcoming: MediaItem[];
  liveTmdbTrending: MediaItem[];
  liveTmdbUpcoming: MediaItem[];
  liveJustWatchDiscover: MediaItem[];
  liveJustWatchCursor: string | null;
  loadingLive: boolean;
  resetSignal?: number;
  onChangeRatingSource: (source: RatingSource) => void;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
  onIncrementEpisode: (entryId: string) => void;
}

type MoviesTvSubFilter = 'all' | 'movie' | 'tv';
type FocusedDiscoverCategory = 'for-you' | 'movies-tv' | 'anime' | null;

export function DiscoverView({
  entries,
  profile,
  settings,
  liveAnimeTrending,
  liveAnimeUpcoming,
  liveTmdbTrending,
  liveTmdbUpcoming,
  liveJustWatchDiscover,
  liveJustWatchCursor,
  loadingLive,
  resetSignal,
  onChangeRatingSource,
  onOpenDetail,
  onQuickAdd,
  onToggleWatched,
  onIncrementEpisode,
}: DiscoverViewProps) {
  const [hideWatched, setHideWatched] = useState(true);
  const [moviesTvFilter, setMoviesTvFilter] = useState<MoviesTvSubFilter>('all');
  const [focusedCategory, setFocusedCategory] = useState<FocusedDiscoverCategory>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const focusedCategoryRef = useRef<FocusedDiscoverCategory>(null);
  focusedCategoryRef.current = focusedCategory;
  const savedOverviewScrollYRef = useRef(0);
  const historyPushedRef = useRef(false);
  const prevResetSignalRef = useRef(resetSignal);

  const findEntry = useCallback(
    (item: MediaItem) => findMatchingEntry(entries, item),
    [entries],
  );

  // Refs keep fetch callbacks stable across library interactions
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const topGenreNames = useMemo(
    () => profile.topGenres.map((g) => g.genre).slice(0, 4),
    [profile.topGenres],
  );
  const topGenreNamesRef = useRef(topGenreNames);
  topGenreNamesRef.current = topGenreNames;

  // ==================== 1. Personalized "Für dich" Feed ====================
  const forYouSeed = useMemo(
    () =>
      dedupeMediaList([
        ...CURATED_CATALOG,
        ...ROLLY_VIBE_CATALOG,
        ...liveJustWatchDiscover,
        ...liveTmdbTrending,
        ...liveTmdbUpcoming,
        ...liveAnimeTrending,
      ]),
    [liveJustWatchDiscover, liveTmdbTrending, liveTmdbUpcoming, liveAnimeTrending],
  );

  const scoreForYouBatch = useCallback(
    (batch: MediaItem[]) => {
      return batch
        .map((item) => {
          const { score, reason } = scoreRecommendation(item, profileRef.current, settings.mySubscriptions);
          return { item, score, reason };
        })
        .sort((a, b) => b.score - a.score)
        .map(({ item, reason }) => ({ item, reason }));
    },
    // Re-score seeds when topGenres or subscriptions change; already-visible batches remain append-only
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.topGenres, settings.mySubscriptions],
  );

  const filterForYouItem = useCallback(
    (item: MediaItem) => {
      if (!hideWatched) return true;
      return findEntry(item)?.watchStatus !== 'watched';
    },
    [hideWatched, findEntry],
  );

  const fetchForYouPage = useCallback(
    async ({ page, cursor }: DiscoverPageCursor) => {
      const genres = topGenreNamesRef.current;
      const tasks: Promise<MediaItem[]>[] = [];
      let nextCursor: string | null = null;
      let hasNext = false;

      if (settings.tmdbApiKey.trim()) {
        tasks.push(
          fetchTmdbDiscoverPage({
            apiKey: settings.tmdbApiKey,
            region: settings.region,
            kind: 'for_you',
            page,
            preferredGenres: genres,
          }).then((r) => {
            if (r.hasNextPage) hasNext = true;
            return r.items;
          }),
        );
      } else {
        tasks.push(
          fetchJustWatchDiscoverPage({
            kind: 'for_you',
            region: settings.region,
            after: cursor,
            page,
            genres,
          }).then((r) => {
            nextCursor = r.nextCursor;
            if (r.hasNextPage) hasNext = true;
            return r.items;
          }),
        );
      }

      tasks.push(
        fetchAnimeDiscoverPage({
          page,
          mode: 'for_you',
          preferredGenres: genres,
        }).then((r) => {
          if (r.hasNextPage) hasNext = true;
          return r.items;
        }),
      );

      // Mix Letterboxd similar picks on the very first expanded fetch if user has a 4.5★+ movie
      if (page === 1) {
        const favoriteMovie = [...entriesRef.current]
          .filter(
            (e) =>
              e.mediaType === 'movie' &&
              (e.userRating ?? 0) >= 4.5 &&
              (e.letterboxdSlug || e.title),
          )
          .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0))[0];

        if (favoriteMovie) {
          tasks.push(
            fetchLiveSimilarMovies(
              { slug: favoriteMovie.letterboxdSlug, title: favoriteMovie.title },
              8,
            ).then((r) => r.items),
          );
        }
      }

      const batches = await Promise.all(tasks);
      const combined = dedupeMediaList(batches.flat());
      return {
        items: combined,
        nextCursor,
        hasNextPage: hasNext && page < 15,
      };
    },
    [settings.tmdbApiKey, settings.region],
  );

  const forYouFeed = useDiscoverFeed({
    seedItems: forYouSeed,
    resetKey: `foryou|${settings.region}|${Boolean(settings.tmdbApiKey.trim())}`,
    initialFetchPage: 1,
    hasMoreInitial: true,
    maxAutoBatches: 12,
    filterItem: filterForYouItem,
    scoreBatch: scoreForYouBatch,
    fetchPage: fetchForYouPage,
  });

  // ==================== 2. Movies & TV Feed ====================
  const moviesTvSeed = useMemo(() => {
    const combined = dedupeMediaList([
      ...liveTmdbUpcoming,
      ...liveTmdbTrending,
      ...liveJustWatchDiscover,
      ...CURATED_CATALOG,
      ...ROLLY_VIBE_CATALOG,
    ]).filter((m) => m.mediaType !== 'anime');
    if (moviesTvFilter === 'all') return combined;
    return combined.filter((m) => m.mediaType === moviesTvFilter);
  }, [liveTmdbUpcoming, liveTmdbTrending, liveJustWatchDiscover, moviesTvFilter]);

  const filterMoviesTvItem = useCallback(
    (item: MediaItem) => {
      if (item.mediaType === 'anime') return false;
      if (moviesTvFilter === 'all') return true;
      return item.mediaType === moviesTvFilter;
    },
    [moviesTvFilter],
  );

  const fetchMoviesTvPage = useCallback(
    async ({ page, cursor }: DiscoverPageCursor) => {
      const kind =
        moviesTvFilter === 'movie'
          ? 'movies'
          : moviesTvFilter === 'tv'
            ? 'tv'
            : 'movies_tv';

      if (settings.tmdbApiKey.trim()) {
        const tmdbRes = await fetchTmdbDiscoverPage({
          apiKey: settings.tmdbApiKey,
          region: settings.region,
          kind,
          page,
        });
        if (tmdbRes.items.length > 0) {
          return { items: tmdbRes.items, nextCursor: null, hasNextPage: tmdbRes.hasNextPage };
        }
      }

      return fetchJustWatchDiscoverPage({
        kind,
        region: settings.region,
        after: cursor,
        page,
      });
    },
    [moviesTvFilter, settings.tmdbApiKey, settings.region],
  );

  const moviesTvFeed = useDiscoverFeed({
    seedItems: moviesTvSeed,
    resetKey: `moviestv|${moviesTvFilter}|${settings.region}|${Boolean(settings.tmdbApiKey.trim())}`,
    initialFetchPage: moviesTvFilter === 'all' && liveJustWatchDiscover.length > 0 ? 2 : 1,
    initialCursor: moviesTvFilter === 'all' ? liveJustWatchCursor : null,
    hasMoreInitial: true,
    maxAutoBatches: 12,
    filterItem: filterMoviesTvItem,
    fetchPage: fetchMoviesTvPage,
  });

  // ==================== 3. Anime Season Feed ====================
  const animeSeed = useMemo(
    () =>
      dedupeMediaList([
        ...CURATED_CATALOG.filter((m) => m.mediaType === 'anime'),
        ...ROLLY_VIBE_CATALOG.filter((m) => m.mediaType === 'anime'),
        ...liveAnimeTrending,
        ...liveAnimeUpcoming,
      ]),
    [liveAnimeTrending, liveAnimeUpcoming],
  );

  const fetchAnimePage = useCallback(async ({ page }: DiscoverPageCursor) => {
    const res = await fetchAnimeDiscoverPage({ page, mode: 'season' });
    return {
      items: res.items,
      nextCursor: null,
      hasNextPage: res.hasNextPage,
    };
  }, []);

  const animeFeed = useDiscoverFeed({
    seedItems: animeSeed,
    resetKey: 'anime-season',
    initialFetchPage: 3, // Trending (1) & Upcoming (2) are already seeded via fetchLiveAnimeDiscover
    hasMoreInitial: true,
    maxAutoBatches: 12,
    fetchPage: fetchAnimePage,
  });

  const openCategoryFocus = useCallback(
    (category: Exclude<FocusedDiscoverCategory, null>) => {
      savedOverviewScrollYRef.current = window.scrollY;
      if (category === 'for-you') forYouFeed.expand();
      if (category === 'movies-tv') moviesTvFeed.expand();
      if (category === 'anime') animeFeed.expand();

      focusedCategoryRef.current = category;
      setFocusedCategory(category);
      setShowBackToTop(false);

      try {
        const currentState = window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
        window.history.pushState({ ...currentState, kvDiscoverFocus: category }, '');
        historyPushedRef.current = true;
      } catch {
        historyPushedRef.current = false;
      }

      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
    },
    [forYouFeed, moviesTvFeed, animeFeed],
  );

  const exitCategoryFocus = useCallback(
    (options?: { fromPopState?: boolean; scrollTop?: boolean }) => {
      if (!focusedCategoryRef.current) return;

      forYouFeed.collapse();
      moviesTvFeed.collapse();
      animeFeed.collapse();

      focusedCategoryRef.current = null;
      setFocusedCategory(null);
      setShowBackToTop(false);

      const usedHistoryBack = !options?.fromPopState && historyPushedRef.current;
      historyPushedRef.current = false;
      if (usedHistoryBack) {
        try {
          if (window.history.state && typeof window.history.state === 'object' && 'kvDiscoverFocus' in window.history.state) {
            window.history.back();
          }
        } catch {
          // Ignore history restrictions
        }
      }

      const targetScrollY = options?.scrollTop ? 0 : savedOverviewScrollYRef.current;
      const restore = () => {
        requestAnimationFrame(() => {
          window.scrollTo({
            top: targetScrollY,
            behavior: options?.scrollTop ? 'smooth' : 'auto',
          });
        });
      };

      if (usedHistoryBack) {
        window.setTimeout(restore, 25);
      } else {
        restore();
      }
    },
    [forYouFeed, moviesTvFeed, animeFeed],
  );

  // Browser & Android hardware/gesture back support
  useEffect(() => {
    const handlePopState = () => {
      if (focusedCategoryRef.current) {
        exitCategoryFocus({ fromPopState: true });
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [exitCategoryFocus]);

  // Escape exits Focus View only when no <dialog> modal is currently open
  useEffect(() => {
    if (!focusedCategory) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      exitCategoryFocus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusedCategory, exitCategoryFocus]);

  // Show "↑ Oben" button after scrolling inside Focus View
  useEffect(() => {
    if (!focusedCategory) {
      setShowBackToTop(false);
      return;
    }
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 480);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [focusedCategory]);

  // Re-tapping active "Entdecken" nav tab resets Focus View back to overview
  useEffect(() => {
    if (resetSignal === undefined || resetSignal === prevResetSignalRef.current) return;
    prevResetSignalRef.current = resetSignal;
    if (focusedCategoryRef.current) {
      exitCategoryFocus({ scrollTop: true });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [resetSignal, exitCategoryFocus]);

  // Hero Spotlight uses #1 personalized pick
  const hero = forYouFeed.visibleEntries[0]?.item ?? forYouSeed[0] ?? CURATED_CATALOG[0];
  const heroEntry = findEntry(hero);
  const heroRating = resolveCardRating(hero, heroEntry, settings.preferredRatingSource);
  const heroCountdown = formatCountdown(hero.nextEpisode?.airingAt || hero.releaseDate);

  const jumpToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const formatSectionCount = (visible: number, total: number, hasMore: boolean) =>
    hasMore ? `${visible} von ${Math.max(total, visible)}+` : `${visible} / ${total}`;

  const forYouHeaderRight = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
      {loadingLive && (
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Aktualisiere Live-Feeds…
        </span>
      )}
      <select
        className="select"
        aria-label="Bewertungsquelle auf Karten auswählen"
        value={settings.preferredRatingSource}
        onChange={(e) => onChangeRatingSource(e.target.value as RatingSource)}
      >
        {RATING_SOURCE_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );

  const forYouSubBar = (
    <button
      type="button"
      className="chip"
      aria-pressed={hideWatched}
      onClick={() => setHideWatched((v) => !v)}
    >
      <EyeOff size={13} />
      Gesehene ausblenden
    </button>
  );

  const moviesTvSubBar = (
    <div className="guides-filter-pills" role="group" aria-label="Filme oder Serien filtern">
      {(
        [
          ['all', 'Alle'],
          ['movie', 'Filme'],
          ['tv', 'Serien'],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          className="chip"
          aria-pressed={moviesTvFilter === key}
          onClick={() => setMoviesTvFilter(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const renderForYouSection = (focusedMode: boolean) => (
    <ExpandableDiscoverSection
      id="discover-for-you"
      title="Für dich — Neue Releases & Empfehlungen"
      icon={<Sparkles size={20} color="var(--accent)" />}
      subtitle={`Personalisiert aus deinem Letterboxd- & Watchlist-Geschmack${
        profile.topGenres.length > 0
          ? `: ${profile.topGenres
              .slice(0, 4)
              .map((g) => g.genre)
              .join(', ')}`
          : ''
      }`}
      headerRight={forYouHeaderRight}
      subBar={forYouSubBar}
      visibleEntries={forYouFeed.visibleEntries}
      totalAvailable={forYouFeed.totalAvailable}
      expanded={forYouFeed.expanded}
      loadingMore={forYouFeed.loadingMore}
      hasMore={forYouFeed.hasMore}
      isAutoPaused={forYouFeed.isAutoPaused}
      isMobile={forYouFeed.isMobile}
      focusedMode={focusedMode}
      onExpand={() => openCategoryFocus('for-you')}
      onCollapse={forYouFeed.collapse}
      onBackToOverview={() => exitCategoryFocus()}
      onLoadMoreManual={forYouFeed.loadMoreManual}
      sentinelRef={forYouFeed.sentinelRef}
      renderCard={({ item, reason }) => (
        <MediaCard
          key={item.id}
          item={item}
          entry={findEntry(item)}
          mySubscriptions={settings.mySubscriptions}
          preferredRatingSource={settings.preferredRatingSource}
          reason={reason}
          onOpenDetail={onOpenDetail}
          onQuickAdd={onQuickAdd}
          onToggleWatched={onToggleWatched}
          onIncrementEpisode={onIncrementEpisode}
        />
      )}
    />
  );

  const renderMoviesTvSection = (focusedMode: boolean) => (
    <ExpandableDiscoverSection
      id="discover-movies-tv"
      title="Filme & Serien — Neu & Demnächst"
      icon={<Flame size={20} color="var(--movie-color)" />}
      subtitle={
        settings.tmdbApiKey
          ? `Live über TMDB (${settings.region}) inkl. Streaming-Anbieter & Trailer`
          : `Live über JustWatch (${settings.region}) & kuratierte Kinostarts inkl. Streaming-Anbieter`
      }
      subBar={moviesTvSubBar}
      visibleEntries={moviesTvFeed.visibleEntries}
      totalAvailable={moviesTvFeed.totalAvailable}
      expanded={moviesTvFeed.expanded}
      loadingMore={moviesTvFeed.loadingMore}
      hasMore={moviesTvFeed.hasMore}
      isAutoPaused={moviesTvFeed.isAutoPaused}
      isMobile={moviesTvFeed.isMobile}
      focusedMode={focusedMode}
      onExpand={() => openCategoryFocus('movies-tv')}
      onCollapse={moviesTvFeed.collapse}
      onBackToOverview={() => exitCategoryFocus()}
      onLoadMoreManual={moviesTvFeed.loadMoreManual}
      sentinelRef={moviesTvFeed.sentinelRef}
      renderCard={({ item }) => (
        <MediaCard
          key={item.id}
          item={item}
          entry={findEntry(item)}
          mySubscriptions={settings.mySubscriptions}
          preferredRatingSource={settings.preferredRatingSource}
          onOpenDetail={onOpenDetail}
          onQuickAdd={onQuickAdd}
          onToggleWatched={onToggleWatched}
          onIncrementEpisode={onIncrementEpisode}
        />
      )}
    />
  );

  const renderAnimeSection = (focusedMode: boolean) => (
    <ExpandableDiscoverSection
      id="discover-anime"
      title="Aktuelle & Kommende Anime-Season (Live via AniList)"
      icon={<Tv size={20} color="var(--anime-color)" />}
      subtitle="Direkt mit YouTube-Trailern, nächsten Episoden-Countdowns & Crunchyroll-/Netflix-Links"
      visibleEntries={animeFeed.visibleEntries}
      totalAvailable={animeFeed.totalAvailable}
      expanded={animeFeed.expanded}
      loadingMore={animeFeed.loadingMore}
      hasMore={animeFeed.hasMore}
      isAutoPaused={animeFeed.isAutoPaused}
      isMobile={animeFeed.isMobile}
      focusedMode={focusedMode}
      onExpand={() => openCategoryFocus('anime')}
      onCollapse={animeFeed.collapse}
      onBackToOverview={() => exitCategoryFocus()}
      onLoadMoreManual={animeFeed.loadMoreManual}
      sentinelRef={animeFeed.sentinelRef}
      renderCard={({ item }) => (
        <MediaCard
          key={item.id}
          item={item}
          entry={findEntry(item)}
          mySubscriptions={settings.mySubscriptions}
          preferredRatingSource={settings.preferredRatingSource}
          onOpenDetail={onOpenDetail}
          onQuickAdd={onQuickAdd}
          onToggleWatched={onToggleWatched}
          onIncrementEpisode={onIncrementEpisode}
        />
      )}
    />
  );

  if (focusedCategory) {
    const focusMeta =
      focusedCategory === 'for-you'
        ? {
            title: 'Für dich — Neue Releases & Empfehlungen',
            icon: <Sparkles size={17} color="var(--accent)" />,
            totalAvailable: forYouFeed.totalAvailable,
            countLabel: formatSectionCount(
              forYouFeed.visibleEntries.length,
              forYouFeed.totalAvailable,
              forYouFeed.hasMore,
            ),
            extraControls: forYouHeaderRight,
          }
        : focusedCategory === 'movies-tv'
          ? {
              title: 'Filme & Serien — Neu & Demnächst',
              icon: <Flame size={17} color="var(--movie-color)" />,
              totalAvailable: moviesTvFeed.totalAvailable,
              countLabel: formatSectionCount(
                moviesTvFeed.visibleEntries.length,
                moviesTvFeed.totalAvailable,
                moviesTvFeed.hasMore,
              ),
              extraControls: null,
            }
          : {
              title: 'Aktuelle & Kommende Anime-Season',
              icon: <Tv size={17} color="var(--anime-color)" />,
              totalAvailable: animeFeed.totalAvailable,
              countLabel: formatSectionCount(
                animeFeed.visibleEntries.length,
                animeFeed.totalAvailable,
                animeFeed.hasMore,
              ),
              extraControls: null,
            };

    return (
      <section aria-label={`Entdecken Fokus-Ansicht: ${focusMeta.title}`}>
        <div className="discover-focus-bar" role="region" aria-label="Fokus-Navigation">
          <button
            type="button"
            className="btn btn--sm btn--pill discover-back-btn"
            onClick={() => exitCategoryFocus()}
          >
            <ArrowLeft size={16} />
            <span>Zurück</span>
          </button>

          <div className="discover-focus-title">
            {focusMeta.icon}
            <h1 className="discover-focus-title__text">{focusMeta.title}</h1>
            {focusMeta.totalAvailable > 0 && (
              <span className="discover-section-count">{focusMeta.countLabel}</span>
            )}
          </div>

          <div className="discover-focus-actions">
            {focusMeta.extraControls}
            {showBackToTop && (
              <button
                type="button"
                className="btn btn--sm btn--pill discover-top-btn"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                title="Ganz nach oben scrollen"
              >
                <ArrowUp size={15} />
                <span>Oben</span>
              </button>
            )}
          </div>
        </div>

        {focusedCategory === 'for-you' && renderForYouSection(true)}
        {focusedCategory === 'movies-tv' && renderMoviesTvSection(true)}
        {focusedCategory === 'anime' && renderAnimeSection(true)}
      </section>
    );
  }

  return (
    <section aria-label="Entdecken und persönliche Empfehlungen">
      {/* Cinematic Hero Spotlight — LCP Image with fetchpriority="high" */}
      <div className="hero-spotlight">
        {(hero.backdropUrl || hero.posterUrl) && (
          <img
            src={hero.backdropUrl || hero.posterUrl}
            alt={`Banner von ${hero.title}`}
            className="hero-backdrop"
            fetchPriority="high"
            width={1280}
            height={720}
          />
        )}
        <div className="hero-scrim" />

        <div className="hero-body">
          <div className="hero-eyebrow">
            <Sparkles size={13} />
            Spotlight · {MEDIA_TYPE_LABELS[hero.mediaType]}
            {heroCountdown && !heroCountdown.isPast ? ` · ${heroCountdown.text}` : ''}
          </div>

          <h1 className="hero-title">{hero.title}</h1>

          <div className="hero-meta">
            {hero.releaseDate && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <Calendar size={14} /> {formatGermanDate(hero.releaseDate)}
              </span>
            )}
            {heroRating && (
              <span
                className={`score-pill score-pill--${heroRating.source}`}
                title={heroRating.tooltip}
              >
                <span className="score-pill__src">{heroRating.shortLabel}</span>
                <span>{heroRating.displayValue}</span>
              </span>
            )}
            {hero.genres.slice(0, 3).map((g) => (
              <span
                key={g}
                style={{
                  padding: '0.12rem 0.5rem',
                  borderRadius: '999px',
                  background: 'rgba(255,255,255,0.1)',
                  fontSize: '0.78rem',
                }}
              >
                {g}
              </span>
            ))}
          </div>

          <p className="hero-overview">{hero.overview}</p>

          <div className="hero-actions">
            {(hero.trailerYoutubeId || hero.trailerUrl) && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onOpenDetail(hero, true)}
              >
                <Play size={16} fill="currentColor" /> Trailer-Preview ansehen
              </button>
            )}

            <button
              type="button"
              className="btn"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
              onClick={() => (heroEntry ? onOpenDetail(hero, false) : onQuickAdd(hero))}
            >
              {heroEntry ? <Check size={16} /> : <Plus size={16} />}
              {heroEntry ? 'In deiner Liste' : 'Auf Watchlist'}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              style={{ color: '#dbe4f3' }}
              onClick={() => onOpenDetail(hero, false)}
            >
              Wo streamen &amp; Details →
            </button>
          </div>
        </div>
      </div>

      {/* Category Quick-Jump Navigation */}
      <nav className="discover-jump-bar" aria-label="Kategorien schnell anspringen">
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-for-you')}
        >
          <Sparkles size={14} color="var(--accent)" />
          <span>Für dich</span>
        </button>
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-movies-tv')}
        >
          <Flame size={14} color="var(--movie-color)" />
          <span>Filme &amp; Serien</span>
        </button>
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-anime')}
        >
          <Tv size={14} color="var(--anime-color)" />
          <span>Anime-Season</span>
        </button>
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-guides')}
        >
          <BookOpen size={14} color="var(--accent)" />
          <span>Watch-Order &amp; Guides</span>
        </button>
      </nav>

      {/* 1. Personalized For You Section */}
      {renderForYouSection(false)}

      {/* 2. Movies & Series Section */}
      {renderMoviesTvSection(false)}

      {/* 3. Live Seasonal Anime Section */}
      {renderAnimeSection(false)}

      {/* 4. Curated Watch-Order & Anime Filler Guides */}
      <GuidesBrowserSection
        id="discover-guides"
        entries={entries}
        onOpenDetail={(target) => onOpenDetail(target, false)}
        onQuickAdd={onQuickAdd}
        onToggleWatched={onToggleWatched}
      />
    </section>
  );
}
