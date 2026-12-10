import { useCallback, useMemo, useRef, useState } from 'react';
import { BookOpen, Calendar, Check, EyeOff, Flame, Play, Plus, Sparkles, Tv } from 'lucide-react';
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
  onChangeRatingSource: (source: RatingSource) => void;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
  onIncrementEpisode: (entryId: string) => void;
}

type MoviesTvSubFilter = 'all' | 'movie' | 'tv';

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
  onChangeRatingSource,
  onOpenDetail,
  onQuickAdd,
  onToggleWatched,
  onIncrementEpisode,
}: DiscoverViewProps) {
  const [hideWatched, setHideWatched] = useState(true);
  const [moviesTvFilter, setMoviesTvFilter] = useState<MoviesTvSubFilter>('all');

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
    fetchPage: fetchAnimePage,
  });

  // Hero Spotlight uses #1 personalized pick
  const hero = forYouFeed.visibleEntries[0]?.item ?? forYouSeed[0] ?? CURATED_CATALOG[0];
  const heroEntry = findEntry(hero);
  const heroRating = resolveCardRating(hero, heroEntry, settings.preferredRatingSource);
  const heroCountdown = formatCountdown(hero.nextEpisode?.airingAt || hero.releaseDate);

  const jumpToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
        headerRight={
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
        }
        subBar={
          <button
            type="button"
            className="chip"
            aria-pressed={hideWatched}
            onClick={() => setHideWatched((v) => !v)}
          >
            <EyeOff size={13} />
            Gesehene ausblenden
          </button>
        }
        visibleEntries={forYouFeed.visibleEntries}
        totalAvailable={forYouFeed.totalAvailable}
        expanded={forYouFeed.expanded}
        loadingMore={forYouFeed.loadingMore}
        hasMore={forYouFeed.hasMore}
        isAutoPaused={forYouFeed.isAutoPaused}
        isMobile={forYouFeed.isMobile}
        onExpand={forYouFeed.expand}
        onCollapse={forYouFeed.collapse}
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

      {/* 2. Movies & Series Section */}
      <ExpandableDiscoverSection
        id="discover-movies-tv"
        title="Filme & Serien — Neu & Demnächst"
        icon={<Flame size={20} color="var(--movie-color)" />}
        subtitle={
          settings.tmdbApiKey
            ? `Live über TMDB (${settings.region}) inkl. Streaming-Anbieter & Trailer`
            : `Live über JustWatch (${settings.region}) & kuratierte Kinostarts inkl. Streaming-Anbieter`
        }
        subBar={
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
        }
        visibleEntries={moviesTvFeed.visibleEntries}
        totalAvailable={moviesTvFeed.totalAvailable}
        expanded={moviesTvFeed.expanded}
        loadingMore={moviesTvFeed.loadingMore}
        hasMore={moviesTvFeed.hasMore}
        isAutoPaused={moviesTvFeed.isAutoPaused}
        isMobile={moviesTvFeed.isMobile}
        onExpand={moviesTvFeed.expand}
        onCollapse={moviesTvFeed.collapse}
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

      {/* 3. Live Seasonal Anime Section */}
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
        onExpand={animeFeed.expand}
        onCollapse={animeFeed.collapse}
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
