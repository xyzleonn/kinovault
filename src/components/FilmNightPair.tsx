import { ArrowRight, Check, LockKeyhole, RotateCcw, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppSettings, MediaItem, WatchlistEntry } from '../types/media';
import { getMediaTypeLabel } from '../utils/formatters';
import { tx } from '../utils/i18n';
import { TournamentBracket } from './TournamentBracket';

interface FilmNightPairProps {
  pool: MediaItem[];
  entryMap: Map<string, WatchlistEntry>;
  settings: AppSettings;
  seed: number;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onMarkWatching: (item: MediaItem) => void;
}

type Phase = 'player-one' | 'handoff' | 'player-two' | 'results';

const MAX_CANDIDATES = 12;

function chooseCandidates(pool: MediaItem[]): MediaItem[] {
  return [...pool].sort(() => Math.random() - 0.5).slice(0, MAX_CANDIDATES);
}

export function FilmNightPair({
  pool,
  entryMap,
  settings,
  seed,
  onOpenDetail,
  onQuickAdd,
  onMarkWatching,
}: FilmNightPairProps) {
  const [candidates, setCandidates] = useState<MediaItem[]>([]);
  const [phase, setPhase] = useState<Phase>('player-one');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [playerOneIds, setPlayerOneIds] = useState<string[]>([]);
  const [playerTwoIds, setPlayerTwoIds] = useState<string[]>([]);

  const t = (de: string, en: string) => tx(settings.language, de, en);

  const restart = () => {
    setCandidates(chooseCandidates(pool));
    setPhase('player-one');
    setSelectedIds([]);
    setPlayerOneIds([]);
    setPlayerTwoIds([]);
  };

  // Neu auslosen bei neuem Seed; bei geänderten Filtern nur, solange noch niemand gewählt hat.
  // Datenupdates (Merken, Poster, Feed) dürfen eine laufende Runde nicht zurücksetzen.
  const dealtSeedRef = useRef(0);
  useEffect(() => {
    if (seed <= 0) return;
    const poolIds = new Set(pool.map((item) => item.id));
    const stale =
      phase === 'player-one' &&
      selectedIds.length === 0 &&
      (candidates.length === 0 ? pool.length > 0 : candidates.some((c) => !poolIds.has(c.id)));
    if (dealtSeedRef.current === seed && !stale) return;
    dealtSeedRef.current = seed;
    restart();
  }, [pool, seed, phase, selectedIds, candidates]);

  const cardRef = useRef<HTMLDivElement>(null);
  const previousPhaseRef = useRef<Phase>('player-one');
  // Beim Personenwechsel an den Anfang und Tastaturfokus mitnehmen
  useEffect(() => {
    if (previousPhaseRef.current === phase) return;
    previousPhaseRef.current = phase;
    cardRef.current?.focus({ preventScroll: true });
    cardRef.current?.scrollIntoView({ block: 'start' });
  }, [phase]);

  const sharedPicks = useMemo(
    () => candidates.filter((item) => playerOneIds.includes(item.id) && playerTwoIds.includes(item.id)),
    [candidates, playerOneIds, playerTwoIds],
  );

  if (candidates.length === 0) {
    return (
      <div className="film-night-card">
        <Users size={24} color="var(--accent)" />
        <h2>{t('Keine Titel für den Filmabend', 'No titles for movie night')}</h2>
        <p>
          {t(
            'Füge zuerst Titel zur Watchlist hinzu oder wechsle oben die Quelle zu „Neue Entdeckungen“.',
            'Add titles to your watchlist first, or switch the source above to “New Discoveries”.',
          )}
        </p>
      </div>
    );
  }

  const toggleSelection = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const finishPlayerOne = () => {
    if (selectedIds.length === 0) return;
    setPlayerOneIds(selectedIds);
    setSelectedIds([]);
    setPhase('handoff');
  };

  const finishPlayerTwo = () => {
    if (selectedIds.length === 0) return;
    setPlayerTwoIds(selectedIds);
    setSelectedIds([]);
    setPhase('results');
  };

  if (phase === 'handoff') {
    return (
      <div ref={cardRef} tabIndex={-1} className="film-night-card film-night-card--handoff">
        <LockKeyhole size={24} color="var(--accent)" />
        <h2>{t('Jetzt ist die andere Person dran', 'Now it is the other person’s turn')}</h2>
        <p>
          {t(
            'Die erste Auswahl bleibt verborgen. Übergib das Gerät, ohne zurückzuscrollen, und lass die zweite Person ihre Favoriten markieren.',
            'The first picks stay hidden. Hand over the device without scrolling back and let the second person mark their favourites.',
          )}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setPhase('player-two')}>
          {t('Auswahl starten', 'Start picking')} <ArrowRight size={16} />
        </button>
      </div>
    );
  }

  if (phase === 'results') {
    if (sharedPicks.length < 2) {
      return (
        <div ref={cardRef} tabIndex={-1} className="film-night-card">
          <Users size={24} color="var(--accent)" />
          <h2>{sharedPicks.length === 1
              ? t('Ein gemeinsamer Treffer', 'One shared pick')
              : t('Noch kein gemeinsamer Treffer', 'No shared pick yet')}</h2>
          <p>
            {t(
              'Für ein Duell braucht ihr mindestens zwei gemeinsame Titel. Startet eine neue Runde mit denselben Filtern.',
              'A duel needs at least two shared titles. Start a new round with the same filters.',
            )}
          </p>
          {sharedPicks[0] && (
            <button type="button" className="btn btn--primary" onClick={() => onOpenDetail(sharedPicks[0])}>
              {t(`„${sharedPicks[0].title}“ ansehen`, `View “${sharedPicks[0].title}”`)}
            </button>
          )}
          <button type="button" className="btn" onClick={restart}>
            <RotateCcw size={14} /> {t('Neue Runde', 'New round')}
          </button>
        </div>
      );
    }

    return (
      <div ref={cardRef} tabIndex={-1} className="film-night-results">
        <div className="film-night-card film-night-card--compact">
          <Check size={22} color="var(--accent)" />
          <div>
            <h2>{t('Gemeinsame Auswahl steht', 'Your shared picks are in')}</h2>
            <p>
              {t(
                `${sharedPicks.length} Titel von beiden ausgewählt — daraus wird jetzt das Duell.`,
                `${sharedPicks.length} titles picked by both — now they go head to head.`,
              )}
            </p>
          </div>
        </div>
        <TournamentBracket
          pool={sharedPicks}
          entryMap={entryMap}
          settings={settings}
          bracketSeed={seed + sharedPicks.length}
          onOpenDetail={onOpenDetail}
          onMarkWatching={onMarkWatching}
          onQuickAdd={onQuickAdd}
          onRestartSeed={restart}
        />
      </div>
    );
  }

  const playerNumber = phase === 'player-one' ? 1 : 2;
  const selectionDone = selectedIds.length > 0;

  return (
    <div ref={cardRef} tabIndex={-1} className="film-night-card">
      <div className="film-night-card__header">
        <div>
          <span className="hero-eyebrow">
            <Users size={13} /> {t('Filmabend für zwei', 'Movie night for two')}
          </span>
          <h2>
            Person {playerNumber}: {t('Was würdest du schauen?', 'What would you watch?')}
          </h2>
          <p>
            {t(
              'Markiere heimlich deine Favoriten. Die Auswahl der anderen Person bleibt bis zum Ergebnis verborgen.',
              'Secretly mark your favourites. The other person’s picks stay hidden until the result.',
            )}
          </p>
        </div>
        <span className="film-night-step">{playerNumber} / 2</span>
      </div>

      <div className="film-night-grid">
        {candidates.map((item) => {
          const selected = selectedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`film-night-option ${selected ? 'film-night-option--selected' : ''}`}
              aria-pressed={selected}
              onClick={() => toggleSelection(item.id)}
            >
              {item.posterUrl ? (
                <img src={item.posterUrl} alt="" className="film-night-option__poster" />
              ) : (
                <div className="film-night-option__poster film-night-option__poster--fallback">
                  {item.title}
                </div>
              )}
              <span className="film-night-option__body">
                <strong>{item.title}</strong>
                <small>
                  {getMediaTypeLabel(item.mediaType, settings.language)}
                  {item.year ? ` · ${item.year}` : ''}
                </small>
              </span>
              {selected && <Check size={18} className="film-night-option__check" />}
            </button>
          );
        })}
      </div>

      <div className="film-night-card__footer">
        <span>{selectionDone
            ? t(`${selectedIds.length} ausgewählt`, `${selectedIds.length} selected`)
            : t('Wähle mindestens einen Titel', 'Pick at least one title')}</span>
        <button
          type="button"
          className="btn btn--primary"
          disabled={!selectionDone}
          onClick={phase === 'player-one' ? finishPlayerOne : finishPlayerTwo}
        >
          {phase === 'player-one'
            ? t('Auswahl speichern', 'Save picks')
            : t('Gemeinsame Auswahl prüfen', 'Compare picks')}
          <ArrowRight size={16} />
        </button>
        {pool.length > MAX_CANDIDATES && (
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => {
              setCandidates(chooseCandidates(pool));
              setSelectedIds([]);
            }}
          >
            <RotateCcw size={14} /> {t('Andere Titel', 'Other titles')}
          </button>
        )}
      </div>
    </div>
  );
}
