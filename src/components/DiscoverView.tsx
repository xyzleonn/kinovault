import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, BookOpen, Calendar, Check, EyeOff, Flame, Play, Plus, Sparkles, Tv } from 'lucide-react';
import type { AppSettings, MediaItem, RatingSource, TasteProfile, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { ROLLY_VIBE_CATALOG } from '../data/rollyVibeCatalog';
import { scoreRecommendation } from '../services/storage';
import {
  fetchAnimeDiscoverPage,
  fetchJustWatchDiscoverPage,
  fetchLiveSimilarAnime,
  fetchLiveSimilarMovies,
  fetchTmdbDiscoverPage,
} from '../services/mediaApi';
import { tr, tx } from '../utils/i18n';
import { useDiscoverFeed, type DiscoverPageCursor } from '../hooks/useDiscoverFeed';
import { AppSelect } from './AppSelect';
import { ExpandableDiscoverSection } from './ExpandableDiscoverSection';
import { MediaCard } from './MediaCard';
import { GuidesBrowserSection } from './GuidesBrowserSection';
import { formatCountdown, formatGermanDate, getMediaTypeLabel } from '../utils/formatters';
import { RATING_SOURCE_OPTIONS, resolveCardRating } from '../utils/ratingsHelper';
import { createEntryMatcher, dedupeMediaList } from '../utils/dedupe';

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
  onOpenSettings?: () => void;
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
  onOpenSettings,
}: DiscoverViewProps) {
  const enabledTypes = useMemo(
    () =>
      settings.enabledMediaTypes && settings.enabledMediaTypes.length > 0
        ? settings.enabledMediaTypes
        : (['movie', 'tv', 'anime'] as const),
    [settings.enabledMediaTypes],
  );
  const enabledTypeSet = useMemo(() => new Set(enabledTypes), [enabledTypes]);
  const showMovies = enabledTypeSet.has('movie');
  const showTv = enabledTypeSet.has('tv');
  const showMoviesTv = showMovies || showTv;
  const showAnime = enabledTypeSet.has('anime');
  const [hideWatched, setHideWatched] = useState(true);
  const [moviesTvFilter, setMoviesTvFilter] = useState<MoviesTvSubFilter>('all');
  const [focusedCategory, setFocusedCategory] = useState<FocusedDiscoverCategory>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const focusedCategoryRef = useRef<FocusedDiscoverCategory>(null);
  focusedCategoryRef.current = focusedCategory;
  const savedOverviewScrollYRef = useRef(0);
  const historyPushedRef = useRef(false);
  const prevResetSignalRef = useRef(resetSignal);

  const findEntry = useMemo(() => createEntryMatcher(entries), [entries]);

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

  // ==================== 1. Personalized "Für dich" Feed (Researched from Watched & Liked) ====================
  const likedSeedEntries = useMemo(() => {
    const candidates = entries
      .filter((e) => {
        if (!enabledTypeSet.has(e.mediaType)) return false;
        if (e.userRating !== undefined && e.userRating < 3.5) return false;
        return e.favorite || (e.userRating ?? 0) >= 4 || e.watchStatus === 'watched' || e.watchStatus === 'watching';
      })
      .map((e) => ({
        entry: e,
        affinity:
          (e.favorite ? 45 : 0) +
          (e.userRating ? e.userRating * 10 : 30) +
          (e.watchStatus === 'watched' ? 12 : e.watchStatus === 'watching' ? 8 : 0),
      }))
      .sort((a, b) => b.affinity - a.affinity);

    const picked: WatchlistEntry[] = [];
    const pickedTypes = new Set<string>();
    // First pass: pick 1 top title per mediaType for diverse recommendations
    for (const c of candidates) {
      if (picked.length >= 3) break;
      if (!pickedTypes.has(c.entry.mediaType)) {
        pickedTypes.add(c.entry.mediaType);
        picked.push(c.entry);
      }
    }
    // Second pass: fill up to 3 seeds
    for (const c of candidates) {
      if (picked.length >= 3) break;
      if (!picked.some((p) => p.id === c.entry.id)) {
        picked.push(c.entry);
      }
    }
    return picked;
  }, [entries, enabledTypeSet]);

  const likedSeedKey = useMemo(
    () =>
      `${likedSeedEntries.map((e) => e.id).join(',')}|${settings.region}|${settings.language}|${Boolean(settings.tmdbApiKey.trim())}`,
    [likedSeedEntries, settings.region, settings.language, settings.tmdbApiKey],
  );

  const [researchedForYouItems, setResearchedForYouItems] = useState<MediaItem[]>([]);
  const researchedReasonsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    if (likedSeedEntries.length === 0) {
      setResearchedForYouItems([]);
      researchedReasonsRef.current = new Map();
      return;
    }

    let cancelled = false;

    const runResearch = async () => {
      const reasonMap = new Map<string, string>();
      const allItems: MediaItem[] = [];

      const results = await Promise.all(
        likedSeedEntries.map(async (seed) => {
          try {
            if (seed.mediaType === 'anime') {
              const res = await fetchLiveSimilarAnime(seed.title, 6);
              return { seed, items: res.items.map((it) => ({ ...it, matchReason: undefined as string | undefined })) };
            }
            const res = await fetchLiveSimilarMovies(
              {
                slug: seed.letterboxdSlug,
                title: seed.originalTitle || seed.title,
                mediaType: seed.mediaType === 'tv' ? 'tv' : 'movie',
                country: settings.region,
                language: settings.language,
                tmdbKey: settings.tmdbApiKey,
              },
              6,
            );
            return { seed, items: res.items };
          } catch {
            return { seed, items: [] };
          }
        }),
      );

      if (cancelled) return;

      // Interleave results from each liked seed so all tastes appear near the top
      const maxLen = Math.max(...results.map((r) => r.items.length), 0);
      for (let i = 0; i < maxLen; i++) {
        for (const { seed, items } of results) {
          const item = items[i];
          if (!item) continue;
          const key = `${item.mediaType}:${item.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '')}`;
          if (!reasonMap.has(key)) {
            const base = tx(
              settings.language,
              `Weil dir „${seed.title}“ gefallen hat`,
              `Because you liked "${seed.title}"`,
            );
            reasonMap.set(key, item.matchReason ? `${base} · ${item.matchReason}` : base);
          }
          allItems.push(item);
        }
      }

      researchedReasonsRef.current = reasonMap;
      setResearchedForYouItems(dedupeMediaList(allItems));
    };

    void runResearch();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [likedSeedKey]);

  const forYouSeed = useMemo(
    () =>
      dedupeMediaList([
        ...researchedForYouItems,
        ...CURATED_CATALOG,
        ...ROLLY_VIBE_CATALOG,
        ...liveJustWatchDiscover,
        ...liveTmdbTrending,
        ...liveTmdbUpcoming,
        ...liveAnimeTrending,
      ]).filter((item) => enabledTypeSet.has(item.mediaType)),
    [
      researchedForYouItems,
      liveJustWatchDiscover,
      liveTmdbTrending,
      liveTmdbUpcoming,
      liveAnimeTrending,
      enabledTypeSet,
    ],
  );

  const scoreForYouBatch = useCallback(
    (batch: MediaItem[]) => {
      const lang = settings.language;
      return batch
        .map((item) => {
          const key = `${item.mediaType}:${item.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '')}`;
          const researchedReason = researchedReasonsRef.current.get(key);
          const { score: baseScore, reason: baseReason } = scoreRecommendation(
            item,
            profileRef.current,
            settings.mySubscriptions,
          );
          const preferredCount = profileRef.current.preferredTypes[item.mediaType] ?? 0;
          const totalTyped =
            profileRef.current.preferredTypes.movie +
            profileRef.current.preferredTypes.tv +
            profileRef.current.preferredTypes.anime;
          const typeBoost = totalTyped > 0 ? Math.round((preferredCount / totalTyped) * 10) : 0;
          const score = baseScore + typeBoost + (researchedReason ? 38 : 0);
          const reason = researchedReason || (lang === 'en' ? baseReason.replace(/^Passt zu deinem Geschmack/, 'Matches your taste').replace(/^Weil du (.+) magst$/, 'Because you like $1').replace(/^In deinem (.+)-Abo enthalten$/, 'Included on $1') : baseReason);
          return { item, score, reason };
        })
        .sort((a, b) => b.score - a.score)
        .map(({ item, reason }) => ({ item, reason }));
    },
    // Re-score seeds when topGenres, subscriptions, researched items, or language change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.topGenres, settings.mySubscriptions, researchedForYouItems, settings.language],
  );

  const filterForYouItem = useCallback(
    (item: MediaItem) => {
      if (!enabledTypeSet.has(item.mediaType)) return false;
      if (!hideWatched) return true;
      return findEntry(item)?.watchStatus !== 'watched';
    },
    [hideWatched, findEntry, enabledTypeSet],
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
    resetKey: `foryou|${settings.region}|${enabledTypes.join(',')}|${Boolean(settings.tmdbApiKey.trim())}`,
    initialFetchPage: 1,
    hasMoreInitial: true,
    maxAutoBatches: 12,
    filterItem: filterForYouItem,
    scoreBatch: scoreForYouBatch,
    fetchPage: fetchForYouPage,
  });

  // ==================== 2. Movies & TV Feed ====================
  const effectiveMoviesTvFilter: MoviesTvSubFilter =
    showMovies && !showTv ? 'movie' : !showMovies && showTv ? 'tv' : moviesTvFilter;

  const moviesTvSeed = useMemo(() => {
    const combined = dedupeMediaList([
      ...liveTmdbUpcoming,
      ...liveTmdbTrending,
      ...liveJustWatchDiscover,
      ...CURATED_CATALOG,
      ...ROLLY_VIBE_CATALOG,
    ]).filter((m) => m.mediaType !== 'anime' && enabledTypeSet.has(m.mediaType));
    if (effectiveMoviesTvFilter === 'all') return combined;
    return combined.filter((m) => m.mediaType === effectiveMoviesTvFilter);
  }, [liveTmdbUpcoming, liveTmdbTrending, liveJustWatchDiscover, effectiveMoviesTvFilter, enabledTypeSet]);

  const filterMoviesTvItem = useCallback(
    (item: MediaItem) => {
      if (item.mediaType === 'anime' || !enabledTypeSet.has(item.mediaType)) return false;
      if (effectiveMoviesTvFilter === 'all') return true;
      return item.mediaType === effectiveMoviesTvFilter;
    },
    [effectiveMoviesTvFilter, enabledTypeSet],
  );

  const fetchMoviesTvPage = useCallback(
    async ({ page, cursor }: DiscoverPageCursor) => {
      const kind =
        effectiveMoviesTvFilter === 'movie'
          ? 'movies'
          : effectiveMoviesTvFilter === 'tv'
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
  const hero =
    forYouFeed.visibleEntries[0]?.item ??
    forYouSeed[0] ??
    CURATED_CATALOG.find((c) => enabledTypeSet.has(c.mediaType)) ??
    CURATED_CATALOG[0];
  const heroEntry = findEntry(hero);
  const heroRating = resolveCardRating(hero, heroEntry, settings.preferredRatingSource);
  const heroCountdown = formatCountdown(hero.nextEpisode?.airingAt || hero.releaseDate);

  const jumpToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const formatSectionCount = (visible: number, total: number, hasMore: boolean) =>
    hasMore ? `${visible} ${tr('von', 'of')} ${Math.max(total, visible)}+` : `${visible} / ${total}`;

  const forYouHeaderRight = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
      {loadingLive && (
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {tr('Aktualisiere Live-Feeds…', 'Updating live feeds…')}
        </span>
      )}
      <AppSelect
        ariaLabel={tr('Bewertungsquelle auf Karten auswählen', 'Choose rating source on cards')}
        value={settings.preferredRatingSource}
        onChange={(v) => onChangeRatingSource(v as RatingSource)}
        options={RATING_SOURCE_OPTIONS.map((opt) => ({
          value: opt.id,
          label:
            opt.id === 'auto'
              ? tr(opt.label, 'Rating: Auto')
              : opt.id === 'user'
                ? tr(opt.label, 'Own rating')
                : opt.label,
        }))}
      />
    </div>
  );

  const lang = settings.language;

  const forYouSubBar = (
    <button
      type="button"
      className="chip"
      aria-pressed={hideWatched}
      onClick={() => setHideWatched((v) => !v)}
    >
      <EyeOff size={13} />
      {tx(lang, 'Gesehene ausblenden', 'Hide watched')}
    </button>
  );

  const moviesTvSubBar =
    showMovies && showTv ? (
      <div className="guides-filter-pills" role="group" aria-label={tx(lang, 'Filme oder Serien filtern', 'Filter movies or series')}>
        {(
          [
            ['all', tx(lang, 'Alle', 'All')],
            ['movie', tx(lang, 'Filme', 'Movies')],
            ['tv', tx(lang, 'Serien', 'Series')],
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
    ) : null;

  const renderForYouSection = (focusedMode: boolean) => (
    <ExpandableDiscoverSection
      id="discover-for-you"
      title={tx(lang, 'Für dich — Empfehlungen & Releases', 'For You — Recommendations & Releases')}
      icon={<Sparkles size={20} color="var(--accent)" />}
      subtitle={`${tx(
        lang,
        'Analysiert aus deinen gesehenen & gelikten Titeln',
        'Analyzed from your watched & liked titles',
      )}${
        likedSeedEntries.length > 0
          ? ` (${likedSeedEntries.map((s) => s.title).join(', ')})`
          : profile.topGenres.length > 0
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
      gridColumns={forYouFeed.columns}
      loadMoreStep={forYouFeed.batchStep}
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
      title={tx(lang, 'Filme & Serien — Neu & Demnächst', 'Movies & Series — New & Upcoming')}
      icon={<Flame size={20} color="var(--movie-color)" />}
      subtitle={
        settings.tmdbApiKey
          ? tx(
              lang,
              `Live über TMDB (${settings.region}) inkl. Streaming-Anbieter & Trailer`,
              `Live via TMDB (${settings.region}) incl. streaming providers & trailers`,
            )
          : tx(
              lang,
              `Live über JustWatch (${settings.region}) & kuratierte Kinostarts inkl. Streaming-Anbieter`,
              `Live via JustWatch (${settings.region}) & curated releases incl. streaming providers`,
            )
      }
      subBar={moviesTvSubBar}
      visibleEntries={moviesTvFeed.visibleEntries}
      totalAvailable={moviesTvFeed.totalAvailable}
      expanded={moviesTvFeed.expanded}
      loadingMore={moviesTvFeed.loadingMore}
      hasMore={moviesTvFeed.hasMore}
      isAutoPaused={moviesTvFeed.isAutoPaused}
      gridColumns={moviesTvFeed.columns}
      loadMoreStep={moviesTvFeed.batchStep}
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
      title={tx(lang, 'Aktuelle & Kommende Anime-Season (Live via AniList)', 'Current & Upcoming Anime Season (Live via AniList)')}
      icon={<Tv size={20} color="var(--anime-color)" />}
      subtitle={tx(
        lang,
        'Direkt mit YouTube-Trailern, nächsten Episoden-Countdowns & Crunchyroll-/Netflix-Links',
        'With YouTube trailers, next-episode countdowns & Crunchyroll/Netflix links',
      )}
      visibleEntries={animeFeed.visibleEntries}
      totalAvailable={animeFeed.totalAvailable}
      expanded={animeFeed.expanded}
      loadingMore={animeFeed.loadingMore}
      hasMore={animeFeed.hasMore}
      isAutoPaused={animeFeed.isAutoPaused}
      gridColumns={animeFeed.columns}
      loadMoreStep={animeFeed.batchStep}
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
            title: tr('Für dich — Neue Releases & Empfehlungen', 'For You — New Releases & Recommendations'),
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
              title: tr('Filme & Serien — Neu & Demnächst', 'Movies & Series — New & Upcoming'),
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
              title: tr('Aktuelle & Kommende Anime-Season', 'Current & Upcoming Anime Season'),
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
      <section aria-label={tr(`Entdecken Fokus-Ansicht: ${focusMeta.title}`, `Explore focus view: ${focusMeta.title}`)}>
        <div className="discover-focus-bar" role="region" aria-label={tr('Fokus-Navigation', 'Focus navigation')}>
          <button
            type="button"
            className="btn btn--sm btn--pill discover-back-btn"
            onClick={() => exitCategoryFocus()}
          >
            <ArrowLeft size={16} />
            <span>{tr('Zurück', 'Back')}</span>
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
                title={tr('Ganz nach oben scrollen', 'Scroll to top')}
              >
                <ArrowUp size={15} />
                <span>{tr('Oben', 'Top')}</span>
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
    <section aria-label={tr('Entdecken und persönliche Empfehlungen', 'Explore and personal recommendations')}>
      {/* Cinematic Hero Spotlight — LCP Image with fetchpriority="high" */}
      <div className="hero-spotlight">
        {(hero.backdropUrl || hero.posterUrl) && (
          <img
            src={hero.backdropUrl || hero.posterUrl}
            alt={tr(`Banner von ${hero.title}`, `Banner of ${hero.title}`)}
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
            Spotlight · {getMediaTypeLabel(hero.mediaType, lang)}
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
                <Play size={16} fill="currentColor" /> {tr('Trailer-Preview ansehen', 'Watch trailer preview')}
              </button>
            )}

            <button
              type="button"
              className="btn"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
              onClick={() => (heroEntry ? onOpenDetail(hero, false) : onQuickAdd(hero))}
            >
              {heroEntry ? <Check size={16} /> : <Plus size={16} />}
              {heroEntry ? tr('In deiner Liste', 'In your list') : tr('Auf Watchlist', 'Add to watchlist')}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              style={{ color: '#dbe4f3' }}
              onClick={() => onOpenDetail(hero, false)}
            >
              {tr('Wo streamen & Details →', 'Where to stream & details →')}
            </button>
          </div>
        </div>
      </div>

      {/* Category Quick-Jump Navigation */}
      <nav className="discover-jump-bar" aria-label={tx(lang, 'Kategorien schnell anspringen', 'Quick jump categories')}>
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-for-you')}
        >
          <Sparkles size={14} color="var(--accent)" />
          <span>{tx(lang, 'Für dich', 'For You')}</span>
        </button>
        {showMoviesTv && (
          <button
            type="button"
            className="discover-jump-pill"
            onClick={() => jumpToSection('discover-movies-tv')}
          >
            <Flame size={14} color="var(--movie-color)" />
            <span>
              {showMovies && showTv
                ? tx(lang, 'Filme & Serien', 'Movies & Series')
                : showMovies
                  ? tx(lang, 'Filme', 'Movies')
                  : tx(lang, 'Serien', 'Series')}
            </span>
          </button>
        )}
        {showAnime && (
          <button
            type="button"
            className="discover-jump-pill"
            onClick={() => jumpToSection('discover-anime')}
          >
            <Tv size={14} color="var(--anime-color)" />
            <span>{tx(lang, 'Anime-Season', 'Anime Season')}</span>
          </button>
        )}
        <button
          type="button"
          className="discover-jump-pill"
          onClick={() => jumpToSection('discover-guides')}
        >
          <BookOpen size={14} color="var(--accent)" />
          <span>{tr('Watch-Order & Guides', 'Watch Order & Guides')}</span>
        </button>
      </nav>

      {enabledTypes.length < 3 && (
        <div className="discover-pref-banner">
          <span>
            {tx(
              lang,
              `Aktive Entdecken-Kategorien: ${enabledTypes.map((t) => getMediaTypeLabel(t, lang)).join(', ')}. Du kannst Filme, Serien & Anime jederzeit in Einstellungen → Präferenzen ändern.`,
              `Active Explore categories: ${enabledTypes.map((t) => getMediaTypeLabel(t, lang)).join(', ')}. You can change Movies, Series & Anime anytime in Settings → Preferences.`,
            )}
          </span>
          {onOpenSettings && (
            <button
              type="button"
              className="btn btn--sm"
              onClick={onOpenSettings}
            >
              {tx(lang, 'Präferenzen ändern', 'Change preferences')}
            </button>
          )}
        </div>
      )}

      {/* 1. Personalized For You Section */}
      {renderForYouSection(false)}

      {/* 2. Movies & Series Section */}
      {showMoviesTv && renderMoviesTvSection(false)}

      {/* 3. Live Seasonal Anime Section */}
      {showAnime && renderAnimeSection(false)}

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
