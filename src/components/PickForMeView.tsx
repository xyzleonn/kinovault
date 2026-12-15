import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Dices,
  Film,
  Play,
  RotateCcw,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppSettings, MediaItem, MediaType, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { getMediaTypeLabel } from '../utils/formatters';
import { getSortScore, resolveCardRating } from '../utils/ratingsHelper';
import { extractLibraryGenres } from '../utils/filterSort';
import { dedupeMediaList, findMatchingEntry } from '../utils/dedupe';
import { tx } from '../utils/i18n';
import { TournamentBracket } from './TournamentBracket';
import { FilmNightPair } from './FilmNightPair';

interface PickForMeViewProps {
  entries: WatchlistEntry[];
  liveDiscoverPool: MediaItem[];
  settings: AppSettings;
  quickRollSignal?: number;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onMarkWatching: (item: MediaItem) => void;
}

type PoolSource = 'watchlist' | 'all_library' | 'discover';
type LengthFilter = 'any' | 'short' | 'standard' | 'epic';
type EraFilter = 'any' | 'new' | '2000s' | 'classic';
type VibeFilter = 'any' | 'thrilling' | 'cozy' | 'mindbending' | 'emotional' | 'action' | 'funny' | 'spooky';
type PickMode = 'single' | 'triple' | 'tournament' | 'pair';

const VIBE_GENRES: Record<Exclude<VibeFilter, 'any'>, { label: string; labelEn: string; genres: string[] }> = {
  thrilling: { label: 'Spannend', labelEn: 'Suspenseful', genres: ['Thriller', 'Mystery', 'Krimi', 'Crime'] },
  cozy: { label: 'Gemütlich', labelEn: 'Cozy', genres: ['Komödie', 'Comedy', 'Animation', 'Familie', 'Family', 'Romantik', 'Romance', 'Fantasy'] },
  mindbending: { label: 'Mind-Bending', labelEn: 'Mind-Bending', genres: ['Sci-Fi', 'Science Fiction', 'Sci-Fi & Fantasy', 'Mystery', 'Thriller'] },
  emotional: { label: 'Emotional', labelEn: 'Emotional', genres: ['Drama', 'Romantik', 'Romance', 'Geschichte'] },
  action: { label: 'Action', labelEn: 'Action', genres: ['Action', 'Abenteuer', 'Adventure', 'Action & Abenteuer'] },
  funny: { label: 'Lustig', labelEn: 'Funny', genres: ['Komödie', 'Comedy'] },
  spooky: { label: 'Grusel', labelEn: 'Spooky', genres: ['Horror', 'Supernatural', 'Dark Fantasy', 'Thriller'] },
};

const FRAME_WIDTH_PX = 136;
const FRAME_GAP_PX = 12;
const FRAME_STEP_PX = FRAME_WIDTH_PX + FRAME_GAP_PX; // 148px exact pitch
const TOTAL_FRAMES = 64;
const TARGET_INDEX = 50; // 50 cards spin past, 13 cards cleanly trail on the right

// Phase durations (ms) for CS2-style suspense spin + bounce into selection
const SPIN_DECEL_MS = 5350;
const SPIN_HOLD_MS = 190;
const SPIN_BOUNCE_MS = 620;
const SPIN_TOTAL_MS = SPIN_DECEL_MS + SPIN_HOLD_MS + SPIN_BOUNCE_MS;

function easeOutBack(t: number): number {
  const c1 = 2.05;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

type ReelPhase = 'idle' | 'spinning' | 'bouncing' | 'locked';

export function PickForMeView({
  entries,
  liveDiscoverPool,
  settings,
  quickRollSignal = 0,
  onOpenDetail,
  onQuickAdd,
  onMarkWatching,
}: PickForMeViewProps) {
  const [poolSource, setPoolSource] = useState<PoolSource>('watchlist');
  const [selectedTypes, setSelectedTypes] = useState<MediaType[]>(['movie', 'tv', 'anime']);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [vibe, setVibe] = useState<VibeFilter>('any');
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>('any');
  const [minRating10, setMinRating10] = useState<number>(0);
  const [era, setEra] = useState<EraFilter>('any');
  const [onlyMySubs, setOnlyMySubs] = useState(false);
  const [pickMode, setPickMode] = useState<PickMode>('single');
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [reelPhase, setReelPhase] = useState<ReelPhase>('idle');
  const [reelFrames, setReelFrames] = useState<MediaItem[]>([]);
  const [winner, setWinner] = useState<MediaItem | null>(null);
  const [triplePicks, setTriplePicks] = useState<MediaItem[]>([]);
  const [tournamentSeed, setTournamentSeed] = useState(0);
  const [pairSeed, setPairSeed] = useState(0);

  const rafRef = useRef<number | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const sprocketTopRef = useRef<HTMLDivElement | null>(null);
  const sprocketBottomRef = useRef<HTMLDivElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  const ensureAudioContext = () => {
    if (!soundEnabledRef.current) return null;
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const playTickSound = (pitchBoost = 0) => {
    if (!soundEnabledRef.current) return;
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 + pitchBoost * 180, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.028);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
    } catch {
      // Ignore audio errors
    }
  };

  const playLockSound = () => {
    if (!soundEnabledRef.current) return;
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 crisp lock chime
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + idx * 0.045;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.06, start);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {
      // Ignore audio errors
    }
  };

  const applyReelPosition = (offsetPx: number) => {
    const centerShift = FRAME_WIDTH_PX / 2;
    if (stripRef.current) {
      stripRef.current.style.transform = `translate3d(calc(50% - ${centerShift}px - ${offsetPx.toFixed(2)}px), 0, 0)`;
    }
    const bgPos = `${(-offsetPx).toFixed(1)}px 0px`;
    if (sprocketTopRef.current) sprocketTopRef.current.style.backgroundPosition = bgPos;
    if (sprocketBottomRef.current) sprocketBottomRef.current.style.backgroundPosition = bgPos;
  };

  const entryMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const genreChoices = useMemo(() => {
    const libGenres = extractLibraryGenres(entries, 12).map((g) => g.genre);
    const defaults = ['Sci-Fi', 'Thriller', 'Drama', 'Comedy', 'Action', 'Horror', 'Animation', 'Fantasy', 'Mystery', 'Romantik'];
    return Array.from(new Set([...libGenres, ...defaults])).slice(0, 14);
  }, [entries]);

  const basePool = useMemo(() => {
    if (poolSource === 'watchlist') {
      return entries.filter((e) => e.watchStatus === 'watchlist' || e.watchStatus === 'on_hold');
    }
    if (poolSource === 'all_library') {
      return entries;
    }
    // Discover: curated + live feeds that are NOT already watched
    return dedupeMediaList([...CURATED_CATALOG, ...liveDiscoverPool]).filter((item) => {
      const existing = findMatchingEntry(entries, item);
      return existing?.watchStatus !== 'watched';
    });
  }, [entries, liveDiscoverPool, poolSource]);

  const eligiblePool = useMemo(() => {
    return basePool.filter((item) => {
      if (excludedIds.includes(item.id)) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(item.mediaType)) return false;

      if (selectedGenres.length > 0) {
        const hit = item.genres.some((g) =>
          selectedGenres.some((sg) => sg.toLowerCase() === g.toLowerCase()),
        );
        if (!hit) return false;
      }

      if (vibe !== 'any') {
        const wanted = VIBE_GENRES[vibe].genres;
        const hit = item.genres.some((g) => wanted.some((w) => w.toLowerCase() === g.toLowerCase()));
        if (!hit) return false;
      }

      if (lengthFilter !== 'any') {
        const mins = item.runtimeMinutes;
        const eps = item.episodes;
        if (lengthFilter === 'short') {
          if (item.mediaType === 'movie' && mins && mins > 100) return false;
          if (item.mediaType !== 'movie' && eps && eps > 14) return false;
        } else if (lengthFilter === 'standard') {
          if (item.mediaType === 'movie' && mins && (mins < 85 || mins > 135)) return false;
        } else if (lengthFilter === 'epic') {
          if (item.mediaType === 'movie' && (!mins || mins < 130)) return false;
          if (item.mediaType !== 'movie' && (!eps || eps < 20)) return false;
        }
      }

      if (minRating10 > 0) {
        const entry = entryMap.get(item.id);
        const score = getSortScore(item, entry, settings.preferredRatingSource);
        if (score < minRating10) return false;
      }

      if (era !== 'any') {
        const yr = item.year ?? (item.releaseDate ? Number.parseInt(item.releaseDate.slice(0, 4), 10) : undefined);
        if (era === 'new' && (!yr || yr < 2020)) return false;
        if (era === '2000s' && (!yr || yr < 2000 || yr > 2019)) return false;
        if (era === 'classic' && (!yr || yr >= 2000)) return false;
      }

      if (onlyMySubs) {
        const hasSub = item.providers.some(
          (p) => p.accessType === 'flatrate' && settings.mySubscriptions.includes(p.id),
        );
        if (!hasSub) return false;
      }

      return true;
    });
  }, [
    basePool,
    excludedIds,
    selectedTypes,
    selectedGenres,
    vibe,
    lengthFilter,
    minRating10,
    era,
    onlyMySubs,
    entryMap,
    settings.preferredRatingSource,
    settings.mySubscriptions,
  ]);

  const toggleType = (t: MediaType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length === 1 ? prev : prev.filter((x) => x !== t);
      }
      return [...prev, t];
    });
  };

  const toggleGenre = (g: string) => {
    setSelectedGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const handleRollRef = useRef<(excludePreviousWinner?: boolean) => void>(() => {});
  const lastQuickRollRef = useRef(0);

  useEffect(() => {
    if (quickRollSignal <= 0 || quickRollSignal === lastQuickRollRef.current) return;
    lastQuickRollRef.current = quickRollSignal;
    const t = setTimeout(() => {
      handleRollRef.current(false);
    }, 100);
    return () => clearTimeout(t);
  }, [quickRollSignal]);

  const handleRoll = (excludePreviousWinner = false) => {
    const activePool =
      excludePreviousWinner && winner
        ? eligiblePool.filter((item) => item.id !== winner.id)
        : eligiblePool;

    if (excludePreviousWinner && winner) {
      setExcludedIds((prev) => (prev.includes(winner.id) ? prev : [...prev, winner.id]));
    }

    if (activePool.length === 0) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (pickMode === 'triple') {
      const shuffled = [...activePool].sort(() => Math.random() - 0.5).slice(0, 3);
      setWinner(null);
      setReelFrames([]);
      setReelPhase('idle');
      setTriplePicks(shuffled);
      return;
    }

    if (pickMode === 'pair') {
      setPairSeed((s) => s + 1);
      return;
    }

    if (pickMode === 'tournament') {
      setWinner(null);
      setReelFrames([]);
      setReelPhase('idle');
      setTriplePicks([]);
      setTournamentSeed((s) => s + 1);
      return;
    }

    ensureAudioContext();

    // Build 64-frame 35mm filmstrip with winning pick at TARGET_INDEX (50), avoiding adjacent duplicates
    const chosen = activePool[Math.floor(Math.random() * activePool.length)];
    const frames: MediaItem[] = [];
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      if (i === TARGET_INDEX) {
        frames.push(chosen);
      } else {
        let candidate = activePool[Math.floor(Math.random() * activePool.length)];
        if (activePool.length > 1) {
          const prev = frames[i - 1];
          let tries = 0;
          while (
            tries < 6 &&
            ((prev && candidate.id === prev.id) ||
              ((i === TARGET_INDEX - 1 || i === TARGET_INDEX + 1) && candidate.id === chosen.id))
          ) {
            candidate = activePool[Math.floor(Math.random() * activePool.length)];
            tries++;
          }
        }
        frames.push(candidate);
      }
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const exactTargetPx = TARGET_INDEX * FRAME_STEP_PX;

    setTriplePicks([]);
    setReelFrames(frames);
    setWinner(null);
    setSpinning(true);
    setReelPhase('spinning');

    if (prefersReduced) {
      requestAnimationFrame(() => {
        applyReelPosition(exactTargetPx);
        setSpinning(false);
        setReelPhase('locked');
        setWinner(chosen);
      });
      return;
    }

    // Classic CS2 edge-of-card suspense landing offset (±28px..54px inside the 136px card),
    // then elastic bounce dead-center into the selection frame!
    const side = Math.random() < 0.5 ? -1 : 1;
    const landingJitterPx = side * (28 + Math.random() * 26);
    const decelStopPx = exactTargetPx + landingJitterPx;

    let startTime: number | null = null;
    let lastTickedIndex = -1;
    let enteredBouncePhase = false;

    const tickFrame = (now: number) => {
      if (startTime === null) {
        startTime = now;
        applyReelPosition(0);
      }

      const elapsed = now - startTime;

      if (elapsed < SPIN_DECEL_MS) {
        // Phase 1: Long, steep CS2-style deceleration
        const progress = elapsed / SPIN_DECEL_MS;
        const eased = 1 - Math.pow(1 - progress, 4.4);
        const currentPx = decelStopPx * eased;
        applyReelPosition(currentPx);

        // Detect each card boundary crossing the center needle for tick audio & micro-flash
        const crossedIdx = Math.floor((currentPx + FRAME_WIDTH_PX / 2) / FRAME_STEP_PX);
        if (crossedIdx !== lastTickedIndex && crossedIdx >= 0) {
          lastTickedIndex = crossedIdx;
          playTickSound(1 - progress);
          if (needleRef.current) {
            needleRef.current.classList.remove('reel-needle--tick');
            // Force tiny pulse restart without layout thrashing
            void needleRef.current.offsetWidth;
            needleRef.current.classList.add('reel-needle--tick');
          }
        }

        rafRef.current = requestAnimationFrame(tickFrame);
        return;
      }

      if (elapsed < SPIN_DECEL_MS + SPIN_HOLD_MS) {
        // Phase 2: Brief suspenseful freeze right on the winning card edge
        applyReelPosition(decelStopPx);
        rafRef.current = requestAnimationFrame(tickFrame);
        return;
      }

      if (elapsed < SPIN_TOTAL_MS) {
        // Phase 3: Elastic bounce cleanly into exact center of the selection frame
        if (!enteredBouncePhase) {
          enteredBouncePhase = true;
          setReelPhase('bouncing');
        }
        const bounceProgress = (elapsed - SPIN_DECEL_MS - SPIN_HOLD_MS) / SPIN_BOUNCE_MS;
        const easedBounce = easeOutBack(Math.min(1, Math.max(0, bounceProgress)));
        const currentPx = decelStopPx + (exactTargetPx - decelStopPx) * easedBounce;
        applyReelPosition(currentPx);
        rafRef.current = requestAnimationFrame(tickFrame);
        return;
      }

      // Final exact lock-in (0.00px offset error)
      applyReelPosition(exactTargetPx);
      rafRef.current = null;
      setSpinning(false);
      setReelPhase('locked');
      setWinner(chosen);
      playLockSound();
    };

    // Wait one paint so the new 64-frame strip mounts before frame 0 starts
    rafRef.current = requestAnimationFrame(() => {
      applyReelPosition(0);
      rafRef.current = requestAnimationFrame(tickFrame);
    });
  };

  handleRollRef.current = handleRoll;

  const resetAllSettings = () => {
    setSelectedTypes(['movie', 'tv', 'anime']);
    setSelectedGenres([]);
    setVibe('any');
    setLengthFilter('any');
    setMinRating10(0);
    setEra('any');
    setOnlyMySubs(false);
    setExcludedIds([]);
  };

  const winnerEntry = winner ? entryMap.get(winner.id) : undefined;
  const winnerRating = winner
    ? resolveCardRating(winner, winnerEntry, settings.preferredRatingSource)
    : null;

  const lang = settings.language;
  const t = (de: string, en: string) => tx(lang, de, en);

  return (
    <section aria-label={tx(lang, 'Pick for Me Zufalls-Auswahl', 'Pick for Me Randomizer')}>
      <div className="section-header" style={{ marginBottom: '1.25rem' }}>
        <div>
          <h1 className="section-title">
            <Dices size={23} color="var(--accent)" />
            {tx(lang, 'Pick for Me — Filmrolle drehen', 'Pick for Me — Spin the Reel')}
          </h1>
          <p className="section-subtitle">
            {tx(
              lang,
              'Stell deine Wünsche ein und lass die 35mm-Filmrolle entscheiden, was heute läuft!',
              'Set your preferences and let the 35mm reel decide what to watch tonight!',
            )}
          </p>
        </div>

        <div className="pick-pool-badge">
          <Film size={15} color="var(--accent)" />
          <span>
            <strong>{eligiblePool.length}</strong> {tx(lang, 'passende Titel im Lostopf', 'matching titles in pool')}
          </span>
        </div>
      </div>

      {/* Sub-Settings Control Studio */}
      <div className="pick-settings-card">
        <div className="pick-settings-grid">
          {/* Pool & Mode */}
          <div className="filter-section">
            <div className="filter-section__title">{tx(lang, 'Quelle & Modus', 'Source & Mode')}</div>
            <div className="filter-pills">
              {(
                [
                  { id: 'watchlist', label: tx(lang, 'Ungesehene Watchlist', 'Unwatched Watchlist') },
                  { id: 'all_library', label: tx(lang, 'Gesamte Liste', 'Entire List') },
                  { id: 'discover', label: tx(lang, 'Neue Entdeckungen', 'New Discoveries') },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  className="chip"
                  aria-pressed={poolSource === src.id}
                  onClick={() => {
                    setPoolSource(src.id);
                    setExcludedIds([]);
                  }}
                >
                  {src.label}
                </button>
              ))}
            </div>
            <div className="filter-pills" style={{ marginTop: '0.5rem' }}>
              <button
                type="button"
                className="chip"
                aria-pressed={pickMode === 'single'}
                onClick={() => setPickMode('single')}
              >
                {t('🎬 1 Filmrolle drehen', '🎬 Spin 1 reel')}
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={pickMode === 'triple'}
                onClick={() => setPickMode('triple')}
              >
                {t('🃏 3 Kandidaten ziehen', '🃏 Draw 3 candidates')}
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={pickMode === 'tournament'}
                onClick={() => {
                  setPickMode('tournament');
                  setTournamentSeed((s) => s + 1);
                }}
              >
                {t('🏆 Turnier (KO-Runde)', '🏆 Tournament (knockout)')}
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={pickMode === 'pair'}
                onClick={() => {
                  setPickMode('pair');
                  setPairSeed((s) => s + 1);
                }}
              >
                {t('👥 Filmabend für zwei', '👥 Movie night for two')}
              </button>
            </div>
          </div>

          {/* Media Type */}
          <div className="filter-section">
            <div className="filter-section__title">{t('Typ (Film / Serie / Anime)', 'Type (Movie / Series / Anime)')}</div>
            <div className="filter-pills">
              {(['movie', 'tv', 'anime'] as MediaType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  className="chip"
                  aria-pressed={selectedTypes.includes(type)}
                  onClick={() => toggleType(type)}
                >
                  {getMediaTypeLabel(type, lang)}
                </button>
              ))}
            </div>
            <div className="filter-pills" style={{ marginTop: '0.5rem' }}>
              <button
                type="button"
                className="chip"
                aria-pressed={onlyMySubs}
                onClick={() => setOnlyMySubs((v) => !v)}
              >
                <Sparkles size={13} /> {t('Nur in meinen Streaming-Abos', 'Only on my streaming services')}
              </button>
            </div>
          </div>

          {/* Vibe / Mood */}
          <div className="filter-section">
            <div className="filter-section__title">{t('Stimmung / Vibe', 'Mood / Vibe')}</div>
            <div className="filter-pills">
              <button
                type="button"
                className="chip"
                aria-pressed={vibe === 'any'}
                onClick={() => setVibe('any')}
              >
                {t('Egal', 'Any')}
              </button>
              {(Object.keys(VIBE_GENRES) as Exclude<VibeFilter, 'any'>[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className="chip"
                  aria-pressed={vibe === v}
                  onClick={() => setVibe(v)}
                >
                  {t(VIBE_GENRES[v].label, VIBE_GENRES[v].labelEn)}
                </button>
              ))}
            </div>
          </div>

          {/* Length, Min Rating & Era */}
          <div className="filter-section">
            <div className="filter-section__title">{t('Länge, Bewertung & Ära', 'Length, Rating & Era')}</div>
            <div className="filter-pills">
              {(
                [
                  { id: 'any', label: t('Länge: Egal', 'Length: Any') },
                  { id: 'short', label: t('Kurz (≤ 100 Min.)', 'Short (≤ 100 min)') },
                  { id: 'standard', label: 'Standard' },
                  { id: 'epic', label: t('Epos (130+ Min.)', 'Epic (130+ min)') },
                ] as const
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="chip"
                  aria-pressed={lengthFilter === l.id}
                  onClick={() => setLengthFilter(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <div className="filter-pills" style={{ marginTop: '0.45rem' }}>
              {[
                { val: 0, label: t('Wertung: Egal', 'Rating: Any') },
                { val: 7.0, label: '≥ 3.5★' },
                { val: 8.0, label: '≥ 4.0★' },
                { val: 9.0, label: '≥ 4.5★' },
              ].map((r) => (
                <button
                  key={r.val}
                  type="button"
                  className="chip"
                  aria-pressed={minRating10 === r.val}
                  onClick={() => setMinRating10(r.val)}
                >
                  {r.label}
                </button>
              ))}
              {(
                [
                  { id: 'any', label: t('Ära: Egal', 'Era: Any') },
                  { id: 'new', label: '2020+' },
                  { id: '2000s', label: '2000–19' },
                  { id: 'classic', label: t('Klassiker', 'Classics') },
                ] as const
              ).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="chip"
                  aria-pressed={era === e.id}
                  onClick={() => setEra(e.id)}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Genre Multi-Select Row */}
        <div className="filter-section" style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="filter-section__title">{t('Genres (optional mehrfach wählbar)', 'Genres (optional, multiple)')}</div>
          <div className="filter-pills">
            {genreChoices.map((g) => (
              <button
                key={g}
                type="button"
                className="chip"
                aria-pressed={selectedGenres.includes(g)}
                onClick={() => toggleGenre(g)}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Roll CTA Bar */}
        <div className="pick-cta-bar">
          {pickMode !== 'pair' && <button
            type="button"
            className="btn btn--primary pick-roll-btn"
            disabled={spinning || eligiblePool.length === 0}
            onClick={() => handleRoll(false)}
          >
            <Dices size={18} className={spinning ? 'spin' : ''} />
            {spinning
              ? t('Filmrolle läuft…', 'Reel spinning…')
              : pickMode === 'triple'
                ? t('3 Kandidaten ziehen!', 'Draw 3 candidates!')
                : pickMode === 'tournament'
                  ? t('Turnier neu starten!', 'Restart tournament!')
                  : t('Filmrolle drehen!', 'Spin the reel!')}
          </button>}

          {excludedIds.length > 0 && (
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => setExcludedIds([])}
            >
              <RotateCcw size={13} /> {excludedIds.length} {t('Ausgeschlossene zurücksetzen', 'excluded — reset')}
            </button>
          )}

          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-pressed={soundEnabled}
            title={soundEnabled ? t('Filmrollen-Sound ausschalten', 'Turn reel sound off') : t('Filmrollen-Sound einschalten', 'Turn reel sound on')}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {soundEnabled ? t('Sound an', 'Sound on') : t('Stumm', 'Muted')}
          </button>

          <button type="button" className="btn btn--ghost btn--sm" onClick={resetAllSettings}>
            {t('Settings zurücksetzen', 'Reset settings')}
          </button>
        </div>
      </div>

      {/* 35mm Filmstrip Reel Stage (CS2-style Case Spin + Elastic Bounce Lock-in) */}
      {pickMode !== 'pair' && reelFrames.length > 0 && (
        <div
          className={`reel-stage ${
            reelPhase === 'locked'
              ? 'reel-stage--locked'
              : reelPhase === 'bouncing'
                ? 'reel-stage--bouncing'
                : ''
          }`}
          aria-live="polite"
        >
          <div ref={sprocketTopRef} className="reel-sprockets reel-sprockets--top" aria-hidden="true" />

          {/* Selection Frame + CS2 Center Laser Needle */}
          <div className="reel-reticle" aria-hidden="true" />
          <div
            ref={needleRef}
            className={`reel-needle ${reelPhase === 'locked' ? 'reel-needle--locked' : ''}`}
            aria-hidden="true"
          >
            <span className="reel-needle__arrow reel-needle__arrow--top" />
            <span className="reel-needle__line" />
            <span className="reel-needle__arrow reel-needle__arrow--bottom" />
          </div>

          <div className="reel-viewport">
            <div ref={stripRef} className="reel-strip">
              {reelFrames.map((frame, i) => (
                <div
                  key={`${frame.id}-${i}`}
                  className={`reel-frame ${
                    reelPhase === 'locked' && i === TARGET_INDEX ? 'reel-frame--winner' : ''
                  }`}
                >
                  {frame.posterUrl ? (
                    <img
                      src={frame.posterUrl}
                      alt={frame.title}
                      className="reel-frame__img"
                      draggable={false}
                    />
                  ) : (
                    <div className="reel-frame__fallback">{frame.title}</div>
                  )}
                  <span className="reel-frame__label">{frame.title}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            ref={sprocketBottomRef}
            className="reel-sprockets reel-sprockets--bottom"
            aria-hidden="true"
          />
        </div>
      )}

      {/* Single Winner Showcase */}
      {pickMode !== 'pair' && winner && !spinning && (
        <div className="pick-winner-card">
          {winner.posterUrl && (
            <img
              src={winner.posterUrl}
              alt={t(`Poster von ${winner.title}`, `Poster of ${winner.title}`)}
              className="pick-winner-card__poster"
            />
          )}

          <div className="pick-winner-card__body">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              <span className="hero-eyebrow" style={{ marginBottom: 0 }}>
                {t('🎉 Dein Match für heute', '🎉 Your match for tonight')}
              </span>
              <span className={`type-badge type-badge--${winner.mediaType}`}>
                {getMediaTypeLabel(winner.mediaType, lang)}
              </span>
              {winnerRating && (
                <span className={`score-pill score-pill--${winnerRating.source}`}>
                  <span className="score-pill__src">{winnerRating.shortLabel}</span>
                  <span>{winnerRating.displayValue}</span>
                </span>
              )}
            </div>

            <h2 className="pick-winner-card__title">
              {winner.title} {winner.year ? <span>({winner.year})</span> : null}
            </h2>

            <div className="pick-winner-card__meta">
              {winner.runtimeMinutes && (
                <span>
                  <Clock size={14} /> {winner.runtimeMinutes} {t('Min.', 'min')}
                </span>
              )}
              {winner.episodes && (
                <span>
                  <Tv size={14} /> {winner.episodes} {t('Folgen', 'episodes')}
                </span>
              )}
              {winner.genres.slice(0, 3).map((g) => (
                <span key={g} className="genre-pill">
                  {g}
                </span>
              ))}
            </div>

            <p className="pick-winner-card__summary">
              {winner.summaryDe ||
                winner.overview ||
                t(
                  'Klicke auf Details, um Zusammenfassung, Bewertungen und Streaming-Anbieter zu laden.',
                  'Open details to load the summary, ratings and streaming providers.',
                )}
            </p>

            {winner.providers.length > 0 && (
              <div className="provider-row" style={{ marginBottom: '1rem' }}>
                {winner.providers.slice(0, 4).map((p) => (
                  <span key={`${p.id}-${p.accessType}`} className="provider-chip provider-chip--owned">
                    <span className="provider-dot" style={{ background: p.color }} />
                    {p.name}
                  </span>
                ))}
              </div>
            )}

            <div className="pick-winner-card__actions">
              {(winner.trailerYoutubeId || winner.trailerUrl) && (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onOpenDetail(winner, true)}
                >
                  <Play size={15} fill="currentColor" /> {t('Trailer ansehen', 'Watch trailer')}
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  onMarkWatching(winner);
                  onOpenDetail(winner, false);
                }}
              >
                <Check size={15} /> {t('Perfekt! Jetzt schauen', 'Perfect! Watch now')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => handleRoll(true)}
                disabled={eligiblePool.length <= 1}
              >
                <Dices size={15} /> {t('Nochmal rollen', 'Roll again')}
              </button>
              {!winnerEntry && (
                <button type="button" className="btn" onClick={() => onQuickAdd(winner)}>
                  {t('Auf Watchlist', 'Add to watchlist')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Triple Candidate Battle Mode */}
      {pickMode !== 'pair' && triplePicks.length > 0 && (
        <div className="triple-picks-wrap">
          <div className="section-header">
            <h2 className="section-title">{t('🃏 3 Kandidaten — Streicht weg, was rausfliegt!', '🃏 3 candidates — cross out what has to go!')}</h2>
            <button type="button" className="btn btn--sm" onClick={() => handleRoll(false)}>
              <Dices size={14} /> {t('Neue 3 ziehen', 'Draw 3 new')}
            </button>
          </div>
          <div className="triple-picks-grid">
            {triplePicks.map((cand) => {
              const candEntry = entryMap.get(cand.id);
              const r = resolveCardRating(cand, candEntry, settings.preferredRatingSource);
              return (
                <article key={cand.id} className="triple-card">
                  {cand.posterUrl ? (
                    <img src={cand.posterUrl} alt={cand.title} className="triple-card__poster" />
                  ) : (
                    <div className="triple-card__poster triple-card__poster--fallback">{cand.title}</div>
                  )}
                  <div className="triple-card__body">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <span className={`type-badge type-badge--${cand.mediaType}`}>
                        {getMediaTypeLabel(cand.mediaType, lang)}
                      </span>
                      {r && (
                        <span className={`score-pill score-pill--${r.source}`}>
                          <span className="score-pill__src">{r.shortLabel}</span>
                          <span>{r.displayValue}</span>
                        </span>
                      )}
                    </div>
                    <h3>{cand.title}</h3>
                    <p>{cand.summaryDe || cand.overview || `${cand.year ?? ''} · ${cand.genres.join(', ')}`}</p>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        onClick={() => onOpenDetail(cand, false)}
                      >
                        {t('Details & Trailer', 'Details & trailer')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        onClick={() =>
                          setTriplePicks((prev) => prev.filter((item) => item.id !== cand.id))
                        }
                      >
                        <X size={13} /> {t('Streichen', 'Cross out')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Tournament Bracket Mode */}
      {pickMode === 'tournament' && tournamentSeed > 0 && (
        <TournamentBracket
          pool={eligiblePool}
          entryMap={entryMap}
          settings={settings}
          bracketSeed={tournamentSeed}
          onOpenDetail={onOpenDetail}
          onMarkWatching={onMarkWatching}
          onQuickAdd={onQuickAdd}
          onRestartSeed={() => setTournamentSeed((s) => s + 1)}
        />
      )}

      {pickMode === 'pair' && pairSeed > 0 && (
        <FilmNightPair
          pool={eligiblePool}
          entryMap={entryMap}
          settings={settings}
          seed={pairSeed}
          onOpenDetail={onOpenDetail}
          onQuickAdd={onQuickAdd}
          onMarkWatching={onMarkWatching}
        />
      )}

      {eligiblePool.length === 0 && pickMode !== 'pair' && (
        <div className="empty-state" style={{ marginTop: '1.25rem' }}>
          <h3>{t('Kein Titel passt zu dieser Kombination', 'No title matches this combination')}</h3>
          <p>
            {t(
              'Lockere einen Filter (z. B. Stimmung, Genre oder „Nur in meinen Abos“) oder wechsle die Quelle auf „Neue Entdeckungen“.',
              'Loosen a filter (e.g. mood, genre or “Only on my services”) or switch the source to “New Discoveries”.',
            )}
          </p>
          <button type="button" className="btn btn--primary" onClick={resetAllSettings}>
            {t('Filter zurücksetzen', 'Reset filters')}
          </button>
        </div>
      )}
    </section>
  );
}
