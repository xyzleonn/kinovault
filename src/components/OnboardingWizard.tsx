import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Heart,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  MediaItem,
  MediaType,
  SyncSummary,
  WatchlistEntry,
} from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { ROLLY_VIBE_CATALOG } from '../data/rollyVibeCatalog';
import { syncLetterboxdLive } from '../services/letterboxdService';
import { syncAniListLive } from '../services/anilistSyncService';
import {
  fetchLiveSimilarAnime,
  fetchLiveSimilarMovies,
  searchAllMedia,
} from '../services/mediaApi';
import { dedupeMediaList } from '../utils/dedupe';
import { getMediaTypeLabel } from '../utils/formatters';
import { tx } from '../utils/i18n';

interface OnboardingWizardProps {
  settings: AppSettings;
  entries: WatchlistEntry[];
  liveDiscoverPool: MediaItem[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSyncComplete: (nextEntries: WatchlistEntry[], summary: SyncSummary) => void;
  onAddFavorites: (items: MediaItem[]) => void;
  onFinish: (selectedTypes: MediaType[]) => void;
}

type WizardStep = 'sync' | 'interests' | 'favorites';

export function OnboardingWizard({
  settings,
  entries,
  liveDiscoverPool,
  onUpdateSettings,
  onSyncComplete,
  onAddFavorites,
  onFinish,
}: OnboardingWizardProps) {
  const lang = settings.language;
  const [step, setStep] = useState<WizardStep>('sync');

  // Step 1: Letterboxd / AniList sync
  const [syncTab, setSyncTab] = useState<'letterboxd' | 'anilist'>('letterboxd');
  const [lbUsername, setLbUsername] = useState(settings.letterboxdUsername || '');
  const [alUsername, setAlUsername] = useState(settings.anilistUsername || '');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncDone, setSyncDone] = useState<SyncSummary | null>(null);

  // Step 2: Content Interests (Multi-Select)
  const [selectedTypes, setSelectedTypes] = useState<MediaType[]>(
    settings.enabledMediaTypes?.length ? settings.enabledMediaTypes : ['movie', 'tv', 'anime'],
  );

  // Step 3: Pick First Favorites (Strictly filtered by selectedTypes)
  const [favQuery, setFavQuery] = useState('');
  const [searchHits, setSearchHits] = useState<MediaItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [pickedFavorites, setPickedFavorites] = useState<Map<string, MediaItem>>(new Map());
  const [dynamicSimilarPicks, setDynamicSimilarPicks] = useState<MediaItem[]>([]);
  const [loadingDynamic, setLoadingDynamic] = useState(false);
  const [dynamicBasedOn, setDynamicBasedOn] = useState<string[]>([]);

  const toggleType = (t: MediaType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        if (prev.length <= 1) return prev; // Keep at least 1 active
        return prev.filter((x) => x !== t);
      }
      return [...prev, t];
    });
  };

  // Live search for favorites step (strictly filtered to selectedTypes)
  useEffect(() => {
    if (step !== 'favorites') return;
    const trimmed = favQuery.trim();
    if (!trimmed) {
      setSearchHits([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const filterType = selectedTypes.length === 1 ? selectedTypes[0] : 'all';
        const hits = await searchAllMedia(trimmed, filterType, settings);
        if (!cancelled) {
          setSearchHits(hits.filter((h) => selectedTypes.includes(h.mediaType)));
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [favQuery, step, selectedTypes, settings]);

  // Dynamically research similar recommendations whenever the user picks favorites
  const pickedSeeds = useMemo(
    () => Array.from(pickedFavorites.values()).slice(-2),
    [pickedFavorites],
  );
  const pickedSeedKey = useMemo(
    () => `${pickedSeeds.map((s) => s.id).join(',')}|${selectedTypes.join(',')}`,
    [pickedSeeds, selectedTypes],
  );

  useEffect(() => {
    if (step !== 'favorites' || pickedSeeds.length === 0) {
      setDynamicSimilarPicks([]);
      setDynamicBasedOn([]);
      setLoadingDynamic(false);
      return;
    }

    let cancelled = false;
    const allowed = new Set(selectedTypes);

    const timer = setTimeout(async () => {
      setLoadingDynamic(true);
      try {
        const results = await Promise.all(
          pickedSeeds.map(async (seed) => {
            try {
              if (seed.mediaType === 'anime') {
                const res = await fetchLiveSimilarAnime(seed.title, 6);
                return res.items;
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
              return res.items;
            } catch {
              return [];
            }
          }),
        );

        if (cancelled) return;

        // Interleave researched picks from the selected seeds & filter by selectedTypes
        const interleaved: MediaItem[] = [];
        const maxLen = Math.max(...results.map((r) => r.length), 0);
        for (let i = 0; i < maxLen; i++) {
          for (const list of results) {
            const it = list[i];
            if (it && allowed.has(it.mediaType)) {
              interleaved.push(it);
            }
          }
        }

        const deduped = dedupeMediaList(interleaved).sort(
          (a, b) => (b.posterUrl ? 1 : 0) - (a.posterUrl ? 1 : 0),
        );
        setDynamicSimilarPicks(deduped);
        setDynamicBasedOn(pickedSeeds.map((s) => s.title));
      } finally {
        if (!cancelled) setLoadingDynamic(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedSeedKey, step, settings.region, settings.language, settings.tmdbApiKey]);

  const suggestedFavorites = useMemo(() => {
    const allowed = new Set(selectedTypes);
    const pool = dedupeMediaList([
      ...ROLLY_VIBE_CATALOG,
      ...CURATED_CATALOG,
      ...liveDiscoverPool,
    ]).filter((item) => allowed.has(item.mediaType));

    if (favQuery.trim()) {
      const q = favQuery.trim().toLowerCase();
      const localMatches = pool.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.originalTitle && m.originalTitle.toLowerCase().includes(q)),
      );
      return dedupeMediaList([...searchHits, ...localMatches]).filter((m) =>
        allowed.has(m.mediaType),
      );
    }

    // Interleave by selectedTypes so all chosen categories are represented evenly
    const byType = selectedTypes.map((t) => pool.filter((m) => m.mediaType === t));
    const interleaved: MediaItem[] = [];
    const maxLen = Math.max(...byType.map((arr) => arr.length), 0);
    for (let i = 0; i < maxLen && interleaved.length < 18; i++) {
      for (const arr of byType) {
        if (arr[i] && interleaved.length < 18) interleaved.push(arr[i]);
      }
    }

    // Stable base order — never reshuffle tiles on click so the card stays under the user's pointer!
    const dynamicFiltered = dynamicSimilarPicks.filter((m) => allowed.has(m.mediaType));
    return dedupeMediaList([...dynamicFiltered, ...interleaved]);
  }, [selectedTypes, liveDiscoverPool, favQuery, searchHits, dynamicSimilarPicks]);

  const handleRunSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncError(null);
    setSyncDone(null);
    setSyncing(true);
    try {
      if (syncTab === 'letterboxd') {
        const clean = lbUsername.trim().replace(/^@/, '');
        const { entries: next, summary } = await syncLetterboxdLive(clean, entries, {
          importReviews: settings.letterboxdImportReviews,
        });
        onUpdateSettings({
          letterboxdUsername: clean,
          letterboxdLastSync: new Date().toISOString(),
        });
        onSyncComplete(next, summary);
        setSyncDone(summary);
      } else {
        const clean = alUsername.trim().replace(/^@/, '');
        const { entries: next, summary } = await syncAniListLive(clean, entries);
        onUpdateSettings({
          anilistUsername: clean,
          anilistLastSync: new Date().toISOString(),
        });
        onSyncComplete(next, summary);
        setSyncDone(summary);
      }
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : tx(lang, 'Sync fehlgeschlagen.', 'Sync failed.'),
      );
    } finally {
      setSyncing(false);
    }
  };

  const toggleFavoritePick = (item: MediaItem) => {
    setPickedFavorites((prev) => {
      const next = new Map(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, item);
      return next;
    });
  };

  const handleSkipAll = () => {
    if (pickedFavorites.size > 0) {
      onAddFavorites(Array.from(pickedFavorites.values()));
    }
    onFinish(selectedTypes);
  };

  const handleCompleteWizard = () => {
    if (pickedFavorites.size > 0) {
      onAddFavorites(Array.from(pickedFavorites.values()));
    }
    onFinish(selectedTypes);
  };

  const stepNumber = step === 'sync' ? 1 : step === 'interests' ? 2 : 3;

  return (
    <div className="auth-welcome-shell">
      <div className="auth-welcome-card onboarding-card">
        <div className="onboarding-topbar">
          <div className="onboarding-step-pills" aria-label={tx(lang, 'Onboarding-Fortschritt', 'Onboarding progress')}>
            <span
              className={`onboarding-step-dot ${stepNumber >= 1 ? 'onboarding-step-dot--active' : ''}`}
              aria-current={step === 'sync' ? 'step' : undefined}
            >
              1. Sync
            </span>
            <span
              className={`onboarding-step-dot ${stepNumber >= 2 ? 'onboarding-step-dot--active' : ''}`}
              aria-current={step === 'interests' ? 'step' : undefined}
            >
              2. {tx(lang, 'Interessen', 'Interests')}
            </span>
            <span
              className={`onboarding-step-dot ${stepNumber >= 3 ? 'onboarding-step-dot--active' : ''}`}
              aria-current={step === 'favorites' ? 'step' : undefined}
            >
              3. {tx(lang, 'Favoriten', 'Favorites')}
            </span>
          </div>

          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={handleSkipAll}
          >
            {tx(lang, 'Onboarding überspringen', 'Skip onboarding')} <X size={14} />
          </button>
        </div>

        {/* STEP 1: Letterboxd / AniList Sync */}
        {step === 'sync' && (
          <div key="sync" className="onboarding-body">
            <h1 className="auth-welcome-title">
              {tx(lang, 'Watchlist importieren (Optional)', 'Import Your Watchlist (Optional)')}
            </h1>
            <p className="auth-welcome-sub">
              {tx(
                lang,
                'Verbinde direkt deinen Letterboxd- oder AniList-Account, um deine bisherigen Filme, Bewertungen & Anime zu übernehmen.',
                'Connect your Letterboxd or AniList account to import your existing movies, ratings & anime right away.',
              )}
            </p>

            <div className="auth-mode-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={syncTab === 'letterboxd'}
                className={`auth-mode-tab ${syncTab === 'letterboxd' ? 'auth-mode-tab--active' : ''}`}
                onClick={() => {
                  setSyncTab('letterboxd');
                  setSyncError(null);
                }}
              >
                Letterboxd
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={syncTab === 'anilist'}
                className={`auth-mode-tab ${syncTab === 'anilist' ? 'auth-mode-tab--active' : ''}`}
                onClick={() => {
                  setSyncTab('anilist');
                  setSyncError(null);
                }}
              >
                AniList
              </button>
            </div>

            <form className="auth-form" onSubmit={(e) => void handleRunSync(e)}>
              <label className="auth-field">
                <span>
                  {syncTab === 'letterboxd'
                    ? tx(lang, 'Letterboxd-Benutzername', 'Letterboxd Username')
                    : tx(lang, 'AniList-Benutzername', 'AniList Username')}
                </span>
                <div className="onboarding-sync-row">
                  <input
                    type="text"
                    className="input"
                    style={{ flex: '1 1 200px', minWidth: 0 }}
                    placeholder={syncTab === 'letterboxd' ? tx(lang, 'z. B. xyzleon', 'e.g. xyzleon') : tx(lang, 'z. B. AniUser', 'e.g. AniUser')}
                    value={syncTab === 'letterboxd' ? lbUsername : alUsername}
                    onChange={(e) =>
                      syncTab === 'letterboxd'
                        ? setLbUsername(e.target.value)
                        : setAlUsername(e.target.value)
                    }
                  />
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={
                      syncing ||
                      !(syncTab === 'letterboxd' ? lbUsername.trim() : alUsername.trim())
                    }
                  >
                    <RefreshCw size={14} className={syncing ? 'spin' : ''} />
                    {syncing
                      ? tx(lang, 'Importiere…', 'Importing…')
                      : tx(lang, 'Importieren', 'Import')}
                  </button>
                </div>
              </label>

              {syncError && <div className="auth-error">{syncError}</div>}
              {syncDone && (
                <div className="alert alert--success">
                  {tx(
                    lang,
                    `${syncDone.added} neu hinzugefügt, ${syncDone.updated} aktualisiert (${syncDone.sourceLabel}) ✓`,
                    `${syncDone.added} added, ${syncDone.updated} updated (${syncDone.sourceLabel}) ✓`,
                  )}
                </div>
              )}
            </form>

            <div className="onboarding-footer">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setStep('interests')}
              >
                {tx(lang, 'Schritt überspringen', 'Skip this step')}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setStep('interests')}
              >
                {tx(lang, 'Weiter', 'Continue')} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Content Interests (Multi-Select) */}
        {step === 'interests' && (
          <div key="interests" className="onboarding-body">
            <h1 className="auth-welcome-title">
              {tx(lang, 'Was möchtest du entdecken?', 'What do you want to explore?')}
            </h1>
            <p className="auth-welcome-sub">
              {tx(
                lang,
                'Wähle eine oder mehrere Kategorien aus. Nicht gewählte Kategorien werden auf der Entdecken-Seite & im nächsten Schritt ausgeblendet.',
                'Select one or more categories. Unselected categories will be hidden on the Explore page and in the next step.',
              )}
            </p>

            <div className="onboarding-type-grid">
              {(
                [
                  {
                    id: 'movie' as const,
                    icon: Film,
                    title: tx(lang, 'Filme', 'Movies'),
                    desc: tx(lang, 'Kinostarts, Klassiker & Streaming-Filme', 'Cinema releases, classics & streaming movies'),
                  },
                  {
                    id: 'tv' as const,
                    icon: Tv,
                    title: tx(lang, 'Serien', 'Series'),
                    desc: tx(lang, 'Live-Action-Serien & Episoden-Tracking', 'TV shows & episode progress tracking'),
                  },
                  {
                    id: 'anime' as const,
                    icon: Sparkles,
                    title: 'Anime',
                    desc: tx(lang, 'Aktuelle Seasons, Filler-Guides & Watch-Orders', 'Seasonal anime, filler guides & watch orders'),
                  },
                ] as const
              ).map(({ id, icon: Icon, title, desc }) => {
                const active = selectedTypes.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`onboarding-type-card ${active ? 'onboarding-type-card--active' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleType(id)}
                  >
                    <div className="onboarding-type-card__head">
                      <Icon size={20} />
                      <strong>{title}</strong>
                      <span className="onboarding-type-check">
                        {active ? <Check size={14} /> : null}
                      </span>
                    </div>
                    <p>{desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="onboarding-note">
              <Info size={15} />
              <span>
                {tx(
                  lang,
                  'Du kannst Filme, Serien und Anime jederzeit unter Einstellungen → Präferenzen wieder ein- oder ausschalten.',
                  'You can always turn Movies, Series, or Anime back on or off anytime in Settings → Preferences.',
                )}
              </span>
            </div>

            <div className="onboarding-footer">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setStep('sync')}
              >
                <ArrowLeft size={15} /> {tx(lang, 'Zurück', 'Back')}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setStep('favorites')}
              >
                {tx(lang, 'Weiter zu Favoriten', 'Continue to Favorites')} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Pick First Favorites (Strictly filtered by selectedTypes) */}
        {step === 'favorites' && (
          <div key="favorites" className="onboarding-body">
            <h1 className="auth-welcome-title">
              {tx(lang, 'Wähle deine ersten Favoriten', 'Pick your first favorites')}
            </h1>
            <p className="auth-welcome-sub">
              {tx(
                lang,
                `Tippe Titel an, die du liebst (${selectedTypes.map((t) => getMediaTypeLabel(t, lang)).join(', ')}), damit „Für dich“ & Rolly AI deinen Geschmack sofort treffen.`,
                `Tap titles you love (${selectedTypes.map((t) => getMediaTypeLabel(t, lang)).join(', ')}) so "For You" & Rolly AI match your taste right away.`,
              )}
            </p>

            <div className="auth-input-icon-wrap onboarding-search-wrap">
              <Search size={15} className="auth-input-icon" />
              <input
                type="text"
                className="input auth-token-input onboarding-search-input"
                placeholder={tx(
                  lang,
                  'Nach Lieblingstiteln suchen…',
                  'Search for favorite titles…',
                )}
                value={favQuery}
                onChange={(e) => setFavQuery(e.target.value)}
              />
              {searching && (
                <Loader2
                  size={15}
                  className="spin"
                  style={{ position: 'absolute', right: '0.75rem', top: '50%', marginTop: '-7.5px' }}
                />
              )}
            </div>

            {!favQuery.trim() && (
              <div className="onboarding-dynamic-status" aria-live="polite">
                {loadingDynamic ? (
                  <>
                    <Loader2 size={13} className="spin" />
                    <span>
                      {tx(
                        lang,
                        'Suche passende Empfehlungen zu deiner Auswahl…',
                        'Finding matching recommendations for your picks…',
                      )}
                    </span>
                  </>
                ) : dynamicBasedOn.length > 0 ? (
                  <>
                    <Sparkles size={13} />
                    <span>
                      {tx(
                        lang,
                        `Vorschläge live angepasst an: ${dynamicBasedOn.join(' & ')}`,
                        `Suggestions tailored to: ${dynamicBasedOn.join(' & ')}`,
                      )}
                    </span>
                  </>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {tx(
                      lang,
                      'Tipp: Klicke Titel an, um sofort passende Empfehlungen zu laden.',
                      'Tip: Tap titles to load tailored recommendations live.',
                    )}
                  </span>
                )}
              </div>
            )}

            <div className="onboarding-fav-grid">
              {suggestedFavorites.slice(0, 18).map((item) => {
                const picked = pickedFavorites.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`onboarding-fav-tile ${picked ? 'onboarding-fav-tile--picked' : ''}`}
                    aria-pressed={picked}
                    onClick={() => toggleFavoritePick(item)}
                  >
                    <div className="onboarding-fav-poster">
                      {item.posterUrl ? (
                        <img src={item.posterUrl} alt="" loading="eager" />
                      ) : (
                        <div className="onboarding-fav-placeholder">
                          {getMediaTypeLabel(item.mediaType, lang)}
                        </div>
                      )}
                      <div className="onboarding-fav-overlay">
                        <span className="onboarding-fav-badge">
                          {getMediaTypeLabel(item.mediaType, lang)}
                        </span>
                        {picked && (
                          <span className="onboarding-fav-heart">
                            <Heart size={13} fill="currentColor" />
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="onboarding-fav-title">
                      {item.title}
                      {item.year ? ` (${item.year})` : ''}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="onboarding-note">
              <Info size={15} />
              <span>
                {tx(
                  lang,
                  'Hinweis: Du kannst ausgeblendete Kategorien jederzeit in Einstellungen → Präferenzen wieder aktivieren.',
                  'Note: You can always re-enable hidden categories anytime in Settings → Preferences.',
                )}
              </span>
            </div>

            <div className="onboarding-footer">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setStep('interests')}
              >
                <ArrowLeft size={15} /> {tx(lang, 'Zurück', 'Back')}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleCompleteWizard}
              >
                {pickedFavorites.size > 0
                  ? tx(
                      lang,
                      `${pickedFavorites.size} Favoriten speichern & starten`,
                      `Save ${pickedFavorites.size} favorites & start`,
                    )
                  : tx(lang, 'Fertig & App öffnen', 'Finish & open app')}{' '}
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
