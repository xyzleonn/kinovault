import { useId, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Filter, ListOrdered, Search, Sparkles, X } from 'lucide-react';
import type { MediaItem, WatchlistEntry } from '../types/media';
import { useDialogModal } from '../hooks/useDialogModal';
import { useCompactCount } from '../hooks/useDiscoverFeed';
import { CURATED_FILLER_GUIDES, computeFillerSavings, type FillerGuide } from '../data/fillerGuides';
import { CURATED_WATCH_ORDERS, type WatchOrderGuide } from '../data/watchOrderGuides';
import { FillerGuidePanel } from './FillerGuidePanel';
import { WatchOrderPanel } from './WatchOrderPanel';

interface GuidesBrowserSectionProps {
  id?: string;
  entries: WatchlistEntry[];
  onOpenDetail: (item: MediaItem) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
}

type GuideFilter = 'all' | 'anime_order' | 'movie_order' | 'filler';

type GuideEntry =
  | { kind: 'order'; id: string; title: string; badge: string; sub: string; order: WatchOrderGuide }
  | { kind: 'filler'; id: string; title: string; badge: string; sub: string; filler: FillerGuide };

export function GuidesBrowserSection({
  id = 'discover-guides',
  entries,
  onOpenDetail,
  onQuickAdd,
  onToggleWatched,
}: GuidesBrowserSectionProps) {
  const [filter, setFilter] = useState<GuideFilter>('all');
  const [query, setQuery] = useState('');
  const [guidesExpanded, setGuidesExpanded] = useState(false);
  const [selected, setSelected] = useState<GuideEntry | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const { isMobile } = useCompactCount();
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(Boolean(selected), () => setSelected(null));

  const allItems = useMemo<GuideEntry[]>(() => {
    const orders: GuideEntry[] = CURATED_WATCH_ORDERS.map((g) => ({
      kind: 'order',
      id: `order-${g.id}`,
      title: g.franchise,
      badge: g.category === 'anime' ? 'Anime Watch-Order' : 'Film/Serien Order',
      sub: `${g.variants[0]?.steps.length ?? 0} Einträge · ${g.variants.length > 1 ? `${g.variants.length} Modi` : 'Standard'}`,
      order: g,
    }));

    const fillers: GuideEntry[] = CURATED_FILLER_GUIDES.map((f) => {
      const s = computeFillerSavings(f);
      return {
        kind: 'filler',
        id: `filler-${f.id}`,
        title: f.title,
        badge: 'Filler-Guide',
        sub: `${f.totalEpisodes} Folgen · ${s.fillerPercent}% Filler (~${s.hoursSavedTotal} Std.)`,
        filler: f,
      };
    });

    return [...orders, ...fillers];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filter === 'anime_order' && (item.kind !== 'order' || item.order.category !== 'anime')) {
        return false;
      }
      if (filter === 'movie_order' && (item.kind !== 'order' || item.order.category !== 'movie_franchise')) {
        return false;
      }
      if (filter === 'filler' && item.kind !== 'filler') {
        return false;
      }
      if (q && !item.title.toLowerCase().includes(q) && !item.badge.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allItems, filter, query]);

  const previewLimit = isMobile ? 6 : 8;
  const isSearching = query.trim().length > 0;
  const visibleGuides =
    guidesExpanded || isSearching ? filtered : filtered.slice(0, previewLimit);
  const canToggleGuides = !isSearching && filtered.length > previewLimit;

  return (
    <section id={id} ref={sectionRef} className="section discover-section">
      <div className="section-header">
        <div>
          <h2 className="section-title">
            <BookOpen size={18} color="var(--accent)" />
            <span>Watch-Order &amp; Anime Filler-Guides</span>
            {filtered.length > 0 && (
              <span className="discover-section-count">
                {visibleGuides.length} / {filtered.length}
              </span>
            )}
          </h2>
          <p className="section-subtitle">
            Reihenfolgen (z. B. Evangelion, Star Wars, MCU) &amp; skipbare Filler (Naruto, One Piece, Bleach …)
          </p>
        </div>
        {canToggleGuides && (
          <button
            type="button"
            className="btn btn--sm btn--pill discover-toggle-btn"
            aria-expanded={guidesExpanded}
            onClick={() => {
              if (guidesExpanded) {
                setGuidesExpanded(false);
                sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              } else {
                setGuidesExpanded(true);
              }
            }}
          >
            {guidesExpanded ? (
              <>
                Kompakt <ChevronUp size={15} />
              </>
            ) : (
              <>
                Alle Guides ({filtered.length}) <ChevronDown size={15} />
              </>
            )}
          </button>
        )}
      </div>

      <div className="guides-browser-bar">
        <div className="guides-filter-pills" role="group" aria-label="Guide-Kategorien">
          {(
            [
              ['all', 'Alle Guides'],
              ['anime_order', 'Anime Watch-Order'],
              ['movie_order', 'Film & Serien Order'],
              ['filler', 'Anime Filler-Guides'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="search-box" style={{ maxWidth: '280px', flex: '1 1 200px' }}>
          <Search size={14} />
          <input
            type="search"
            className="input"
            placeholder="Guide suchen (z. B. Evangelion, MCU, Naruto)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="guides-grid">
        {visibleGuides.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="guide-card"
            onClick={() => setSelected(entry)}
          >
            <span className={`guide-card__badge guide-card__badge--${entry.kind}`}>
              {entry.kind === 'order' ? <ListOrdered size={12} /> : <Filter size={12} />}
              {entry.badge}
            </span>
            <strong className="guide-card__title">{entry.title}</strong>
            <span className="guide-card__sub">{entry.sub}</span>
          </button>
        ))}
      </div>

      {canToggleGuides && (
        <div className="discover-footer-bar" style={{ marginTop: '0.9rem' }}>
          <button
            type="button"
            className="btn btn--pill"
            onClick={() => {
              if (guidesExpanded) {
                setGuidesExpanded(false);
                sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              } else {
                setGuidesExpanded(true);
              }
            }}
          >
            {guidesExpanded ? (
              <>
                Kompakt anzeigen <ChevronUp size={15} />
              </>
            ) : (
              <>
                Alle Guides anzeigen ({filtered.length}) <ChevronDown size={15} />
              </>
            )}
          </button>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        {selected && (
          <>
            <div className="dialog-header">
              <h1 id={titleId} className="dialog-title">
                <Sparkles size={17} color="var(--accent)" /> {selected.title} — {selected.badge}
              </h1>
              <button
                type="button"
                className="btn btn--icon btn--ghost"
                onClick={() => void requestClose()}
                aria-label="Guide schließen"
              >
                <X size={18} />
              </button>
            </div>
            <div className="dialog-body">
              {selected.kind === 'order' ? (
                <WatchOrderPanel
                  item={{
                    id: `guide-${selected.order.id}`,
                    title: selected.order.franchise,
                    mediaType: selected.order.category === 'anime' ? 'anime' : 'movie',
                    genres: [],
                    providers: [],
                    source: 'curated',
                  }}
                  preloadedGuide={selected.order}
                  entries={entries}
                  onOpenItem={(target) => {
                    void requestClose().then(() => onOpenDetail(target));
                  }}
                  onQuickAdd={onQuickAdd}
                  onToggleWatched={onToggleWatched}
                />
              ) : (
                <FillerGuidePanel
                  item={{
                    id: `guide-filler-${selected.filler.id}`,
                    title: selected.filler.title,
                    mediaType: 'anime',
                    episodes: selected.filler.totalEpisodes,
                    genres: [],
                    providers: [],
                    source: 'curated',
                  }}
                  watchedEpisodes={0}
                  preloadedGuide={selected.filler}
                />
              )}
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
