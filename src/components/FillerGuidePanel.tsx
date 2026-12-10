import { useEffect, useMemo, useState } from 'react';
import { FastForward, Filter, Loader2, Search, Sparkles, Star } from 'lucide-react';
import type { MediaItem } from '../types/media';
import {
  classifyEpisode,
  computeFillerSavings,
  FILLER_TYPE_META,
  findCuratedFillerGuide,
  findNextCanonEpisode,
  type FillerGuide,
} from '../data/fillerGuides';

interface FillerGuidePanelProps {
  item: MediaItem;
  watchedEpisodes: number;
  onJumpToEpisode?: (watchedUpTo: number) => void;
  preloadedGuide?: FillerGuide | null;
}

type RangeFilter = 'all' | 'canon' | 'filler' | 'worth';

interface LiveFillerResult {
  found: boolean;
  malId?: number;
  title?: string;
  totalEpisodes?: number;
  fillerEpisodes?: number[];
  recapEpisodes?: number[];
}

function buildRangesFromEpisodeNumbers(
  total: number,
  fillerSet: Set<number>,
  recapSet: Set<number>,
): FillerGuide['ranges'] {
  const ranges: FillerGuide['ranges'] = [];
  let start = 1;
  let currentType: 'canon' | 'filler' = fillerSet.has(1) || recapSet.has(1) ? 'filler' : 'canon';

  for (let ep = 2; ep <= total + 1; ep++) {
    const isFiller = ep <= total && (fillerSet.has(ep) || recapSet.has(ep));
    const nextType: 'canon' | 'filler' = isFiller ? 'filler' : 'canon';
    if (ep > total || nextType !== currentType) {
      ranges.push({
        from: start,
        to: ep - 1,
        type: currentType,
        arc: currentType === 'filler' ? 'Filler / Recap (MAL)' : 'Canon-Bereich',
      });
      start = ep;
      currentType = nextType;
    }
  }
  return ranges;
}

export function FillerGuidePanel({
  item,
  watchedEpisodes,
  onJumpToEpisode,
  preloadedGuide,
}: FillerGuidePanelProps) {
  const curated = useMemo(
    () => preloadedGuide ?? findCuratedFillerGuide(item),
    [preloadedGuide, item],
  );

  const [liveGuide, setLiveGuide] = useState<FillerGuide | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveTried, setLiveTried] = useState(false);

  const [filter, setFilter] = useState<RangeFilter>('all');
  const [checkEpInput, setCheckEpInput] = useState<string>(String(Math.max(1, watchedEpisodes + 1)));

  useEffect(() => {
    setCheckEpInput(String(Math.max(1, watchedEpisodes + 1)));
  }, [watchedEpisodes, item.id]);

  useEffect(() => {
    setLiveGuide(null);
    setLiveTried(false);
  }, [item.id]);

  const activeGuide = curated ?? liveGuide;

  const handleLoadLiveFiller = async () => {
    if (liveLoading) return;
    setLiveLoading(true);
    try {
      const res = await fetch(`/api/filler?title=${encodeURIComponent(item.title)}`);
      if (res.ok) {
        const data = (await res.json()) as LiveFillerResult;
        if (data.found && data.totalEpisodes && data.totalEpisodes > 0) {
          const fillerSet = new Set(data.fillerEpisodes ?? []);
          const recapSet = new Set(data.recapEpisodes ?? []);
          const ranges = buildRangesFromEpisodeNumbers(data.totalEpisodes, fillerSet, recapSet);
          setLiveGuide({
            id: `live-${item.id}`,
            title: data.title || item.title,
            aliases: [],
            totalEpisodes: data.totalEpisodes,
            summary:
              fillerSet.size + recapSet.size > 0
                ? `${fillerSet.size + recapSet.size} von ${data.totalEpisodes} Folgen als Filler/Recap auf MyAnimeList markiert.`
                : `Keine Filler-Folgen in den geprüften ${data.totalEpisodes} Folgen gefunden ✓`,
            ranges,
          });
        }
      }
    } catch {
      // Silent graceful empty state
    } finally {
      setLiveLoading(false);
      setLiveTried(true);
    }
  };

  if (item.mediaType !== 'anime') return null;

  if (!activeGuide) {
    return (
      <div className="panel-box filler-panel">
        <div className="filler-header">
          <h2>
            <Filter size={15} /> Anime Filler-Guide
          </h2>
          <button
            type="button"
            className="btn btn--sm"
            disabled={liveLoading}
            onClick={() => void handleLoadLiveFiller()}
          >
            {liveLoading ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
            Live Filler-Check (MAL)
          </button>
        </div>
        <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
          {liveTried
            ? 'Für diesen Anime wurden aktuell keine gesonderten Filler-Einträge gemeldet — höchstwahrscheinlich komplett Canon.'
            : 'Prüfe kostenlos über MyAnimeList/Jikan, ob dieser Anime skipbare Filler- oder Recap-Folgen enthält.'}
        </p>
      </div>
    );
  }

  const savings = computeFillerSavings(activeGuide, watchedEpisodes, item.runtimeMinutes ?? 24);
  const nextEp = watchedEpisodes + 1;
  const nextClassification = classifyEpisode(activeGuide, nextEp);
  const nextCanon = findNextCanonEpisode(activeGuide, watchedEpisodes);
  const isNextSkipable =
    nextClassification?.type === 'filler' && !nextClassification.worthWatching && nextCanon && nextCanon > nextEp;

  const checkNum = Number.parseInt(checkEpInput, 10);
  const checkedRange = Number.isFinite(checkNum) ? classifyEpisode(activeGuide, checkNum) : null;

  const visibleRanges = activeGuide.ranges.filter((r) => {
    if (filter === 'canon') return r.type === 'canon' || r.type === 'anime_canon' || r.type === 'mixed';
    if (filter === 'filler') return r.type === 'filler';
    if (filter === 'worth') return Boolean(r.worthWatching);
    return true;
  });

  const totalSpan = Math.max(1, savings.canonEps + savings.mixedOrAnimeCanonEps + savings.totalFillerEps);
  const canonPct = Math.round((savings.canonEps / totalSpan) * 100);
  const mixedPct = Math.round((savings.mixedOrAnimeCanonEps / totalSpan) * 100);
  const fillerPct = Math.max(0, 100 - canonPct - mixedPct);

  return (
    <div className="panel-box filler-panel">
      <div className="filler-header">
        <h2>
          <Filter size={15} /> Filler-Guide · {activeGuide.title}
        </h2>
        <span className="filler-badge-pct">
          {savings.fillerPercent}% Filler · ~{savings.hoursSavedTotal} Std. sparbar
        </span>
      </div>

      <p style={{ margin: '0 0 0.7rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
        {activeGuide.summary}
      </p>

      {/* Distribution bar */}
      <div className="filler-bar" aria-label="Canon vs Filler Anteil">
        {canonPct > 0 && <div className="filler-bar__seg filler-bar__seg--canon" style={{ width: `${canonPct}%` }} />}
        {mixedPct > 0 && <div className="filler-bar__seg filler-bar__seg--anime" style={{ width: `${mixedPct}%` }} />}
        {fillerPct > 0 && <div className="filler-bar__seg filler-bar__seg--filler" style={{ width: `${fillerPct}%` }} />}
      </div>
      <div className="filler-legend">
        <span>
          <i className="filler-dot filler-dot--canon" /> Canon ({savings.canonEps} F.)
        </span>
        {savings.mixedOrAnimeCanonEps > 0 && (
          <span>
            <i className="filler-dot filler-dot--anime" /> Mixed/Anime Canon ({savings.mixedOrAnimeCanonEps} F.)
          </span>
        )}
        <span>
          <i className="filler-dot filler-dot--filler" /> Skipbare Filler ({savings.totalFillerEps} F.)
        </span>
      </div>

      {/* Live next-episode check & 1-click skip */}
      {nextClassification && (
        <div className={`filler-status-callout filler-status-callout--${FILLER_TYPE_META[nextClassification.type].cssMod}`}>
          <div>
            <strong>
              Nächste Folge ({nextEp}): {FILLER_TYPE_META[nextClassification.type].label}
              {nextClassification.worthWatching ? ' ⭐ Lohnenswert' : ''}
            </strong>
            <span> — {nextClassification.arc}</span>
          </div>
          {isNextSkipable && onJumpToEpisode && nextCanon && (
            <button
              type="button"
              className="btn btn--sm btn--primary"
              onClick={() => onJumpToEpisode(nextCanon - 1)}
            >
              <FastForward size={13} /> Filler überspringen → F.{nextCanon}
            </button>
          )}
        </div>
      )}

      {/* Episode Checker + Filter Chips */}
      <div className="filler-tools-row">
        <div className="filler-checker">
          <Search size={13} />
          <label htmlFor={`ep-check-${item.id}`} style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Folge prüfen:
          </label>
          <input
            id={`ep-check-${item.id}`}
            type="number"
            min={1}
            max={activeGuide.totalEpisodes}
            className="input input--compact"
            value={checkEpInput}
            onChange={(e) => setCheckEpInput(e.target.value)}
          />
          {checkedRange && (
            <span className={`filler-pill filler-pill--${FILLER_TYPE_META[checkedRange.type].cssMod}`}>
              {FILLER_TYPE_META[checkedRange.type].shortLabel}
              {checkedRange.worthWatching ? ' ⭐' : ''} · {checkedRange.arc}
            </span>
          )}
        </div>

        <div className="filler-filters" role="group" aria-label="Filler-Bereiche filtern">
          {(
            [
              ['all', 'Alle'],
              ['canon', 'Canon'],
              ['filler', 'Nur Filler'],
              ['worth', 'Lohnenswert ⭐'],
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
      </div>

      {activeGuide.proTip && (
        <p className="filler-protip">
          <Star size={13} fill="var(--gold)" color="var(--gold)" /> {activeGuide.proTip}
        </p>
      )}

      {/* Ranges List */}
      <div className="filler-ranges-list">
        {visibleRanges.map((r, idx) => {
          const meta = FILLER_TYPE_META[r.type];
          const spanLabel = r.from === r.to ? `Folge ${r.from}` : `Folge ${r.from}–${r.to}`;
          const isCurrent = watchedEpisodes + 1 >= r.from && watchedEpisodes + 1 <= r.to;
          return (
            <div key={`${r.from}-${r.to}-${idx}`} className={`filler-range-row ${isCurrent ? 'filler-range-row--active' : ''}`}>
              <span className="filler-range-ep">{spanLabel}</span>
              <span className={`filler-pill filler-pill--${meta.cssMod}`}>
                {meta.shortLabel}
                {r.worthWatching ? ' ⭐' : ''}
              </span>
              <div className="filler-range-arc">
                <strong>{r.arc}</strong>
                {r.note && <span>{r.note}</span>}
              </div>
              {onJumpToEpisode && r.type !== 'filler' && r.from > watchedEpisodes + 1 && (
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => onJumpToEpisode(r.from - 1)}
                  title={`Fortschritt bis Folge ${r.from - 1} setzen`}
                >
                  Hier starten
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
