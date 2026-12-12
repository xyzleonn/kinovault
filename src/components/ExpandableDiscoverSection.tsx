import { useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import type { DiscoverFeedEntry } from '../hooks/useDiscoverFeed';

interface ExpandableDiscoverSectionProps {
  id: string;
  title: string;
  icon: ReactNode;
  subtitle: string;
  headerRight?: ReactNode;
  subBar?: ReactNode;
  visibleEntries: DiscoverFeedEntry[];
  totalAvailable: number;
  expanded: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  isAutoPaused: boolean;
  gridColumns: number;
  loadMoreStep: number;
  focusedMode?: boolean;
  emptyMessage?: string;
  onExpand: () => void;
  onCollapse: () => void;
  onBackToOverview?: () => void;
  onLoadMoreManual: () => void;
  sentinelRef: (node: HTMLDivElement | null) => void;
  renderCard: (entry: DiscoverFeedEntry, index: number) => ReactNode;
}

export function ExpandableDiscoverSection({
  id,
  title,
  icon,
  subtitle,
  headerRight,
  subBar,
  visibleEntries,
  totalAvailable,
  expanded,
  loadingMore,
  hasMore,
  isAutoPaused,
  gridColumns,
  loadMoreStep,
  focusedMode = false,
  emptyMessage = 'Aktuell keine Titel in dieser Kategorie gefunden.',
  onExpand,
  onCollapse,
  onBackToOverview,
  onLoadMoreManual,
  sentinelRef,
  renderCard,
}: ExpandableDiscoverSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const canExpandMore = totalAvailable > visibleEntries.length || hasMore;
  const countLabel = hasMore ? `${visibleEntries.length} von ${Math.max(totalAvailable, visibleEntries.length)}+` : `${visibleEntries.length} / ${totalAvailable}`;

  const handleExit = () => {
    if (onBackToOverview) {
      onBackToOverview();
      return;
    }
    onCollapse();
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const skeletonCount = Math.max(1, gridColumns);

  return (
    <section
      id={id}
      ref={sectionRef}
      className={`section-block discover-section${focusedMode ? ' discover-section--focused' : ''}`}
      aria-label={title}
    >
      {!focusedMode && (
        <div className="section-header">
          <div>
            <h2 className="section-title">
              {icon}
              <span>{title}</span>
              {totalAvailable > 0 && (
                <span className="discover-section-count">{countLabel}</span>
              )}
            </h2>
            <p className="section-subtitle">{subtitle}</p>
          </div>

          <div className="discover-header-controls">
            {headerRight}
            {(canExpandMore || expanded) && (
              <button
                type="button"
                className="btn btn--sm btn--pill discover-toggle-btn"
                aria-expanded={expanded}
                onClick={expanded ? handleExit : onExpand}
              >
                {expanded ? (
                  <>
                    Zurück <ChevronUp size={15} />
                  </>
                ) : (
                  <>
                    Mehr entdecken <ArrowRight size={15} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {subBar && <div className="discover-subbar">{subBar}</div>}

      {visibleEntries.length === 0 && !loadingMore ? (
        <div className="empty-state" style={{ padding: '2rem 1rem' }}>
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <div
          className={`discover-grid-wrap ${!expanded && canExpandMore ? 'discover-grid-wrap--collapsed' : ''}`}
        >
          <div className="media-grid">
            {visibleEntries.map((entry, idx) => renderCard(entry, idx))}

            {expanded &&
              loadingMore &&
              Array.from({ length: skeletonCount }).map((_, idx) => (
                <div key={`skel-${id}-${idx}`} className="media-card media-card--skeleton" aria-hidden="true">
                  <div className="media-card__poster-wrap skeleton-box" />
                  <div className="media-card__body">
                    <div className="skeleton-line skeleton-line--title" />
                    <div className="skeleton-line skeleton-line--meta" />
                  </div>
                </div>
              ))}
          </div>

          {!expanded && canExpandMore && (
            <div className="discover-expand-overlay">
              <button
                type="button"
                className="btn btn--pill discover-expand-cta"
                onClick={onExpand}
              >
                <Sparkles size={14} />
                Mehr entdecken
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      {expanded && (
        <>
          <div ref={sentinelRef} className="discover-sentinel" aria-hidden="true" />
          <div className="discover-footer-bar" aria-live="polite">
            {isAutoPaused && canExpandMore ? (
              <>
                <button
                  type="button"
                  className="btn btn--primary btn--pill"
                  onClick={onLoadMoreManual}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={15} className="spin-icon" /> Lade weitere Titel…
                    </>
                  ) : (
                    <>
                      Weiter endlos laden (+{loadMoreStep}) <ChevronDown size={15} />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn--pill"
                  onClick={handleExit}
                >
                  <ArrowLeft size={15} /> Zurück zur Übersicht
                </button>
              </>
            ) : (
              <>
                <span className="discover-footer-status">
                  {loadingMore ? (
                    <>
                      <Loader2 size={14} className="spin-icon" /> Lade weitere Empfehlungen…
                    </>
                  ) : canExpandMore ? (
                    `${visibleEntries.length} Titel geladen · Weiter scrollen für mehr`
                  ) : (
                    `Alle ${visibleEntries.length} geladenen Titel angezeigt`
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn--sm btn--pill"
                  onClick={handleExit}
                >
                  <ArrowLeft size={14} /> Zurück zur Übersicht
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
