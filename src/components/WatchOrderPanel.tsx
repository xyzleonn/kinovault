import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Compass, ListOrdered, Loader2, Plus } from 'lucide-react';
import type { MediaItem, WatchlistEntry } from '../types/media';
import {
  buildMediaItemFromOrderStep,
  findCuratedWatchOrder,
  IMPORTANCE_META,
  type WatchOrderGuide,
  type WatchOrderStep,
} from '../data/watchOrderGuides';
import { findMatchingEntry } from '../utils/dedupe';
import { WATCH_STATUS_LABELS } from '../utils/formatters';

interface WatchOrderPanelProps {
  item: MediaItem;
  entries: WatchlistEntry[];
  preloadedGuide?: WatchOrderGuide | null;
  onOpenItem?: (item: MediaItem) => void;
  onQuickAdd?: (item: MediaItem) => void;
  onToggleWatched?: (item: MediaItem) => void;
}

interface DynamicWatchOrderResponse {
  found: boolean;
  anchorTitle?: string;
  entries?: Array<{
    anilistId: number;
    title: string;
    mediaType: 'anime';
    format: string;
    year?: number;
    episodes?: number;
    posterUrl?: string;
    relationType: string;
    importance: WatchOrderStep['importance'];
    note: string;
  }>;
}

function normalizeMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’`´:!?.,–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findEntryForStep(entries: WatchlistEntry[], step: WatchOrderStep): WatchlistEntry | undefined {
  const candidates = [step.title, ...(step.aliases ?? [])];
  for (const candidateTitle of candidates) {
    const direct = findMatchingEntry(entries, {
      id: `order-${step.id}`,
      title: candidateTitle,
      mediaType: step.mediaType,
      year: step.year,
      genres: [],
      providers: [],
      source: 'curated',
    });
    if (direct) return direct;
  }

  const targetNorm = normalizeMatch(step.title);
  return entries.find((e) => normalizeMatch(e.title) === targetNorm);
}

export function WatchOrderPanel({
  item,
  entries,
  preloadedGuide,
  onOpenItem,
  onQuickAdd,
  onToggleWatched,
}: WatchOrderPanelProps) {
  const curated = useMemo(
    () => preloadedGuide ?? findCuratedWatchOrder(item),
    [preloadedGuide, item],
  );

  const [dynamicGuide, setDynamicGuide] = useState<WatchOrderGuide | null>(null);
  const [dynamicLoading, setDynamicLoading] = useState(false);
  const [variantIdx, setVariantIdx] = useState(0);

  useEffect(() => {
    setVariantIdx(0);
    setDynamicGuide(null);
    if (curated || item.mediaType !== 'anime') return;

    let cancelled = false;
    setDynamicLoading(true);
    const qs = item.anilistId
      ? `anilistId=${item.anilistId}&title=${encodeURIComponent(item.title)}`
      : `title=${encodeURIComponent(item.title)}`;

    fetch(`/api/watchorder?${qs}`)
      .then((res): Promise<DynamicWatchOrderResponse> =>
        res.ok
          ? (res.json() as Promise<DynamicWatchOrderResponse>)
          : Promise.resolve({ found: false }),
      )
      .then((data) => {
        if (cancelled || !data.found || !data.entries || data.entries.length < 2) return;
        setDynamicGuide({
          id: `anilist-rel-${item.id}`,
          franchise: data.anchorTitle || item.title,
          category: 'anime',
          summary: 'Automatisch aus verknüpften Staffeln, Filmen & Recaps ermittelt (AniList).',
          matchKeywords: [],
          variants: [
            {
              id: 'relations',
              label: 'Verknüpfte Reihenfolge',
              description: 'Prequels, Hauptserie, Sequels & markierte Recap-Specials.',
              steps: data.entries.map((entry) => ({
                id: `al-${entry.anilistId}`,
                title: entry.title,
                mediaType: 'anime',
                formatLabel: `${entry.format}${entry.episodes ? ` · ${entry.episodes} F.` : ''}`,
                year: entry.year,
                episodes: entry.episodes,
                importance: entry.importance,
                note: entry.note,
              })),
            },
          ],
        });
      })
      .catch(() => {
        // Silent graceful fallback
      })
      .finally(() => {
        if (!cancelled) setDynamicLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [curated, item.id, item.anilistId, item.title, item.mediaType]);

  const guide = curated ?? dynamicGuide;

  if (!guide && dynamicLoading) {
    return (
      <div className="panel-box watchorder-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          <Loader2 size={14} className="spin" /> Prüfe zusammenhängende Staffeln &amp; Filme…
        </div>
      </div>
    );
  }

  if (!guide) return null;

  const variant = guide.variants[variantIdx] ?? guide.variants[0];
  if (!variant) return null;

  const essentialSteps = variant.steps.filter((s) => s.importance === 'essential');
  const essentialDone = essentialSteps.filter(
    (s) => findEntryForStep(entries, s)?.watchStatus === 'watched',
  ).length;
  const currentNorm = normalizeMatch(item.title);

  const handleBulkAddEssentials = () => {
    if (!onQuickAdd) return;
    for (const step of essentialSteps) {
      const existing = findEntryForStep(entries, step);
      if (!existing) {
        onQuickAdd(buildMediaItemFromOrderStep(step));
      }
    }
  };

  return (
    <div className="panel-box watchorder-panel">
      <div className="watchorder-header">
        <div>
          <h2>
            <ListOrdered size={15} /> Watch-Order Guide · {guide.franchise}
          </h2>
          <p className="watchorder-sub">{guide.summary}</p>
        </div>
        {essentialSteps.length > 0 && (
          <div className="watchorder-progress-pill">
            <strong>{essentialDone}/{essentialSteps.length}</strong> Pflicht gesehen
          </div>
        )}
      </div>

      {/* Mode switcher (Release / Chronologisch / Essentials) */}
      <div className="watchorder-controls">
        {guide.variants.length > 1 && (
          <div className="watchorder-variants" role="tablist" aria-label="Reihenfolge-Modus">
            {guide.variants.map((v, idx) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={idx === variantIdx}
                className="chip"
                onClick={() => setVariantIdx(idx)}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        {onQuickAdd && (
          <button
            type="button"
            className="btn btn--sm"
            onClick={handleBulkAddEssentials}
            title="Alle Pflicht-Titel dieses Guides zur Watchlist hinzufügen"
          >
            <Plus size={13} /> Alle Pflicht-Titel auf Watchlist
          </button>
        )}
      </div>

      <p className="watchorder-variant-desc">
        <Compass size={13} /> {variant.description}
      </p>

      <ol className="watchorder-steps">
        {variant.steps.map((step, idx) => {
          const matched = findEntryForStep(entries, step);
          const isCurrent = normalizeMatch(step.title) === currentNorm;
          const impMeta = IMPORTANCE_META[step.importance];
          const stepItem = matched ?? buildMediaItemFromOrderStep(step);

          return (
            <li
              key={step.id}
              className={`watchorder-step ${isCurrent ? 'watchorder-step--current' : ''} ${
                matched?.watchStatus === 'watched' ? 'watchorder-step--done' : ''
              }`}
            >
              <span className="watchorder-step__num">{idx + 1}</span>
              <div className="watchorder-step__main">
                <div className="watchorder-step__top">
                  <button
                    type="button"
                    className="watchorder-step__title"
                    onClick={() => onOpenItem?.(stepItem)}
                    title={`${step.title} öffnen`}
                  >
                    {step.title}
                  </button>
                  <span className={`importance-pill importance-pill--${impMeta.cssMod}`}>
                    {impMeta.label}
                  </span>
                </div>
                <div className="watchorder-step__meta">
                  <span>{step.formatLabel}{step.year ? ` · ${step.year}` : ''}</span>
                  {matched && (
                    <span className="watchorder-step__status">
                      · {WATCH_STATUS_LABELS[matched.watchStatus]}
                    </span>
                  )}
                </div>
                <p className="watchorder-step__note">{step.note}</p>
              </div>

              <div className="watchorder-step__actions">
                {onToggleWatched && (
                  <button
                    type="button"
                    className={`btn btn--sm ${matched?.watchStatus === 'watched' ? 'btn--primary' : ''}`}
                    onClick={() => onToggleWatched(stepItem)}
                    title={
                      matched?.watchStatus === 'watched'
                        ? 'Als gesehen markiert'
                        : 'Als gesehen markieren'
                    }
                    aria-label={`${step.title} als gesehen markieren`}
                  >
                    {matched?.watchStatus === 'watched' ? <CheckCircle2 size={14} /> : <Check size={14} />}
                  </button>
                )}
                {!matched && onQuickAdd && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => onQuickAdd(stepItem)}
                    title="Zur Watchlist hinzufügen"
                    aria-label={`${step.title} zur Watchlist hinzufügen`}
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
