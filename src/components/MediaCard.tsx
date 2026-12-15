import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Clock, Eye, Play, Plus } from 'lucide-react';
import type { MediaItem, RatingSource, WatchlistEntry } from '../types/media';
import { formatCountdown, getMediaTypeLabel, getWatchStatusLabel } from '../utils/formatters';
import { getUiLanguage, tr } from '../utils/i18n';
import { resolveCardRating } from '../utils/ratingsHelper';
import { computeWatchTimeSummary, formatDurationGerman } from '../utils/watchTime';

interface MediaCardProps {
  item: MediaItem;
  entry?: WatchlistEntry;
  mySubscriptions: string[];
  preferredRatingSource?: RatingSource;
  reason?: string;
  rankNumber?: number;
  onMoveRank?: (delta: -1 | 1) => void;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
  onIncrementEpisode?: (entryId: string) => void;
  onRequestPoster?: (entryId: string) => void;
  onBrokenPoster?: (entryId: string) => void;
}

export const MediaCard = memo(function MediaCard({
  item,
  entry,
  mySubscriptions,
  preferredRatingSource = 'auto',
  reason,
  rankNumber,
  onMoveRank,
  onOpenDetail,
  onQuickAdd,
  onToggleWatched,
  onIncrementEpisode,
  onRequestPoster,
  onBrokenPoster,
}: MediaCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    setImgLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [item.posterUrl]);

  // Prioritize poster loading as soon as a posterless card scrolls near the viewport
  useEffect(() => {
    if (!entry || item.posterUrl || !onRequestPoster) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      onRequestPoster(entry.id);
      return;
    }
    const observer = new IntersectionObserver(
      (obsEntries) => {
        if (obsEntries.some((e) => e.isIntersecting)) {
          onRequestPoster(entry.id);
          observer.disconnect();
        }
      },
      { rootMargin: '320px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [entry, item.posterUrl, onRequestPoster]);

  const isWatched = entry?.watchStatus === 'watched';
  const isInLibrary = Boolean(entry);
  const hasTrailer = Boolean(item.trailerYoutubeId || item.trailerUrl);
  const countdown =
    item.nextEpisode?.airingAt
      ? formatCountdown(item.nextEpisode.airingAt)
      : item.statusTag === 'upcoming'
        ? formatCountdown(item.releaseDate)
        : null;

  const resolvedRating = resolveCardRating(item, entry, preferredRatingSource);

  const watchTime = useMemo(() => {
    if (item.mediaType === 'movie' && entry?.mediaType === 'movie') return null;
    const effectiveMedia: MediaItem = entry
      ? {
          ...entry,
          episodes: Math.max(entry.episodes ?? 0, item.episodes ?? 0) || undefined,
          seasons: Math.max(entry.seasons ?? 0, item.seasons ?? 0) || undefined,
          seasonEpisodes:
            (item.seasonEpisodes?.length ?? 0) > (entry.seasonEpisodes?.length ?? 0)
              ? item.seasonEpisodes
              : entry.seasonEpisodes,
          runtimeMinutes: entry.runtimeMinutes || item.runtimeMinutes,
        }
      : item;
    return effectiveMedia.mediaType !== 'movie'
      ? computeWatchTimeSummary(effectiveMedia, entry)
      : null;
  }, [item, entry]);

  const visibleProviders = useMemo(() => {
    if (item.providers.length <= 1) return item.providers;
    return [...item.providers]
      .sort((a, b) => {
        const rank = (p: typeof a) => {
          if (p.accessType === 'free' || p.accessType === 'ads') return 0;
          if (p.accessType === 'flatrate' && mySubscriptions.includes(p.id)) return 1;
          if (p.accessType === 'flatrate') return 2;
          if (p.accessType === 'cinema') return 3;
          return 4;
        };
        return rank(a) - rank(b);
      })
      .slice(0, 3);
  }, [item.providers, mySubscriptions]);

  return (
    <article ref={cardRef} className="media-card">
      <div className="media-card__poster-wrap">
        {item.posterUrl && !imgFailed ? (
          <img
            ref={imgRef}
            src={item.posterUrl}
            alt={tr(`Poster von ${item.title}`, `Poster of ${item.title}`)}
            className={`media-card__poster${imgLoaded ? ' media-card__poster--loaded' : ''}`}
            loading="lazy"
            decoding="async"
            width={300}
            height={450}
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgFailed(true);
              if (entry && onBrokenPoster) {
                onBrokenPoster(entry.id);
              }
            }}
          />
        ) : (
          <div className="media-card__poster-fallback" aria-hidden="true">
            <strong>{item.title}</strong>
            <span>{item.year || getMediaTypeLabel(item.mediaType, getUiLanguage())}</span>
          </div>
        )}

        <div className="media-card__badges-top">
          <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
            {rankNumber !== undefined && (
              <span className="rank-badge">#{rankNumber}</span>
            )}
            <span className={`type-badge type-badge--${item.mediaType}`}>
              {getMediaTypeLabel(item.mediaType, getUiLanguage())}
            </span>
          </div>
          {resolvedRating && (
            <span
              className={`score-pill score-pill--${resolvedRating.source}`}
              title={resolvedRating.tooltip}
            >
              <span className="score-pill__src">{resolvedRating.shortLabel}</span>
              <span>{resolvedRating.displayValue}</span>
            </span>
          )}
        </div>

        <div className="media-card__overlay-actions">
          {hasTrailer ? (
            <button
              type="button"
              className="card-fab"
              onClick={() => onOpenDetail(item, true)}
              aria-label={tr(`Trailer für ${item.title} abspielen`, `Play trailer for ${item.title}`)}
              title={tr('Trailer-Preview starten', 'Start trailer preview')}
            >
              <Play size={12} fill="currentColor" />
              Trailer
            </button>
          ) : (
            <span />
          )}

          <div style={{ display: 'flex', gap: '0.32rem' }}>
            {!isInLibrary ? (
              <button
                type="button"
                className="card-fab"
                onClick={() => onQuickAdd(item)}
                aria-label={tr(`${item.title} zur Watchlist hinzufügen`, `Add ${item.title} to watchlist`)}
                title={tr('Auf Watchlist', 'Add to watchlist')}
              >
                <Plus size={13} />
              </button>
            ) : null}

            <button
              type="button"
              className={`card-fab ${isWatched ? 'card-fab--active' : ''}`}
              onClick={() => onToggleWatched(item)}
              aria-label={
                isWatched
                  ? tr(`${item.title} als ungesehen markieren`, `Mark ${item.title} as unwatched`)
                  : tr(`${item.title} als gesehen markieren`, `Mark ${item.title} as watched`)
              }
              title={isWatched ? tr('Als gesehen markiert', 'Marked as watched') : tr('Als gesehen markieren', 'Mark as watched')}
            >
              {isWatched ? <Check size={13} strokeWidth={2.8} /> : <Eye size={13} />}
            </button>
          </div>
        </div>
      </div>

      <div className="media-card__body">
        <h3 className="media-card__title">
          <button
            type="button"
            className="card-primary-trigger"
            onClick={() => onOpenDetail(item, false)}
          >
            {item.title}
          </button>
        </h3>

        <div className="media-card__meta">
          {item.year && <span>{item.year}</span>}
          {entry && (
            <>
              <span>·</span>
              <span style={{ color: isWatched ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: 600 }}>
                {getWatchStatusLabel(entry.watchStatus, getUiLanguage())}
              </span>
            </>
          )}
          {entry?.syncedFromLetterboxd && (
            <span title={tr('Mit Letterboxd synchronisiert', 'Synced with Letterboxd')} style={{ color: '#00e054', fontWeight: 700 }}>
              LB
            </span>
          )}
          {entry?.syncedFromAniList && (
            <span title={tr('Mit AniList synchronisiert', 'Synced with AniList')} style={{ color: '#a78bfa', fontWeight: 700 }}>
              AL
            </span>
          )}
          {onMoveRank && (
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.2rem' }}>
              <button
                type="button"
                className="rank-move-btn"
                onClick={() => onMoveRank(-1)}
                title={tr('Nach oben', 'Move up')}
                aria-label={tr('In Liste nach oben verschieben', 'Move up in list')}
              >
                <ArrowUp size={11} />
              </button>
              <button
                type="button"
                className="rank-move-btn"
                onClick={() => onMoveRank(1)}
                title={tr('Nach unten', 'Move down')}
                aria-label={tr('In Liste nach unten verschieben', 'Move down in list')}
              >
                <ArrowDown size={11} />
              </button>
            </span>
          )}
        </div>

        {countdown && !countdown.isPast && (
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.71rem',
              color: 'var(--accent)',
              fontWeight: 600,
            }}
          >
            {item.nextEpisode ? `Ep. ${item.nextEpisode.episode} · ` : 'Release · '}
            {countdown.text}
          </div>
        )}

        {reason && <div className="media-card__reason">{reason}</div>}

        {entry &&
          entry.mediaType !== 'movie' &&
          watchTime &&
          (entry.watchStatus === 'watching' || watchTime.watchedTotalEpisodes > 0) && (
            <div className="ep-progress">
              <div className="ep-bar-wrap">
                <div className="ep-label-row">
                  <span className="ep-label">
                    {watchTime.watchedTotalEpisodes > 0 &&
                    watchTime.totalSeasons > 1 &&
                    entry.episodeNumberingMode !== 'absolute'
                      ? `S${watchTime.displaySeason}·${tr('F', 'E')}${watchTime.displayEpisodeInSeason}`
                      : `${tr('Folge', 'Episode')} ${watchTime.watchedTotalEpisodes}`}
                    {watchTime.totalEpisodes ? ` / ${watchTime.totalEpisodes}` : ''}
                  </span>
                  {watchTime.remainingMinutes !== null && !watchTime.isFinished ? (
                    <span className="ep-remaining" title={tr('Restzeit bis zum Finale', 'Time left until the finale')}>
                      {tr(
                        `noch ${formatDurationGerman(watchTime.remainingMinutes, true)}`,
                        `${formatDurationGerman(watchTime.remainingMinutes, true)} left`,
                      )}
                    </span>
                  ) : watchTime.isFinished ? (
                    <span className="ep-remaining ep-remaining--done">{tr('Fertig ✓', 'Done ✓')}</span>
                  ) : null}
                </div>
                <div className="ep-bar">
                  <div
                    className="ep-bar-fill"
                    style={{
                      width: `${
                        watchTime.totalEpisodes
                          ? watchTime.progressPercent
                          : Math.min(100, watchTime.watchedTotalEpisodes * 8)
                      }%`,
                    }}
                  />
                </div>
              </div>
              {onIncrementEpisode &&
                (!watchTime.totalEpisodes || watchTime.watchedTotalEpisodes < watchTime.totalEpisodes) && (
                  <button
                    type="button"
                    className="ep-plus-btn"
                    onClick={() => onIncrementEpisode(entry.id)}
                    aria-label={tr(`Nächste Folge von ${entry.title} als gesehen markieren`, `Mark next episode of ${entry.title} as watched`)}
                    title={tr('Nächste Folge gesehen (+1)', 'Watched next episode (+1)')}
                  >
                    +1
                  </button>
                )}
            </div>
          )}

        {item.mediaType !== 'movie' &&
          watchTime &&
          watchTime.totalMinutes !== null &&
          !(entry && (entry.watchStatus === 'watching' || watchTime.watchedTotalEpisodes > 0)) && (
            <div className="card-runtime-pill" title={tr('Gesamtdauer ab Staffel 1, Folge 1', 'Total runtime from season 1, episode 1')}>
              <Clock size={11} />
              <span>{formatDurationGerman(watchTime.totalMinutes, true)} {tr('gesamt', 'total')}</span>
              {watchTime.totalEpisodes ? <span>· {watchTime.totalEpisodes} Ep.</span> : null}
            </div>
          )}

        {visibleProviders.length > 0 && (
          <div className="provider-row" aria-label={tr('Streaming-Anbieter', 'Streaming providers')}>
            {visibleProviders.map((provider) => {
              const isFree = provider.accessType === 'free' || provider.accessType === 'ads';
              const isOwned =
                provider.accessType === 'flatrate' && mySubscriptions.includes(provider.id);
              return (
                <span
                  key={`${provider.id}-${provider.accessType}`}
                  className={`provider-chip ${
                    isFree ? 'provider-chip--free' : isOwned ? 'provider-chip--owned' : ''
                  }`}
                  title={`${provider.name}${
                    provider.accessType === 'free'
                      ? tr(' (Kostenlos / Mediathek)', ' (Free / broadcaster library)')
                      : provider.accessType === 'ads'
                        ? tr(' (Kostenlos mit Werbung)', ' (Free with ads)')
                        : isOwned
                          ? tr(' (In deinem Abo)', ' (In your subscription)')
                          : ''
                  }`}
                >
                  <span className="provider-dot" style={{ background: provider.color }} />
                  {provider.shortLabel}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
});
