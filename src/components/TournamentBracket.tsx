import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Dices, Play, RotateCcw, Trophy, Tv } from 'lucide-react';
import type { AppSettings, MediaItem, WatchlistEntry } from '../types/media';
import { getMediaTypeLabel } from '../utils/formatters';
import { tx } from '../utils/i18n';
import { resolveCardRating } from '../utils/ratingsHelper';

interface TournamentBracketProps {
  pool: MediaItem[];
  entryMap: Map<string, WatchlistEntry>;
  settings: AppSettings;
  bracketSeed: number;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onMarkWatching: (item: MediaItem) => void;
  onQuickAdd: (item: MediaItem) => void;
  onRestartSeed: () => void;
}

function getRoundName(matchCount: number, en: boolean): string {
  if (matchCount >= 8) return en ? 'Round of 16' : 'Achtelfinale';
  if (matchCount === 4) return en ? 'Quarter-final' : 'Viertelfinale';
  if (matchCount === 2) return en ? 'Semi-final' : 'Halbfinale';
  return en ? 'Final' : 'Finale';
}

function buildMatches(items: MediaItem[]): [MediaItem, MediaItem][] {
  const pairs: [MediaItem, MediaItem][] = [];
  for (let i = 0; i + 1 < items.length; i += 2) {
    pairs.push([items[i], items[i + 1]]);
  }
  return pairs;
}

export function TournamentBracket({
  pool,
  entryMap,
  settings,
  bracketSeed,
  onOpenDetail,
  onMarkWatching,
  onQuickAdd,
  onRestartSeed,
}: TournamentBracketProps) {
  const [requestedSize, setRequestedSize] = useState<8 | 16>(8);

  const effectiveSize = useMemo(() => {
    if (pool.length >= 16 && requestedSize === 16) return 16;
    if (pool.length >= 8) return 8;
    if (pool.length >= 4) return 4;
    if (pool.length >= 2) return 2;
    return 0;
  }, [pool.length, requestedSize]);

  const initialContenders = useMemo(() => {
    if (effectiveSize < 2) return [];
    return [...pool].sort(() => Math.random() - 0.5).slice(0, effectiveSize);
    // Re-roll whenever bracketSeed or effectiveSize changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bracketSeed, effectiveSize, pool.length]);

  const [matches, setMatches] = useState<[MediaItem, MediaItem][]>(() => buildMatches(initialContenders));
  const [matchIndex, setMatchIndex] = useState(0);
  const [roundWinners, setRoundWinners] = useState<MediaItem[]>([]);
  const [champion, setChampion] = useState<MediaItem | null>(null);

  useEffect(() => {
    setMatches(buildMatches(initialContenders));
    setMatchIndex(0);
    setRoundWinners([]);
    setChampion(null);
  }, [initialContenders]);

  const t = (de: string, en: string) => tx(settings.language, de, en);

  if (effectiveSize < 2) {
    return (
      <div className="empty-state" style={{ marginTop: '1rem' }}>
        <h3>{t('Mindestens 2 Titel fürs Turnier nötig', 'The tournament needs at least 2 titles')}</h3>
        <p>
          {t(
            'Lockere einen Filter oder stelle die Quelle auf „Neue Entdeckungen“, um das KO-Turnier zu starten.',
            'Loosen a filter or switch the source to “New Discoveries” to start the knockout tournament.',
          )}
        </p>
      </div>
    );
  }

  const handleChooseWinner = (chosen: MediaItem) => {
    const nextWinners = [...roundWinners, chosen];
    if (matchIndex + 1 < matches.length) {
      setRoundWinners(nextWinners);
      setMatchIndex(matchIndex + 1);
      return;
    }

    // Round finished
    if (nextWinners.length === 1) {
      setChampion(nextWinners[0]);
      return;
    }

    setMatches(buildMatches(nextWinners));
    setRoundWinners([]);
    setMatchIndex(0);
  };

  if (champion) {
    const champEntry = entryMap.get(champion.id);
    const champRating = resolveCardRating(champion, champEntry, settings.preferredRatingSource);
    return (
      <div className="pick-winner-card" style={{ marginTop: '1rem' }}>
        {champion.posterUrl && (
          <img
            src={champion.posterUrl}
            alt={t(`Poster von ${champion.title}`, `Poster of ${champion.title}`)}
            className="pick-winner-card__poster"
          />
        )}
        <div className="pick-winner-card__body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
            <span className="hero-eyebrow" style={{ marginBottom: 0 }}>
              <Trophy size={13} /> {t('Turnier-Sieger', 'Tournament winner')}
            </span>
            <span className={`type-badge type-badge--${champion.mediaType}`}>
              {getMediaTypeLabel(champion.mediaType, settings.language)}
            </span>
            {champRating && (
              <span className={`score-pill score-pill--${champRating.source}`}>
                <span className="score-pill__src">{champRating.shortLabel}</span>
                <span>{champRating.displayValue}</span>
              </span>
            )}
          </div>

          <h2 className="pick-winner-card__title">
            {champion.title} {champion.year ? <span>({champion.year})</span> : null}
          </h2>

          <p className="pick-winner-card__summary">
            {champion.summaryDe ||
              champion.overview ||
              t('Dein Turnier-Champion steht fest — bereit für den Filmabend!', 'Your champion is decided — ready for movie night!')}
          </p>

          <div className="pick-winner-card__actions">
            {(champion.trailerYoutubeId || champion.trailerUrl) && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onOpenDetail(champion, true)}
              >
                <Play size={15} fill="currentColor" /> {t('Trailer ansehen', 'Watch trailer')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onMarkWatching(champion);
                onOpenDetail(champion, false);
              }}
            >
              <Check size={15} /> {t('Perfekt! Jetzt schauen', 'Perfect! Watch now')}
            </button>
            <button type="button" className="btn" onClick={onRestartSeed}>
              <Dices size={15} /> {t('Neues Turnier starten', 'Start a new tournament')}
            </button>
            {!champEntry && (
              <button type="button" className="btn" onClick={() => onQuickAdd(champion)}>
                {t('Auf Watchlist', 'Add to watchlist')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentPair = matches[matchIndex];
  if (!currentPair) return null;

  const roundName = getRoundName(matches.length, settings.language === 'en');

  return (
    <div className="tournament-wrap">
      <div className="tournament-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span className="hero-eyebrow" style={{ marginBottom: 0 }}>
            <Trophy size={13} /> {roundName} · {t('Duell', 'Duel')} {matchIndex + 1} {t('von', 'of')} {matches.length}
          </span>
          <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
            <button
              type="button"
              className="chip"
              aria-pressed={requestedSize === 8}
              onClick={() => setRequestedSize(8)}
            >
              {t('8er-Turnier', 'Top 8')}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={requestedSize === 16}
              disabled={pool.length < 16}
              onClick={() => setRequestedSize(16)}
              title={pool.length < 16 ? t('Mindestens 16 passende Titel nötig', 'Needs at least 16 matching titles') : t('16er-Turnier starten', 'Start a top-16 tournament')}
            >
              {t('16er-Turnier', 'Top 16')}
            </button>
          </div>
        </div>

        <button type="button" className="btn btn--sm" onClick={onRestartSeed}>
          <RotateCcw size={13} /> {t('Neu auslosen', 'Redraw')}
        </button>
      </div>

      <div className="duel-arena">
        {currentPair.map((contender, idx) => {
          const entry = entryMap.get(contender.id);
          const rating = resolveCardRating(contender, entry, settings.preferredRatingSource);
          const hasTrailer = Boolean(contender.trailerYoutubeId || contender.trailerUrl);
          return (
            <div key={contender.id} className="duel-slot-wrap">
              <article className="duel-card">
                <div className="duel-card__media">
                  {contender.posterUrl ? (
                    <img src={contender.posterUrl} alt={contender.title} className="duel-card__poster" />
                  ) : (
                    <div className="duel-card__poster duel-card__poster--fallback">{contender.title}</div>
                  )}
                  <div className="media-card__badges-top">
                    <span className={`type-badge type-badge--${contender.mediaType}`}>
                      {getMediaTypeLabel(contender.mediaType, settings.language)}
                    </span>
                    {rating && (
                      <span className={`score-pill score-pill--${rating.source}`}>
                        <span className="score-pill__src">{rating.shortLabel}</span>
                        <span>{rating.displayValue}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="duel-card__body">
                  <h3>
                    {contender.title}{' '}
                    {contender.year ? <span className="duel-year">({contender.year})</span> : null}
                  </h3>

                  <div className="duel-meta">
                    {contender.runtimeMinutes && (
                      <span>
                        <Clock size={13} /> {contender.runtimeMinutes} {t('Min.', 'min')}
                      </span>
                    )}
                    {contender.episodes && (
                      <span>
                        <Tv size={13} /> {contender.episodes} {t('Folgen', 'episodes')}
                      </span>
                    )}
                    {contender.genres.slice(0, 2).map((g) => (
                      <span key={g} className="genre-pill">
                        {g}
                      </span>
                    ))}
                  </div>

                  <p className="duel-summary">
                    {contender.summaryDe ||
                      contender.overview ||
                      t('Klicke auf Details für Summary, Bewertungen & Streaming-Anbieter.', 'Open details for summary, ratings and streaming providers.')}
                  </p>

                  <div className="duel-actions">
                    <button
                      type="button"
                      className="btn btn--primary"
                      style={{ flex: 1 }}
                      onClick={() => handleChooseWinner(contender)}
                    >
                      {t('Diesen wählen', 'Pick this')} →
                    </button>
                    {hasTrailer && (
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => onOpenDetail(contender, true)}
                      >
                        <Play size={13} fill="currentColor" /> Trailer
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => onOpenDetail(contender, false)}
                    >
                      Details
                    </button>
                  </div>
                </div>
              </article>

              {idx === 0 && (
                <div className="duel-vs-badge" aria-hidden="true">
                  VS
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
