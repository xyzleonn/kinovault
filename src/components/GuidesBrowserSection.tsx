import { Suspense, lazy, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Filter, ListOrdered, Search, Sparkles, X } from 'lucide-react';
import type { MediaItem, WatchlistEntry } from '../types/media';
import { useDialogModal } from '../hooks/useDialogModal';
import { tr } from '../utils/i18n';
import type { FillerGuide } from '../data/fillerGuides';
import type { WatchOrderGuide } from '../data/watchOrderGuides';

const FillerGuidePanel = lazy(() =>
  import('./FillerGuidePanel').then((module) => ({ default: module.FillerGuidePanel })),
);
const WatchOrderPanel = lazy(() =>
  import('./WatchOrderPanel').then((module) => ({ default: module.WatchOrderPanel })),
);
type FillerGuidesModule = typeof import('../data/fillerGuides');
type WatchOrderGuidesModule = typeof import('../data/watchOrderGuides');

interface GuidesBrowserSectionProps {
  id?: string;
  entries: WatchlistEntry[];
  onOpenDetail: (item: MediaItem) => void;
  onQuickAdd: (item: MediaItem) => void;
  onToggleWatched: (item: MediaItem) => void;
}

type GuideFilter = 'all' | 'anime_order' | 'movie_order' | 'filler';

type GuideEntry =
  | {
      kind: 'order';
      id: string;
      title: string;
      badge: string;
      badgeShort: string;
      sub: string;
      order: WatchOrderGuide;
    }
  | {
      kind: 'filler';
      id: string;
      title: string;
      badge: string;
      badgeShort: string;
      sub: string;
      filler: FillerGuide;
    };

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
  const [guideData, setGuideData] = useState<{
    filler: FillerGuidesModule;
    watchOrder: WatchOrderGuidesModule;
  } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  // Real column count of .guides-grid (minmax(220px, 1fr)); the media-grid
  // estimate from useCompactCount uses a different min card width and can
  // be off by one column, which would reintroduce a ragged preview row.
  const [guideColumns, setGuideColumns] = useState(6);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const recompute = () => {
      const tracks = getComputedStyle(grid).gridTemplateColumns;
      if (!tracks || tracks === 'none') return;
      const count = tracks.trim().split(/\s+/).filter(Boolean).length;
      if (count > 0) setGuideColumns((prev) => (prev === count ? prev : count));
    };
    recompute();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    observer?.observe(grid);
    window.addEventListener('resize', recompute);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', recompute);
    };
  }, []);
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(Boolean(selected), () => setSelected(null));

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let cancelled = false;
    const load = async () => {
      const [filler, watchOrder] = await Promise.all([
        import('../data/fillerGuides'),
        import('../data/watchOrderGuides'),
      ]);
      if (!cancelled) setGuideData({ filler, watchOrder });
    };
    if (typeof IntersectionObserver === 'undefined') {
      void load();
      return () => {
        cancelled = true;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          void load();
        }
      },
      { rootMargin: '500px 0px' },
    );
    observer.observe(section);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, []);

  const allItems = useMemo<GuideEntry[]>(() => {
    if (!guideData) return [];
    const orders: GuideEntry[] = guideData.watchOrder.CURATED_WATCH_ORDERS.map((g) => ({
      kind: 'order',
      id: `order-${g.id}`,
      title: g.franchise,
      badge: g.category === 'anime' ? 'Anime Watch-Order' : tr('Film/Serien Order', 'Movie/Series Order'),
      // Kürzeres Label für schmale Karten (2-spaltiges Mobile-Grid, ~320px),
      // sonst bricht das Badge zweizeilig um.
      badgeShort: g.category === 'anime' ? 'Watch-Order' : tr('Film Order', 'Movie Order'),
      sub: `${g.variants[0]?.steps.length ?? 0} ${tr('Einträge', 'entries')} · ${g.variants.length > 1 ? `${g.variants.length} ${tr('Modi', 'modes')}` : 'Standard'}`,
      order: g,
    }));

    const fillers: GuideEntry[] = guideData.filler.CURATED_FILLER_GUIDES.map((f) => {
      const s = guideData.filler.computeFillerSavings(f);
      return {
        kind: 'filler',
        id: `filler-${f.id}`,
        title: f.title,
        badge: 'Filler-Guide',
        badgeShort: 'Filler-Guide',
        sub: `${f.totalEpisodes} ${tr('Folgen', 'episodes')} · ${s.fillerPercent}% Filler (~${s.hoursSavedTotal} ${tr('Std.', 'hrs')})`,
        filler: f,
      };
    });

    return [...orders, ...fillers];
  }, [guideData]);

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

  // Fill complete rows (2 preview rows, like the compact discover feeds):
  // a fixed limit such as 8 leaves a ragged, half-empty row at 6 columns.
  // Narrow grids keep at least 6 cards, still a whole number of rows.
  const previewLimit =
    guideColumns <= 2 ? Math.max(6, guideColumns * 2) : guideColumns * 2;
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
            <span>{tr('Watch-Order & Anime Filler-Guides', 'Watch Order & Anime Filler Guides')}</span>
            {filtered.length > 0 && (
              <span className="discover-section-count">
                {visibleGuides.length} / {filtered.length}
              </span>
            )}
          </h2>
          <p className="section-subtitle">
            {tr(
              'Reihenfolgen (z. B. Evangelion, Star Wars, MCU) & skipbare Filler (Naruto, One Piece, Bleach …)',
              'Watch orders (e.g. Evangelion, Star Wars, MCU) & skippable filler (Naruto, One Piece, Bleach …)',
            )}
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
                {tr('Kompakt', 'Compact')} <ChevronUp size={15} />
              </>
            ) : (
              <>
                {tr('Alle Guides', 'All guides')} ({filtered.length}) <ChevronDown size={15} />
              </>
            )}
          </button>
        )}
      </div>

      <div className="guides-browser-bar">
        <div className="guides-filter-pills" role="group" aria-label={tr('Guide-Kategorien', 'Guide categories')}>
          {(
            [
              ['all', tr('Alle Guides', 'All guides')],
              ['anime_order', 'Anime Watch-Order'],
              ['movie_order', tr('Film & Serien Order', 'Movie & Series Order')],
              ['filler', tr('Anime Filler-Guides', 'Anime Filler Guides')],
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
            placeholder={tr('Guide suchen (z. B. Evangelion, MCU, Naruto)…', 'Search guides (e.g. Evangelion, MCU, Naruto)…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

       {!guideData && (
         <div className="guides-empty-state" role="status">
           {tr('Guides werden geladen…', 'Loading guides…')}
         </div>
       )}
       <div className="guides-grid" ref={gridRef}>
        {visibleGuides.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="guide-card"
            onClick={() => setSelected(entry)}
          >
            <span className={`guide-card__badge guide-card__badge--${entry.kind}`}>
              {entry.kind === 'order' ? <ListOrdered size={12} /> : <Filter size={12} />}
              <span className="guide-card__badge-label guide-card__badge-label--full">
                {entry.badge}
              </span>
              <span className="guide-card__badge-label guide-card__badge-label--short">
                {entry.badgeShort}
              </span>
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
                {tr('Kompakt anzeigen', 'Show compact')} <ChevronUp size={15} />
              </>
            ) : (
              <>
                {tr('Alle Guides anzeigen', 'Show all guides')} ({filtered.length}) <ChevronDown size={15} />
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
                aria-label={tr('Guide schließen', 'Close guide')}
              >
                <X size={18} />
              </button>
            </div>
            <div className="dialog-body">
              {selected.kind === 'order' ? (
                <Suspense fallback={<div className="guides-empty-state">{tr('Guide wird geladen…', 'Loading guide…')}</div>}>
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
                </Suspense>
              ) : (
                <Suspense fallback={<div className="guides-empty-state">{tr('Guide wird geladen…', 'Loading guide…')}</div>}>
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
                </Suspense>
              )}
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
