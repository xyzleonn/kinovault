import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import type { AppSettings, MediaItem, MediaType, WatchlistEntry } from '../types/media';
import { searchAllMedia } from '../services/mediaApi';
import { MediaCard } from './MediaCard';
import { createEntryMatcher } from '../utils/dedupe';
import { tx } from '../utils/i18n';

interface SearchViewProps {
  entries: WatchlistEntry[];
  settings: AppSettings;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
  onOpenCustomAdd: () => void;
}

const QUICK_SUGGESTIONS = [
  'Interstellar',
  'Attack on Titan',
  'Breaking Bad',
  'Frieren',
  'Oppenheimer',
  'Solo Leveling',
  'Succession',
  'Blade Runner',
];

export function SearchView({
  entries,
  settings,
  onOpenDetail,
  onQuickAdd,
  onToggleWatched,
  onOpenCustomAdd,
}: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<MediaType | 'all'>('all');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const matchEntry = useMemo(() => createEntryMatcher(entries), [entries]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const hits = await searchAllMedia(trimmed, typeFilter, settings);
        if (!cancelled) {
          setResults(hits);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, typeFilter, settings]);

  const lang = settings.language;

  return (
    <section aria-label={tx(lang, 'Filme, Serien und Anime suchen', 'Search movies, series and anime')}>
      <div className="section-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h1 className="section-title">
            <Search size={22} color="var(--accent)" />
            {tx(lang, 'Suchen & Hinzufügen', 'Search & Add')}
          </h1>
          <p className="section-subtitle">
            {tx(
              lang,
              `Live-Suche über ${settings.tmdbApiKey ? 'TMDB + JustWatch + AniList' : 'JustWatch Filme & Serien, IMDb, TVMaze & AniList'} — direkt mit Streaming-Infos & Trailern`,
              `Live search via ${settings.tmdbApiKey ? 'TMDB + JustWatch + AniList' : 'JustWatch Movies & Series, IMDb, TVMaze & AniList'} — with streaming info & trailers`,
            )}
          </p>
        </div>

        <button type="button" className="btn btn--sm" onClick={onOpenCustomAdd}>
          <Plus size={14} /> Eigenen Titel anlegen
        </button>
      </div>

      <div className="toolbar" style={{ marginBottom: '1rem' }}>
        <div className="search-box" style={{ flex: 2 }}>
          <Search size={17} />
          <input
            type="search"
            className="input"
            style={{ paddingTop: '0.68rem', paddingBottom: '0.68rem', fontSize: '0.96rem' }}
            placeholder="Film, Serie oder Anime suchen (z. B. Dune, Frieren, Severance)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>

        <div className="toolbar-group">
          {(
            [
              { id: 'all', label: 'Alle' },
              { id: 'movie', label: 'Filme' },
              { id: 'tv', label: 'Serien' },
              { id: 'anime', label: 'Anime' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className="chip"
              aria-pressed={typeFilter === t.id}
              onClick={() => setTypeFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!query.trim() && (
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.55rem' }}>
            Schnellsuche ausprobieren:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {QUICK_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                className="chip"
                onClick={() => setQuery(term)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '2rem 0', color: 'var(--text-secondary)' }}>
          <Loader2 size={18} className="spin" />
          Durchsuche Film-, Serien- &amp; Anime-Datenbanken…
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="media-grid">
          {results.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              entry={matchEntry(item)}
              mySubscriptions={settings.mySubscriptions}
              preferredRatingSource={settings.preferredRatingSource}
              onOpenDetail={onOpenDetail}
              onQuickAdd={onQuickAdd}
              onToggleWatched={onToggleWatched}
            />
          ))}
        </div>
      )}

      {!loading && hasSearched && results.length === 0 && (
        <div className="empty-state">
          <h3>Keine Treffer für „{query}“</h3>
          <p>Probiere den Originaltitel (englisch/japanisch) oder lege den Titel direkt selbst an.</p>
          <button type="button" className="btn btn--primary" onClick={onOpenCustomAdd}>
            <Plus size={15} /> „{query}“ manuell hinzufügen
          </button>
        </div>
      )}
    </section>
  );
}
