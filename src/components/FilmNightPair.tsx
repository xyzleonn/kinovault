import { ArrowRight, Check, LockKeyhole, RotateCcw, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AppSettings, MediaItem, WatchlistEntry } from '../types/media';
import { MEDIA_TYPE_LABELS } from '../utils/formatters';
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

function chooseCandidates(pool: MediaItem[], seed: number): MediaItem[] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(12, Math.max(4, seed > 0 ? 12 : pool.length)));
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

  useEffect(() => {
    if (seed <= 0) return;
    setCandidates(chooseCandidates(pool, seed));
    setPhase('player-one');
    setSelectedIds([]);
    setPlayerOneIds([]);
    setPlayerTwoIds([]);
  }, [pool, seed]);

  const sharedPicks = useMemo(
    () => candidates.filter((item) => playerOneIds.includes(item.id) && playerTwoIds.includes(item.id)),
    [candidates, playerOneIds, playerTwoIds],
  );

  if (candidates.length === 0) {
    return (
      <div className="film-night-card">
        <Users size={24} color="var(--accent)" />
        <h2>Keine Titel für den Filmabend</h2>
        <p>
          Füge zuerst Titel zur Watchlist hinzu oder wechsle oben die Quelle zu „Neue Entdeckungen“.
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
      <div className="film-night-card film-night-card--handoff">
        <LockKeyhole size={24} color="var(--accent)" />
        <h2>Jetzt ist die andere Person dran</h2>
        <p>
          Die erste Auswahl bleibt verborgen. Übergib das Gerät, ohne zurückzuscrollen, und lass die
          zweite Person ihre Favoriten markieren.
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setPhase('player-two')}>
          Auswahl starten <ArrowRight size={16} />
        </button>
      </div>
    );
  }

  if (phase === 'results') {
    if (sharedPicks.length < 2) {
      return (
        <div className="film-night-card">
          <Users size={24} color="var(--accent)" />
          <h2>{sharedPicks.length === 1 ? 'Ein gemeinsamer Treffer' : 'Noch kein gemeinsamer Treffer'}</h2>
          <p>
            Für ein Duell braucht ihr mindestens zwei gemeinsame Titel. Startet einfach eine neue Runde
            mit denselben Filtern.
          </p>
          {sharedPicks[0] && (
            <button type="button" className="btn btn--primary" onClick={() => onOpenDetail(sharedPicks[0])}>
              {sharedPicks[0].title
                ? `„${sharedPicks[0].title}“ ansehen`
                : 'Gemeinsamen Treffer ansehen'}
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="film-night-results">
        <div className="film-night-card film-night-card--compact">
          <Check size={22} color="var(--accent)" />
          <div>
            <h2>Gemeinsame Auswahl steht</h2>
            <p>{sharedPicks.length} Titel von beiden ausgewählt — daraus wird jetzt das Duell.</p>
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
          onRestartSeed={() => {
            setCandidates(chooseCandidates(pool, seed + 1));
            setPhase('player-one');
            setSelectedIds([]);
            setPlayerOneIds([]);
            setPlayerTwoIds([]);
          }}
        />
      </div>
    );
  }

  const playerNumber = phase === 'player-one' ? 1 : 2;
  const selectionDone = selectedIds.length > 0;

  return (
    <div className="film-night-card">
      <div className="film-night-card__header">
        <div>
          <span className="hero-eyebrow">
            <Users size={13} /> Filmabend für zwei
          </span>
          <h2>Person {playerNumber}: Was würdest du schauen?</h2>
          <p>
            Markiere heimlich deine Favoriten. Die Auswahl der anderen Person bleibt bis zum Ergebnis
            verborgen.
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
                  {MEDIA_TYPE_LABELS[item.mediaType]}
                  {item.year ? ` · ${item.year}` : ''}
                </small>
              </span>
              {selected && <Check size={18} className="film-night-option__check" />}
            </button>
          );
        })}
      </div>

      <div className="film-night-card__footer">
        <span>{selectionDone ? `${selectedIds.length} ausgewählt` : 'Wähle mindestens einen Titel'}</span>
        <button
          type="button"
          className="btn btn--primary"
          disabled={!selectionDone}
          onClick={phase === 'player-one' ? finishPlayerOne : finishPlayerTwo}
        >
          {phase === 'player-one' ? 'Auswahl speichern' : 'Gemeinsame Auswahl prüfen'}
          <ArrowRight size={16} />
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => {
            setCandidates(chooseCandidates(pool, seed + Date.now()));
            setSelectedIds([]);
          }}
        >
          <RotateCcw size={14} /> Andere Titel
        </button>
      </div>
    </div>
  );
}
