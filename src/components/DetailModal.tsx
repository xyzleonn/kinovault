import { useEffect, useId, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  Clock,
  DollarSign,
  ExternalLink,
  Film,
  Heart,
  Loader2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ConcreteRatingSource,
  CustomList,
  MediaItem,
  WatchlistEntry,
  WatchStatus,
} from '../types/media';
import { useDialogModal } from '../hooks/useDialogModal';
import { fetchRichDetails } from '../services/mediaApi';
import { FillerGuidePanel } from './FillerGuidePanel';
import { WatchOrderPanel } from './WatchOrderPanel';
import { buildJustWatchUrl, buildLetterboxdSearchUrl } from '../services/streamingHelpers';
import {
  formatCountdown,
  localDate,
  formatGermanDate,
  getMediaTypeLabel,
  getWatchStatusLabel,
} from '../utils/formatters';
import {
  computeBoxOfficeBalance,
  deriveHighlights,
  formatCurrencyCompact,
  formatVotesCompact,
  getAllSourceRatings,
  RATING_SOURCE_META,
  resolveCardRating,
} from '../utils/ratingsHelper';
import {
  BINGE_PACE_OPTIONS,
  computeWatchTimeSummary,
  formatDaysEstimate,
  formatDurationGerman,
  resolveTotalEpisodes,
  resolveTotalSeasons,
  seasonEpisodeToTotal,
  totalToSeasonEpisode,
  type BingePaceId,
  type EpisodeNumberingMode,
} from '../utils/watchTime';
import { tr } from '../utils/i18n';

interface DetailModalProps {
  item: MediaItem | null;
  entry?: WatchlistEntry;
  allEntries?: WatchlistEntry[];
  autoPlayTrailer: boolean;
  settings: AppSettings;
  customLists?: CustomList[];
  topFourIds?: string[];
  onToggleItemInList?: (listId: string, item: MediaItem) => void;
  onToggleTopFour?: (item: MediaItem) => void;
  onSwitchItem?: (item: MediaItem) => void;
  onQuickAddItem?: (item: MediaItem) => void;
  onToggleWatchedItem?: (item: MediaItem) => void;
  onClose: () => void;
  onSaveEntry: (item: MediaItem, patch: Partial<WatchlistEntry>) => void;
  onPersistEnriched?: (id: string, patch: Partial<WatchlistEntry>) => void;
  onRemoveEntry: (id: string) => void;
}

const RATING_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

const COMPARE_ORDER: ConcreteRatingSource[] = [
  'user',
  'letterboxd',
  'imdb',
  'rotten_tomatoes',
  'metacritic',
  'tmdb',
  'anilist',
];

export function DetailModal({
  item,
  entry,
  allEntries = [],
  autoPlayTrailer,
  settings,
  customLists = [],
  topFourIds = [],
  onToggleItemInList,
  onToggleTopFour,
  onSwitchItem,
  onQuickAddItem,
  onToggleWatchedItem,
  onClose,
  onSaveEntry,
  onPersistEnriched,
  onRemoveEntry,
}: DetailModalProps) {
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(Boolean(item), onClose);

  const [enriched, setEnriched] = useState<MediaItem | null>(item);
  const [showTrailer, setShowTrailer] = useState(autoPlayTrailer);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [notesDraft, setNotesDraft] = useState(entry?.notes ?? '');
  const [expandSummary, setExpandSummary] = useState(false);
  const [bingePace, setBingePace] = useState<BingePaceId>('2h');
  const [showRuntimeEditor, setShowRuntimeEditor] = useState(false);
  const [customEpisodesDraft, setCustomEpisodesDraft] = useState('');
  const [customRuntimeDraft, setCustomRuntimeDraft] = useState('');
  const [seasonDraft, setSeasonDraft] = useState('1');
  const [episodeDraft, setEpisodeDraft] = useState('0');

  useEffect(() => {
    setEnriched(item);
    setShowTrailer(autoPlayTrailer);
    setNotesDraft(entry?.notes ?? '');
    setExpandSummary(false);
    setShowRuntimeEditor(false);

    if (!item) return;
    let cancelled = false;
    setLoadingDetails(true);

    fetchRichDetails(item, settings)
      .then((updated) => {
        if (cancelled) return;
        setEnriched(updated);
        // Cache enriched ratings, facts, summary & season structure into the saved entry
        if (entry && onPersistEnriched) {
          onPersistEnriched(entry.id, {
            posterUrl: updated.posterUrl || entry.posterUrl,
            backdropUrl: updated.backdropUrl || entry.backdropUrl,
            overview: updated.overview || entry.overview,
            summaryDe: updated.summaryDe || entry.summaryDe,
            genres: updated.genres.length > 0 ? updated.genres : entry.genres,
            runtimeMinutes: updated.runtimeMinutes || entry.runtimeMinutes,
            episodes: updated.episodes || entry.episodes,
            seasons: updated.seasons || entry.seasons,
            seasonEpisodes: updated.seasonEpisodes ?? entry.seasonEpisodes,
            communityRating: updated.communityRating || entry.communityRating,
            ratings: updated.ratings,
            facts: updated.facts,
            tmdbId: updated.tmdbId || entry.tmdbId,
            imdbId: updated.imdbId || entry.imdbId,
            anilistId: updated.anilistId || entry.anilistId,
            tvmazeId: updated.tvmazeId || entry.tvmazeId,
            trailerYoutubeId: updated.trailerYoutubeId || entry.trailerYoutubeId,
            providers: updated.providers.length > 0 ? updated.providers : entry.providers,
            justwatchUrl: updated.justwatchUrl || entry.justwatchUrl,
            detailsEnrichedAt: updated.detailsEnrichedAt,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, autoPlayTrailer, settings.tmdbApiKey, settings.omdbApiKey, settings.region]);

  useEffect(() => {
    setNotesDraft(entry?.notes ?? '');
  }, [entry?.notes]);

  const current = useMemo<MediaItem | null>(() => {
    const base = enriched ?? item;
    if (!base) return null;
    if (!entry) return base;
    const hasEnrichedFresh = Boolean(enriched && enriched.detailsEnrichedAt);
    return {
      ...base,
      episodes: hasEnrichedFresh
        ? base.episodes || entry.episodes
        : Math.max(base.episodes ?? 0, entry.episodes ?? 0) || undefined,
      seasons: hasEnrichedFresh
        ? base.seasons || entry.seasons
        : Math.max(base.seasons ?? 0, entry.seasons ?? 0) || undefined,
      seasonEpisodes: hasEnrichedFresh
        ? base.seasonEpisodes ?? entry.seasonEpisodes
        : (base.seasonEpisodes?.length ?? 0) >= (entry.seasonEpisodes?.length ?? 0)
          ? base.seasonEpisodes ?? entry.seasonEpisodes
          : entry.seasonEpisodes,
      runtimeMinutes: entry.runtimeMinutes || base.runtimeMinutes,
    };
  }, [enriched, item, entry]);

  const watchTime = useMemo(
    () => (current && current.mediaType !== 'movie' ? computeWatchTimeSummary(current, entry, bingePace) : null),
    [current, entry, bingePace],
  );

  // Sync numeric draft fields when entry or current item changes
  useEffect(() => {
    if (!current || current.mediaType === 'movie') return;
    const totalEps = resolveTotalEpisodes(current);
    const totalSeasons = resolveTotalSeasons(current);
    if (entry?.currentSeason !== undefined && entry?.currentEpisodeInSeason !== undefined) {
      setSeasonDraft(String(entry.currentSeason));
      setEpisodeDraft(String(entry.currentEpisodeInSeason));
    } else {
      const derived = totalToSeasonEpisode({
        watchedTotal: entry?.watchedEpisodes ?? 0,
        seasonEpisodes: current.seasonEpisodes,
        totalEpisodes: totalEps,
        totalSeasons,
        mediaType: current.mediaType,
      });
      setSeasonDraft(String(derived.season));
      setEpisodeDraft(String(derived.episodeInSeason));
    }
    setCustomEpisodesDraft(totalEps ? String(totalEps) : '');
    setCustomRuntimeDraft(current.runtimeMinutes ? String(current.runtimeMinutes) : '');
  }, [
    current?.id,
    current?.episodes,
    current?.seasons,
    current?.runtimeMinutes,
    entry?.watchedEpisodes,
    entry?.currentSeason,
    entry?.currentEpisodeInSeason,
    entry?.episodeNumberingMode,
  ]);

  const activeStatus: WatchStatus | null = entry?.watchStatus ?? null;
  const countdown =
    current?.nextEpisode?.airingAt
      ? formatCountdown(current.nextEpisode.airingAt)
      : formatCountdown(current?.releaseDate);

  const allRatingsMap = useMemo(
    () => (current ? getAllSourceRatings(current, entry) : {}),
    [current, entry, settings.language],
  );
  const compareRatings = useMemo(
    () =>
      COMPARE_ORDER.map((src) => allRatingsMap[src]).filter(
        (r): r is NonNullable<typeof r> => Boolean(r),
      ),
    [allRatingsMap],
  );
  const heroRating = useMemo(
    () => (current ? resolveCardRating(current, entry, settings.preferredRatingSource) : null),
    [current, entry, settings.preferredRatingSource, settings.language],
  );

  const highlights = useMemo(() => (current ? deriveHighlights(current) : []), [current, settings.language]);
  const financeBalance = useMemo(
    () => computeBoxOfficeBalance(current?.facts?.budgetUsd, current?.facts?.boxOfficeUsd),
    [current?.facts?.budgetUsd, current?.facts?.boxOfficeUsd, settings.language],
  );

  const summaryText = current?.summaryDe || current?.overview || '';
  const isLongSummary = summaryText.length > 380;
  const shownSummary =
    isLongSummary && !expandSummary ? `${summaryText.slice(0, 380).trim()}…` : summaryText;

  const freeProviders = (current?.providers ?? []).filter(
    (p) => p.accessType === 'free' || p.accessType === 'ads',
  );
  const flatrateProviders = (current?.providers ?? []).filter((p) => p.accessType === 'flatrate');
  const rentBuyProviders = useMemo(() => {
    const raw = (current?.providers ?? []).filter(
      (p) => p.accessType === 'rent' || p.accessType === 'buy',
    );
    const seen = new Set<string>();
    return raw.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [current?.providers]);
  const cinemaProviders = (current?.providers ?? []).filter((p) => p.accessType === 'cinema');

  const hasYoutubeTrailer = Boolean(current?.trailerYoutubeId);
  const hasDirectVideoTrailer = Boolean(current?.trailerUrl && !hasYoutubeTrailer);
  const hasFinances = Boolean(current?.facts?.budgetUsd || current?.facts?.boxOfficeUsd);
  const facts = current?.facts;

  const handleStatusChange = (status: WatchStatus) => {
    if (!current) return;
    const patch: Partial<WatchlistEntry> = { watchStatus: status };
    if (status === 'watched') {
      patch.watchedAt = entry?.watchedAt || localDate();
      const totalEps = resolveTotalEpisodes(current);
      if (totalEps && current.mediaType !== 'movie') {
        const pos = totalToSeasonEpisode({
          watchedTotal: totalEps,
          seasonEpisodes: current.seasonEpisodes,
          totalEpisodes: totalEps,
          totalSeasons: resolveTotalSeasons(current),
          mediaType: current.mediaType,
        });
        patch.watchedEpisodes = totalEps;
        patch.currentSeason = pos.season;
        patch.currentEpisodeInSeason =
          entry?.episodeNumberingMode === 'absolute' ? totalEps : pos.episodeInSeason;
      } else if (current.mediaType === 'movie') {
        patch.watchedEpisodes = 1;
      }
    }
    onSaveEntry(current, patch);
  };

  const commitSeasonEpisode = (
    rawSeason: number,
    rawEpisode: number,
    nextMode: EpisodeNumberingMode = entry?.episodeNumberingMode ?? 'auto',
  ) => {
    if (!current) return;
    const totalEps = resolveTotalEpisodes(current);
    const totalSeasons = resolveTotalSeasons(current);
    const safeSeason = Math.max(1, Math.min(99, Math.floor(rawSeason || 1)));
    const safeEpisode = Math.max(0, Math.min(9999, Math.floor(rawEpisode || 0)));

    const mapped = seasonEpisodeToTotal({
      season: safeSeason,
      episode: safeEpisode,
      seasonEpisodes: current.seasonEpisodes,
      totalEpisodes: totalEps,
      totalSeasons,
      mediaType: current.mediaType,
      mode: nextMode,
    });

    const watchedTotal = totalEps ? Math.min(totalEps, mapped.watchedTotal) : mapped.watchedTotal;
    const nextStatus: WatchStatus =
      totalEps && watchedTotal >= totalEps
        ? 'watched'
        : watchedTotal > 0
          ? 'watching'
          : entry?.watchStatus ?? 'watchlist';

    onSaveEntry(current, {
      watchedEpisodes: watchedTotal,
      currentSeason: safeSeason,
      currentEpisodeInSeason: safeEpisode,
      episodeNumberingMode: nextMode,
      watchStatus: nextStatus,
      ...(nextStatus === 'watched' ? { watchedAt: entry?.watchedAt || localDate() } : {}),
    });
  };

  const handleEpisodeDelta = (delta: number) => {
    if (!current) return;
    const totalEps = resolveTotalEpisodes(current);
    const totalSeasons = resolveTotalSeasons(current);
    const currentWatched = watchTime?.watchedTotalEpisodes ?? entry?.watchedEpisodes ?? 0;
    const max = totalEps ?? 9999;
    const nextTotal = Math.max(0, Math.min(max, currentWatched + delta));
    const nextPos = totalToSeasonEpisode({
      watchedTotal: nextTotal,
      seasonEpisodes: current.seasonEpisodes,
      totalEpisodes: totalEps,
      totalSeasons,
      mediaType: current.mediaType,
    });

    const mode = entry?.episodeNumberingMode ?? 'auto';
    const nextStatus: WatchStatus =
      totalEps && nextTotal >= totalEps
        ? 'watched'
        : nextTotal > 0
          ? 'watching'
          : entry?.watchStatus ?? 'watchlist';

    onSaveEntry(current, {
      watchedEpisodes: nextTotal,
      currentSeason: nextPos.season,
      currentEpisodeInSeason: mode === 'absolute' ? nextTotal : nextPos.episodeInSeason,
      episodeNumberingMode: mode,
      watchStatus: nextStatus,
      ...(nextStatus === 'watched' ? { watchedAt: entry?.watchedAt || localDate() } : {}),
    });
  };

  const handleJumpToWatchedEpisode = (targetTotal: number) => {
    if (!current) return;
    const totalEps = resolveTotalEpisodes(current);
    const totalSeasons = resolveTotalSeasons(current);
    const clamped = Math.max(0, totalEps ? Math.min(totalEps, targetTotal) : targetTotal);
    const nextPos = totalToSeasonEpisode({
      watchedTotal: clamped,
      seasonEpisodes: current.seasonEpisodes,
      totalEpisodes: totalEps,
      totalSeasons,
      mediaType: current.mediaType,
    });
    const mode = entry?.episodeNumberingMode ?? 'auto';
    const nextStatus: WatchStatus =
      totalEps && clamped >= totalEps
        ? 'watched'
        : clamped > 0
          ? 'watching'
          : entry?.watchStatus ?? 'watchlist';
    setSeasonDraft(String(nextPos.season));
    setEpisodeDraft(String(mode === 'absolute' ? clamped : nextPos.episodeInSeason));
    onSaveEntry(current, {
      watchedEpisodes: clamped,
      currentSeason: nextPos.season,
      currentEpisodeInSeason: mode === 'absolute' ? clamped : nextPos.episodeInSeason,
      episodeNumberingMode: mode,
      watchStatus: nextStatus,
      ...(nextStatus === 'watched' ? { watchedAt: entry?.watchedAt || localDate() } : {}),
    });
  };

  const handleResetProgress = () => {
    if (!current) return;
    setSeasonDraft('1');
    setEpisodeDraft('0');
    onSaveEntry(current, {
      watchedEpisodes: 0,
      currentSeason: 1,
      currentEpisodeInSeason: 0,
      watchStatus: 'watchlist',
    });
  };

  const handleSaveCustomMetrics = () => {
    if (!current) return;
    const parsedEps = Number.parseInt(customEpisodesDraft, 10);
    const parsedMin = Number.parseInt(customRuntimeDraft, 10);
    const patch: Partial<WatchlistEntry> = {};
    if (Number.isFinite(parsedEps) && parsedEps > 0) {
      patch.episodes = parsedEps;
    }
    if (Number.isFinite(parsedMin) && parsedMin > 0) {
      patch.runtimeMinutes = parsedMin;
    }
    if (Object.keys(patch).length > 0) {
      setEnriched((prev) => (prev ? { ...prev, ...patch } : prev));
      onSaveEntry(current, {
        ...patch,
        watchStatus: entry?.watchStatus ?? 'watchlist',
      });
    }
    setShowRuntimeEditor(false);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {current && (
        <>
          <div className="detail-mobile-bar">
            <span className="detail-mobile-bar__title">{current.title}</span>
            <button
              type="button"
              className="btn btn--icon btn--ghost"
              onClick={() => void requestClose()}
              aria-label={tr('Details schließen', 'Close details')}
            >
              <X size={20} />
            </button>
          </div>

          <div className="detail-scroll-area">
            <div className="detail-hero">
              {(current.backdropUrl || current.posterUrl) && (
                <img
                  src={current.backdropUrl || current.posterUrl}
                  alt=""
                  className="detail-hero__backdrop"
                />
              )}
              <div className="detail-hero__scrim" />

              <button
                type="button"
                className="detail-close-floating"
                onClick={() => void requestClose()}
                aria-label={tr('Details schließen', 'Close details')}
                autoFocus
              >
                <X size={18} />
              </button>

            <div className="detail-hero__content">
              {current.posterUrl && (
                <img
                  src={current.posterUrl}
                  alt={tr(`Poster von ${current.title}`, `Poster of ${current.title}`)}
                  className="detail-poster"
                />
              )}

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                  <span className={`type-badge type-badge--${current.mediaType}`}>
                    {getMediaTypeLabel(current.mediaType, settings.language)}
                  </span>
                  {heroRating && (
                    <span
                      className={`score-pill score-pill--${heroRating.source}`}
                      title={heroRating.tooltip}
                    >
                      <span className="score-pill__src">{heroRating.shortLabel}</span>
                      <span>{heroRating.displayValue}</span>
                    </span>
                  )}
                  {countdown && !countdown.isPast && (
                    <span className="calendar-countdown" style={{ marginBottom: 0 }}>
                      {current.nextEpisode
                        ? `${tr('Folge', 'Episode')} ${current.nextEpisode.episode} · ${countdown.text}`
                        : `Release · ${countdown.text}`}
                    </span>
                  )}
                </div>

                <h1 id={titleId} className="detail-heading">
                  {current.title}
                </h1>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    fontSize: '0.84rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {current.releaseDate && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Calendar size={14} /> {formatGermanDate(current.releaseDate)}
                    </span>
                  )}
                  {current.runtimeMinutes && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Clock size={14} /> {current.runtimeMinutes} {tr('Min.', 'min')}
                    </span>
                  )}
                  {current.episodes && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Tv size={14} /> {current.episodes} {tr('Folgen', 'episodes')}
                      {current.seasons ? ` (${current.seasons} ${tr('Staffeln', 'seasons')})` : ''}
                    </span>
                  )}
                  {loadingDetails && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        color: 'var(--accent)',
                      }}
                    >
                      <Loader2 size={13} className="spin" /> {tr('Lade Fakten & Bewertungen…', 'Loading facts & ratings…')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="dialog-body">
            {/* Trailer Preview Section */}
            {(hasYoutubeTrailer || hasDirectVideoTrailer) && (
              <div style={{ marginBottom: '1.25rem' }}>
                {showTrailer ? (
                  <div className="trailer-container">
                    {hasYoutubeTrailer ? (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${current.trailerYoutubeId}?autoplay=1&rel=0`}
                        title={`Trailer: ${current.title}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video src={current.trailerUrl} controls autoPlay playsInline />
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setShowTrailer(true)}
                  >
                    <Play size={16} fill="currentColor" />
                    {tr('Trailer-Preview abspielen', 'Play trailer preview')}
                  </button>
                )}
              </div>
            )}

            {/* Multi-Source Ratings Comparison Strip */}
            {compareRatings.length > 0 && (
              <div className="panel-box" style={{ marginBottom: '1.25rem' }}>
                <h2>
                  <Star size={15} /> {tr('Bewertungen im Vergleich', 'Ratings compared')}
                </h2>
                <div className="ratings-compare-grid">
                  {compareRatings.map((r) => {
                    const meta = RATING_SOURCE_META[r.source];
                    const inner = (
                      <>
                        <div className="rating-tile__header">
                          <span
                            className="rating-tile__dot"
                            style={{ background: meta.accentColor }}
                          />
                          <span className="rating-tile__source">{meta.name}</span>
                          {r.url && <ExternalLink size={11} opacity={0.55} />}
                        </div>
                        <div className="rating-tile__score">
                          <strong>{r.displayValue}</strong>
                          {r.source !== 'rotten_tomatoes' && r.source !== 'anilist' && r.source !== 'user' && (
                            <span>{meta.scaleLabel}</span>
                          )}
                        </div>
                        {r.votes ? (
                          <div className="rating-tile__votes">
                            {formatVotesCompact(r.votes)} {tr('Stimmen', 'votes')}
                          </div>
                        ) : null}
                      </>
                    );

                    return r.url ? (
                      <a
                        key={r.source}
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`rating-tile rating-tile--${r.source}`}
                      >
                        {inner}
                      </a>
                    ) : (
                      <div key={r.source} className={`rating-tile rating-tile--${r.source}`}>
                        {inner}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="detail-grid">
              {/* Left Column: Summary, Finances, Production Facts, Streaming */}
              <div>
                {/* Summary / Plot Box */}
                <div className="panel-box summary-box">
                  <h2>
                    <BookOpen size={15} /> {tr('Worum es geht', 'What it\'s about')}
                    {current.summaryDe && (
                      <span className="lang-tag">DE</span>
                    )}
                  </h2>

                  {facts?.tagline && (
                    <p className="summary-tagline">{tr('„', '“')}{facts.tagline}{tr('“', '”')}</p>
                  )}

                  {current.genres.length > 0 && (
                    <div className="genre-pills" style={{ marginBottom: '0.75rem' }}>
                      {current.genres.map((g) => (
                        <span key={g} className="genre-pill">
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="summary-text">
                    {shownSummary ||
                      (loadingDetails
                        ? tr('Zusammenfassung wird geladen…', 'Loading summary…')
                        : tr('Für diesen Titel wurde noch keine Zusammenfassung gefunden.', 'No summary has been found for this title yet.'))}
                  </p>

                  {isLongSummary && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      style={{ paddingLeft: 0, color: 'var(--accent)', marginTop: '0.35rem' }}
                      onClick={() => setExpandSummary((v) => !v)}
                    >
                      {expandSummary ? tr('Weniger anzeigen', 'Show less') : tr('Komplette Zusammenfassung lesen', 'Read full summary')}
                    </button>
                  )}
                </div>

                {/* Finances: Budget (Ausgaben) & Box Office (Einnahmen) */}
                {hasFinances && (
                  <div className="panel-box">
                    <h2>
                      <DollarSign size={15} /> {tr('Einnahmen & Ausgaben (Box Office)', 'Revenue & costs (box office)')}
                    </h2>
                    <div className="finance-strip">
                      <div className="finance-tile">
                        <span className="finance-label">{tr('Budget (Ausgaben)', 'Budget (costs)')}</span>
                        <strong className="finance-value">
                          {formatCurrencyCompact(facts?.budgetUsd)}
                        </strong>
                      </div>
                      <div className="finance-tile">
                        <span className="finance-label">{tr('Einspielergebnis (Einnahmen)', 'Box office (revenue)')}</span>
                        <strong className="finance-value finance-value--accent">
                          {formatCurrencyCompact(facts?.boxOfficeUsd)}
                        </strong>
                      </div>
                      {financeBalance && (
                        <div className="finance-tile">
                          <span className="finance-label">{tr('Bilanz / Faktor', 'Balance / multiple')}</span>
                          <strong
                            className={`finance-value ${
                              financeBalance.isProfitable ? 'finance-value--accent' : ''
                            }`}
                          >
                            {financeBalance.profitUsd >= 0 ? '+' : '−'}
                            {formatCurrencyCompact(Math.abs(financeBalance.profitUsd))}
                          </strong>
                          <span className="finance-sub">{financeBalance.label}</span>
                        </div>
                      )}
                    </div>

                    {facts?.budgetUsd && facts?.boxOfficeUsd ? (
                      <div className="finance-bar-wrap" aria-hidden="true">
                        <div className="finance-bar-row">
                          <span>{tr('Ausgaben', 'Costs')}</span>
                          <div className="finance-bar-track">
                            <div
                              className="finance-bar-fill finance-bar-fill--budget"
                              style={{
                                width: `${Math.max(
                                  6,
                                  Math.round(
                                    (facts.budgetUsd / Math.max(facts.budgetUsd, facts.boxOfficeUsd)) *
                                      100,
                                  ),
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                        <div className="finance-bar-row">
                          <span>{tr('Einnahmen', 'Revenue')}</span>
                          <div className="finance-bar-track">
                            <div
                              className="finance-bar-fill finance-bar-fill--revenue"
                              style={{
                                width: `${Math.max(
                                  6,
                                  Math.round(
                                    (facts.boxOfficeUsd /
                                      Math.max(facts.budgetUsd, facts.boxOfficeUsd)) *
                                      100,
                                  ),
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Highlights, Awards & Production Facts */}
                {(highlights.length > 0 ||
                  facts?.directors?.length ||
                  facts?.creators?.length ||
                  facts?.studios?.length ||
                  facts?.cast?.length ||
                  facts?.countries?.length ||
                  facts?.awards?.length ||
                  facts?.awardsSummary) && (
                  <div className="panel-box">
                    <h2>
                      <Sparkles size={15} /> {tr('Besonderheiten, Fakten & Auszeichnungen', 'Highlights, facts & awards')}
                    </h2>

                    {highlights.length > 0 && (
                      <div className="highlights-row">
                        {highlights.map((chip) => (
                          <span key={chip} className="highlight-pill">
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}

                    <dl className="facts-dl">
                      {facts?.directors?.length ? (
                        <div>
                          <dt>{tr('Regie', 'Director')}</dt>
                          <dd>{facts.directors.join(', ')}</dd>
                        </div>
                      ) : null}
                      {facts?.creators?.length ? (
                        <div>
                          <dt>Creator</dt>
                          <dd>{facts.creators.join(', ')}</dd>
                        </div>
                      ) : null}
                      {facts?.studios?.length ? (
                        <div>
                          <dt>{current.mediaType === 'anime' ? tr('Animationsstudio', 'Animation studio') : tr('Produktion', 'Production')}</dt>
                          <dd>{facts.studios.join(', ')}</dd>
                        </div>
                      ) : null}
                      {facts?.cast?.length ? (
                        <div>
                          <dt>{tr('Besetzung', 'Cast')}</dt>
                          <dd>{facts.cast.slice(0, 6).join(', ')}</dd>
                        </div>
                      ) : null}
                      {facts?.countries?.length ? (
                        <div>
                          <dt>{tr('Land', 'Country')}</dt>
                          <dd>{facts.countries.join(', ')}</dd>
                        </div>
                      ) : null}
                      {facts?.sourceMaterial ? (
                        <div>
                          <dt>{tr('Vorlage', 'Source material')}</dt>
                          <dd>{facts.sourceMaterial}</dd>
                        </div>
                      ) : null}
                    </dl>

                    {facts?.awardsSummary && (
                      <p className="awards-summary">
                        <Award size={14} /> {facts.awardsSummary}
                      </p>
                    )}

                    {facts?.awards && facts.awards.length > 0 && (
                      <div style={{ marginTop: '0.7rem' }}>
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--text-muted)',
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            marginBottom: '0.4rem',
                          }}
                        >
                          {tr('AUSZEICHNUNGEN', 'AWARDS')}
                        </div>
                        <div className="awards-list">
                          {facts.awards.slice(0, 8).map((award) => (
                            <span key={award} className="award-pill">
                              <Award size={11} /> {award}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Streaming Providers */}
                <div className="panel-box">
                  <h2>
                    <Film size={15} /> {tr('Wo streamen', 'Where to stream')} ({settings.region})
                    {current.justwatchUrl && <span className="lang-tag">LIVE</span>}
                  </h2>

                  {freeProviders.length > 0 && (
                    <div style={{ marginBottom: '0.85rem' }}>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--accent)',
                          marginBottom: '0.4rem',
                          fontWeight: 700,
                        }}
                      >
                        {tr('KOSTENLOS / MEDIATHEK & FREE-WITH-ADS', 'FREE / BROADCASTER LIBRARIES & FREE WITH ADS')}
                      </div>
                      <div className="provider-list-rich">
                        {freeProviders.map((p) => (
                          <a
                            key={`${p.id}-${p.accessType}`}
                            href={p.url || current.justwatchUrl || buildJustWatchUrl(current.title, settings.region)}
                            target="_blank"
                            rel="noreferrer"
                            className="provider-pill-link provider-pill-link--free"
                          >
                            {p.logoUrl ? (
                              <img src={p.logoUrl} alt="" className="provider-logo" />
                            ) : (
                              <span className="provider-dot" style={{ background: p.color }} />
                            )}
                            <span>{p.name}</span>
                            <span
                              style={{
                                fontSize: '0.67rem',
                                color: 'var(--accent)',
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 700,
                              }}
                            >
                              {p.accessType === 'free' ? tr('Kostenlos', 'Free') : tr('Gratis · Werbung', 'Free · Ads')}
                            </span>
                            <ExternalLink size={12} opacity={0.6} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {flatrateProviders.length > 0 && (
                    <div style={{ marginBottom: '0.85rem' }}>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                          marginBottom: '0.4rem',
                          fontWeight: 600,
                        }}
                      >
                        {tr('IM ABO / FLATRATE', 'SUBSCRIPTION / FLATRATE')}
                      </div>
                      <div className="provider-list-rich">
                        {flatrateProviders.map((p) => {
                          const owned = settings.mySubscriptions.includes(p.id);
                          return (
                            <a
                              key={`${p.id}-flat`}
                              href={p.url || current.justwatchUrl || buildJustWatchUrl(current.title, settings.region)}
                              target="_blank"
                              rel="noreferrer"
                              className={`provider-pill-link ${owned ? 'provider-pill-link--owned' : ''}`}
                            >
                              {p.logoUrl ? (
                                <img src={p.logoUrl} alt="" className="provider-logo" />
                              ) : (
                                <span className="provider-dot" style={{ background: p.color }} />
                              )}
                              <span>{p.name}</span>
                              {owned && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    color: 'var(--accent)',
                                    fontFamily: 'var(--font-mono)',
                                  }}
                                >
                                  {tr('Dein Abo', 'Your plan')}
                                </span>
                              )}
                              <ExternalLink size={12} opacity={0.6} />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {cinemaProviders.length > 0 && (
                    <div style={{ marginBottom: '0.85rem' }}>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                          marginBottom: '0.4rem',
                          fontWeight: 600,
                        }}
                      >
                        {tr('KINO', 'CINEMA')}
                      </div>
                      <div className="provider-list-rich">
                        {cinemaProviders.map((p) => (
                          <a
                            key={`${p.id}-cinema`}
                            href={p.url || current.justwatchUrl || buildJustWatchUrl(current.title, settings.region)}
                            target="_blank"
                            rel="noreferrer"
                            className="provider-pill-link"
                          >
                            <span className="provider-dot" style={{ background: p.color }} />
                            <span>{p.id === 'kino' ? tr('Im Kino', 'In cinemas') : p.name}</span>
                            <ExternalLink size={12} opacity={0.6} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {rentBuyProviders.length > 0 && (
                    <div style={{ marginBottom: '0.85rem' }}>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                          marginBottom: '0.4rem',
                          fontWeight: 600,
                        }}
                      >
                        {tr('LEIHEN / KAUFEN', 'RENT / BUY')}
                      </div>
                      <div className="provider-list-rich">
                        {rentBuyProviders.map((p) => (
                          <a
                            key={`${p.id}-${p.accessType}`}
                            href={p.url || current.justwatchUrl || buildJustWatchUrl(current.title, settings.region)}
                            target="_blank"
                            rel="noreferrer"
                            className="provider-pill-link"
                          >
                            {p.logoUrl ? (
                              <img src={p.logoUrl} alt="" className="provider-logo" />
                            ) : (
                              <span className="provider-dot" style={{ background: p.color }} />
                            )}
                            <span>{p.name}</span>
                            <ExternalLink size={12} opacity={0.6} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {freeProviders.length === 0 &&
                    flatrateProviders.length === 0 &&
                    cinemaProviders.length === 0 &&
                    rentBuyProviders.length === 0 && (
                      <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {loadingDetails
                          ? tr('Prüfe offizielle Streaming- & Mediathek-Anbieter…', 'Checking official streaming providers…')
                          : tr(`Aktuell kein digitales Streaming-Angebot für ${settings.region} gemeldet.`, `No digital streaming offer currently reported for ${settings.region}.`)}
                      </p>
                    )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.6rem' }}>
                    <a
                      href={current.justwatchUrl || buildJustWatchUrl(current.title, settings.region)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--sm"
                    >
                      {tr('Auf JustWatch prüfen', 'Check on JustWatch')} <ExternalLink size={13} />
                    </a>
                    <a
                      href={current.letterboxdUrl || buildLetterboxdSearchUrl(current.title)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--sm"
                    >
                      Letterboxd <ExternalLink size={13} />
                    </a>
                    {current.imdbId && (
                      <a
                        href={`https://www.imdb.com/title/${current.imdbId}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn--sm"
                      >
                        IMDb <ExternalLink size={13} />
                      </a>
                    )}
                    {!hasYoutubeTrailer && (
                      <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                          `${current.title} ${current.year ?? ''} official trailer`,
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn--sm"
                      >
                        <Play size={13} /> {tr('Trailer auf YouTube', 'Trailer on YouTube')}
                      </a>
                    )}
                  </div>
                </div>

                {/* Anime Filler-Guide */}
                <FillerGuidePanel
                  item={current}
                  watchedEpisodes={watchTime?.watchedTotalEpisodes ?? entry?.watchedEpisodes ?? 0}
                  onJumpToEpisode={handleJumpToWatchedEpisode}
                />

                {/* Franchise Watch-Order Guide (Anime Serie+Film & Film-Reihen) */}
                <WatchOrderPanel
                  item={current}
                  entries={allEntries}
                  onOpenItem={(nextItem) => onSwitchItem?.(nextItem)}
                  onQuickAdd={onQuickAddItem}
                  onToggleWatched={onToggleWatchedItem}
                />
              </div>

              {/* Right Column: Personal Watchlist Controls */}
              <div>
                <div className="panel-box">
                  <h2>{tr('Dein Tracking-Status', 'Your tracking status')}</h2>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.9rem' }}>
                    {(
                      ['watchlist', 'watching', 'watched', 'on_hold', 'dropped'] as WatchStatus[]
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className="chip"
                        aria-pressed={activeStatus === st}
                        onClick={() => handleStatusChange(st)}
                      >
                        {st === 'watched' && <Check size={13} />}
                        {getWatchStatusLabel(st, settings.language)}
                      </button>
                    ))}
                  </div>

                  {/* Episode & Season Progress + Time-to-Finish Calculator for TV / Anime */}
                  {current.mediaType !== 'movie' && watchTime && (
                    <>
                      <div className="ep-tracker-box">
                        <div className="ep-tracker-box__head">
                          <div>
                            <div className="ep-tracker-box__eyebrow">{tr('AKTUELLER STAND (STAFFEL & FOLGE)', 'CURRENT PROGRESS (SEASON & EPISODE)')}</div>
                            <div className="ep-tracker-box__summary">
                              {watchTime.watchedTotalEpisodes}
                              {watchTime.totalEpisodes
                                ? ` / ${watchTime.totalEpisodes} ${tr('Folgen', 'episodes')} (${watchTime.progressPercent}%)`
                                : tr(' Folgen gesehen', ' episodes watched')}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn--sm btn--icon"
                              onClick={() => handleEpisodeDelta(-1)}
                              aria-label={tr('Eine Folge weniger', 'One episode less')}
                              title={tr('Eine Folge weniger', 'One episode less')}
                            >
                              <Minus size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => handleEpisodeDelta(1)}
                              aria-label={tr('Nächste Folge gesehen', 'Mark next episode watched')}
                              title={tr('Nächste Folge gesehen (+1)', 'Mark next episode watched (+1)')}
                            >
                              <Plus size={14} /> 1
                            </button>
                          </div>
                        </div>

                        <div className="ep-tracker-inputs">
                          <label className="ep-tracker-field">
                            <span>{tr('Staffel', 'Season')}</span>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              className="input ep-tracker-input"
                              aria-label={tr('Aktuelle Staffel', 'Current season')}
                              value={seasonDraft}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSeasonDraft(val);
                                const parsedS = Number.parseInt(val, 10);
                                const parsedE = Number.parseInt(episodeDraft, 10);
                                if (Number.isFinite(parsedS) && parsedS >= 1) {
                                  commitSeasonEpisode(parsedS, Number.isFinite(parsedE) ? parsedE : 0);
                                }
                              }}
                            />
                          </label>

                          <label className="ep-tracker-field">
                            <span>
                              {entry?.episodeNumberingMode === 'absolute' ? tr('Folge (gesamt)', 'Episode (total)') : tr('Folge', 'Episode')}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              className="input ep-tracker-input"
                              aria-label={tr('Aktuelle Folge', 'Current episode')}
                              value={episodeDraft}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEpisodeDraft(val);
                                const parsedS = Number.parseInt(seasonDraft, 10);
                                const parsedE = Number.parseInt(val, 10);
                                if (Number.isFinite(parsedE) && parsedE >= 0) {
                                  commitSeasonEpisode(Number.isFinite(parsedS) ? parsedS : 1, parsedE);
                                }
                              }}
                            />
                          </label>

                          {watchTime.totalSeasons > 1 && (
                            <div className="ep-mode-toggle" role="group" aria-label={tr('Folgen-Zählweise', 'Episode numbering')}>
                              <button
                                type="button"
                                className={`ep-mode-btn ${
                                  (entry?.episodeNumberingMode ?? 'auto') !== 'absolute' ? 'ep-mode-btn--active' : ''
                                }`}
                                onClick={() => {
                                  const s = Number.parseInt(seasonDraft, 10) || 1;
                                  const e = Number.parseInt(episodeDraft, 10) || 0;
                                  commitSeasonEpisode(s, e, 'per_season');
                                }}
                                title={tr('Folgennummer innerhalb der jeweiligen Staffel (z. B. S2 · F5)', 'Episode number within the season (e.g. S2 · E5)')}
                              >
                                {tr('Pro Staffel', 'Per season')}
                              </button>
                              <button
                                type="button"
                                className={`ep-mode-btn ${
                                  entry?.episodeNumberingMode === 'absolute' ? 'ep-mode-btn--active' : ''
                                }`}
                                onClick={() => {
                                  const s = Number.parseInt(seasonDraft, 10) || 1;
                                  const e = Number.parseInt(episodeDraft, 10) || 0;
                                  commitSeasonEpisode(s, e, 'absolute');
                                }}
                                title={tr('Fortlaufende Gesamtfolge (z. B. Folge 34)', 'Continuous episode number (e.g. episode 34)')}
                              >
                                {tr('Gesamt', 'Total')}
                              </button>
                            </div>
                          )}
                        </div>

                        {watchTime.interpretedAsAbsolute && (
                          <div className="ep-tracker-hint">
                            {tr('Als fortlaufende', 'Counted as continuous')} <strong>{tr('Folge', 'episode')} {watchTime.watchedTotalEpisodes}</strong>{tr(' gewertet', '')}
                            {watchTime.seasonEpisodes
                              ? ` (${tr('entspricht', 'equals')} S${watchTime.displaySeason} · ${tr('F', 'E')}${watchTime.displayEpisodeInSeason})`
                              : ''}
                            .
                          </div>
                        )}

                        <div className="ep-tracker-footer">
                          {watchTime.seasonEpisodes && watchTime.seasonEpisodes.length > 1 ? (
                            <span className="ep-seasons-breakdown">
                              {watchTime.seasonEpisodes
                                .slice(0, 6)
                                .map((cnt, idx) => `S${idx + 1}: ${cnt}`)
                                .join(' · ')}
                              {watchTime.seasonEpisodes.length > 6 ? ' …' : ''}
                            </span>
                          ) : (
                            <span className="ep-seasons-breakdown">
                              Ø {watchTime.minutesPerEpisode} {tr('Min./Folge', 'min/episode')}
                              {watchTime.isRuntimeEstimated ? tr(' (ca.)', ' (approx.)') : ''}
                            </span>
                          )}

                          {watchTime.watchedTotalEpisodes > 0 && (
                            <button
                              type="button"
                              className="ep-reset-btn"
                              onClick={handleResetProgress}
                            >
                              <RotateCcw size={11} /> {tr('Ab S01E01', 'From S01E01')}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Time-to-Finish Box */}
                      <div className="watchtime-box">
                        <div className="watchtime-box__head">
                          <span className="watchtime-box__title">
                            <Timer size={14} /> {tr('Zeit bis zum Finale', 'Time to the finale')}
                          </span>
                          <button
                            type="button"
                            className="ep-reset-btn"
                            onClick={() => setShowRuntimeEditor((v) => !v)}
                            title={tr('Gesamtfolgen oder Episodenlänge manuell anpassen', 'Manually adjust total episodes or episode length')}
                          >
                            <SlidersHorizontal size={11} /> {tr('Anpassen', 'Adjust')}
                          </button>
                        </div>

                        {showRuntimeEditor && (
                          <div className="watchtime-editor">
                            <label className="ep-tracker-field">
                              <span>{tr('Gesamtfolgen', 'Total episodes')}</span>
                              <input
                                type="number"
                                min={1}
                                max={5000}
                                className="input ep-tracker-input"
                                placeholder={tr('z. B. 48', 'e.g. 48')}
                                value={customEpisodesDraft}
                                onChange={(e) => setCustomEpisodesDraft(e.target.value)}
                              />
                            </label>
                            <label className="ep-tracker-field">
                              <span>{tr('Min. / Folge', 'Min / episode')}</span>
                              <input
                                type="number"
                                min={1}
                                max={300}
                                className="input ep-tracker-input"
                                placeholder={tr('z. B. 24', 'e.g. 24')}
                                value={customRuntimeDraft}
                                onChange={(e) => setCustomRuntimeDraft(e.target.value)}
                              />
                            </label>
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={handleSaveCustomMetrics}
                            >
                              {tr('Übernehmen', 'Apply')}
                            </button>
                          </div>
                        )}

                        <div className="watchtime-cards">
                          {/* Card 1: Remaining from current logged progress */}
                          <div className="watchtime-card watchtime-card--remaining">
                            <span className="watchtime-card__label">
                              {watchTime.watchedTotalEpisodes > 0
                                ? `${tr('Ab', 'From')} S${seasonDraft || watchTime.displaySeason} · ${tr('F', 'E')}${episodeDraft || watchTime.displayEpisodeInSeason} (${tr('Restzeit', 'remaining')})`
                                : tr('Ab aktuellem Stand (Restzeit)', 'From current progress (remaining)')}
                            </span>
                            <strong className="watchtime-card__value">
                              {watchTime.isFinished
                                ? tr('Abgeschlossen ✓', 'Completed ✓')
                                : watchTime.remainingMinutes !== null
                                  ? formatDurationGerman(watchTime.remainingMinutes)
                                  : tr('Folgenzahl offen', 'Episode count unknown')}
                            </strong>
                            <span className="watchtime-card__sub">
                              {watchTime.isFinished
                                ? `${watchTime.watchedTotalEpisodes} ${tr('Folgen gesehen', 'episodes watched')}`
                                : watchTime.remainingEpisodes !== null
                                  ? `${tr('noch ', '')}${watchTime.remainingEpisodes} ${
                                      watchTime.remainingEpisodes === 1 ? tr('Folge', 'episode left') : tr('Folgen', 'episodes left')
                                    }${
                                      watchTime.estimatedDaysRemaining !== null
                                        ? ` · ${formatDaysEstimate(watchTime.estimatedDaysRemaining)}`
                                        : ''
                                    }`
                                  : tr('Tippe auf „Anpassen“, um Gesamtfolgen einzutragen', 'Tap “Adjust” to enter the total episodes')}
                            </span>
                            {watchTime.totalEpisodes !== null && (
                              <div className="watchtime-progress" aria-hidden="true">
                                <div
                                  className="watchtime-progress__fill"
                                  style={{ width: `${watchTime.progressPercent}%` }}
                                />
                              </div>
                            )}
                          </div>

                          {/* Card 2: Total from Season 1, Episode 1 */}
                          <div className="watchtime-card">
                            <span className="watchtime-card__label">{tr('Komplett ab Staffel 1, Folge 1', 'Everything from season 1, episode 1')}</span>
                            <strong className="watchtime-card__value">
                              {watchTime.totalMinutes !== null
                                ? formatDurationGerman(watchTime.totalMinutes)
                                : tr('Unbekannt', 'Unknown')}
                            </strong>
                            <span className="watchtime-card__sub">
                              {watchTime.totalEpisodes !== null
                                ? `${watchTime.totalEpisodes} ${tr('Folgen', 'episodes')}${
                                    watchTime.totalSeasons > 1 ? ` · ${watchTime.totalSeasons} ${tr('Staffeln', 'seasons')}` : ''
                                  }${
                                    watchTime.estimatedDaysFromStart !== null
                                      ? ` · ${formatDaysEstimate(watchTime.estimatedDaysFromStart)}`
                                      : ''
                                  }`
                                : `Ø ${watchTime.minutesPerEpisode} ${tr('Min./Folge', 'min/episode')}`}
                            </span>
                          </div>
                        </div>

                        {watchTime.totalMinutes !== null && (
                          <div className="watchtime-pace-row" role="group" aria-label={tr('Binge-Tagespensum', 'Daily binge pace')}>
                            <span className="watchtime-pace-label">{tr('Tempo:', 'Pace:')}</span>
                            {BINGE_PACE_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                className={`watchtime-pace-pill ${
                                  bingePace === opt.id ? 'watchtime-pace-pill--active' : ''
                                }`}
                                aria-pressed={bingePace === opt.id}
                                onClick={() => setBingePace(opt.id)}
                              >
                                {opt.shortLabel}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Letterboxd Half-Star Rating */}
                  <div style={{ marginBottom: '0.9rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '0.4rem',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {tr('Deine Bewertung (Letterboxd-Skala)', 'Your rating (Letterboxd scale)')}
                      </span>
                      {entry?.userRating && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onSaveEntry(current, { userRating: undefined })}
                        >
                          {tr('Zurücksetzen', 'Reset')}
                        </button>
                      )}
                    </div>
                    <div className="star-rating">
                      {RATING_STEPS.map((val) => (
                        <button
                          key={val}
                          type="button"
                          className={`star-btn ${entry?.userRating === val ? 'star-btn--active' : ''}`}
                          onClick={() =>
                            onSaveEntry(current, {
                              userRating: val,
                              watchStatus: entry?.watchStatus ?? 'watched',
                            })
                          }
                        >
                          {val}★
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Favorite + Notes */}
                  <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.85rem' }}>
                    <button
                      type="button"
                      className={`btn btn--sm ${entry?.favorite ? 'btn--primary' : ''}`}
                      onClick={() =>
                        onSaveEntry(current, {
                          favorite: !entry?.favorite,
                          watchStatus: entry?.watchStatus ?? 'watchlist',
                        })
                      }
                    >
                      <Heart size={14} fill={entry?.favorite ? 'currentColor' : 'none'} />
                      {entry?.favorite ? tr('Favorit', 'Favorite') : tr('Als Favorit markieren', 'Mark as favorite')}
                    </button>

                    {entry && (
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        onClick={() => {
                          onRemoveEntry(entry.id);
                          void requestClose();
                        }}
                      >
                        <Trash2 size={14} /> {tr('Entfernen', 'Remove')}
                      </button>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="detail-notes">{tr('Persönliche Notiz / Review', 'Personal note / review')}</label>
                    <textarea
                      id="detail-notes"
                      className="textarea"
                      rows={3}
                      placeholder={tr('Eindrücke, Empfehlung von Freunden, beste Folge…', 'Impressions, recommendations from friends, best episode…')}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      onBlur={() => {
                        if (entry || notesDraft.trim()) {
                          onSaveEntry(current, {
                            notes: notesDraft.trim() || undefined,
                            watchStatus: entry?.watchStatus ?? 'watchlist',
                          });
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Custom Lists & Top 4 */}
                {(onToggleTopFour || onToggleItemInList) && (
                  <div className="panel-box">
                    <h2>
                      <Award size={15} color="var(--gold)" /> {tr('Listen & Top 4', 'Lists & Top 4')}
                    </h2>

                    {onToggleTopFour && (
                      <div style={{ marginBottom: customLists.length > 0 ? '0.65rem' : 0 }}>
                        <button
                          type="button"
                          className={`chip`}
                          aria-pressed={Boolean(entry && topFourIds.includes(entry.id))}
                          onClick={() => onToggleTopFour(current)}
                        >
                          <Star
                            size={13}
                            fill={entry && topFourIds.includes(entry.id) ? 'currentColor' : 'none'}
                          />
                          {entry && topFourIds.includes(entry.id)
                            ? tr('In deinen Top 4 ★', 'In your Top 4 ★')
                            : tr('In Top 4 pinnen', 'Pin to Top 4')}
                        </button>
                      </div>
                    )}

                    {onToggleItemInList && customLists.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
                        {customLists.map((list) => {
                          const inList = Boolean(entry && list.itemIds.includes(entry.id));
                          return (
                            <button
                              key={list.id}
                              type="button"
                              className="chip"
                              aria-pressed={inList}
                              onClick={() => onToggleItemInList(list.id, current)}
                            >
                              <span>{list.emoji}</span>
                              <span>{list.name}</span>
                              {inList && <Check size={12} />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {customLists.length === 0 && (
                      <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {tr('Lege unter „Meine Liste → + Neue Liste“ eigene thematische Sammlungen an.', 'Create your own themed collections under “My list → + New list”.')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          </div>
        </>
      )}
    </dialog>
  );
}
