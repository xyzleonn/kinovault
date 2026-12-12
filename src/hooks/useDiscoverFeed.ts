import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';
import { dedupeMediaList, isSameMediaItem } from '../utils/dedupe';

export interface DiscoverFeedEntry {
  item: MediaItem;
  reason?: string;
}

export interface DiscoverPageCursor {
  page: number;
  cursor: string | null;
}

export interface DiscoverPageResult {
  items: MediaItem[];
  nextCursor?: string | null;
  hasNextPage: boolean;
}

interface UseDiscoverFeedOptions {
  seedItems: MediaItem[];
  resetKey: string;
  initialFetchPage?: number;
  initialCursor?: string | null;
  hasMoreInitial?: boolean;
  batchSize?: number;
  maxAutoBatches?: number;
  filterItem?: (item: MediaItem) => boolean;
  scoreBatch?: (items: MediaItem[]) => DiscoverFeedEntry[];
  fetchPage?: (state: DiscoverPageCursor) => Promise<DiscoverPageResult>;
}

const COMPACT_ROWS = 2;

function resolveCssLength(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  // Fluid values (clamp/min/max/vw): measure the resolved px via a probe element.
  if (/clamp|min|max|vw|vh|%/.test(trimmed)) {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;width:${trimmed}`;
    document.body.appendChild(probe);
    const px = Number.parseFloat(getComputedStyle(probe).width);
    probe.remove();
    return Number.isFinite(px) && px > 0 ? px : fallback;
  }
  const match = trimmed.match(/^(-?\d*\.?\d+)(px|rem|em)?$/);
  if (!match) return fallback;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return fallback;
  if (match[2] === 'rem' || match[2] === 'em') {
    const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return value * rootFontSize;
  }
  return value;
}

function getRootPixelVar(name: string, fallback: number): number {
  if (typeof document === 'undefined') return fallback;
  return resolveCssLength(
    getComputedStyle(document.documentElement).getPropertyValue(name),
    fallback,
  );
}

function readRenderedGridColumns(): number | null {
  if (typeof document === 'undefined') return null;
  // The dedicated probe in App.tsx always exists and matches the content width,
  // so measuring never depends on which view (or grid) is currently mounted.
  const grid =
    document.querySelector<HTMLElement>('.main-content .grid-column-probe') ??
    document.querySelector<HTMLElement>('.main-content .media-grid');
  if (!grid) return null;
  const tracks = getComputedStyle(grid).gridTemplateColumns;
  if (!tracks || tracks === 'none') return null;
  const count = tracks.trim().split(/\s+/).filter(Boolean).length;
  return count > 0 ? count : null;
}

// Fallback for the first render, before a grid is mounted: derive the column
// count from the same CSS custom properties the grid uses.
function estimateGridColumns(): number {
  if (typeof window === 'undefined') return 6;

  const forcedColumns = getRootPixelVar('--media-grid-forced-columns', 0);
  if (forcedColumns >= 1) return Math.round(forcedColumns);

  const main = document.querySelector<HTMLElement>('.main-content');
  const minCard = getRootPixelVar('--media-grid-min-card', 195);
  const gap = getRootPixelVar('--media-grid-gap', 18.4);
  let contentWidth: number;

  if (main) {
    const style = getComputedStyle(main);
    contentWidth = main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  } else {
    contentWidth = Math.min(window.innerWidth, getRootPixelVar('--content-max-width', 1420)) - 40;
  }

  const columns = Math.floor((contentWidth + gap) / (minCard + gap));
  return Math.max(2, columns);
}

export function useDiscoverColumns(): { columns: number; isMobile: boolean } {
  const [columns, setColumns] = useState(estimateGridColumns);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const recompute = () => {
      setColumns(readRenderedGridColumns() ?? estimateGridColumns());
    };
    recompute();

    window.addEventListener('resize', recompute);
    // Split-view / browser-sidebar panes can change the visual viewport
    // without a window resize; listen there too so columns keep following.
    window.visualViewport?.addEventListener('resize', recompute);

    const main = document.querySelector<HTMLElement>('.main-content');
    let lastWidth = 0;
    const observer =
      main && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width ?? 0;
            if (width !== lastWidth) {
              lastWidth = width;
              recompute();
            }
          })
        : null;
    if (main) observer?.observe(main);

    return () => {
      window.removeEventListener('resize', recompute);
      window.visualViewport?.removeEventListener('resize', recompute);
      observer?.disconnect();
    };
  }, []);

  // The mobile layout is defined by its forced 2-column grid, so deriving
  // this from the measured grid keeps CSS as the single source of truth.
  return { columns, isMobile: columns <= 2 };
}

export function useCompactCount(): { compactCount: number; columns: number; isMobile: boolean } {
  const { columns, isMobile } = useDiscoverColumns();

  return {
    // Always fill complete grid rows instead of leaving a ragged last row.
    // Mobile keeps at least 6 cards (even when only 2 columns fit).
    compactCount: isMobile ? Math.max(6, columns * COMPACT_ROWS) : columns * COMPACT_ROWS,
    columns,
    isMobile,
  };
}

export function useDiscoverFeed({
  seedItems,
  resetKey,
  initialFetchPage = 1,
  initialCursor = null,
  hasMoreInitial = true,
  batchSize = 12,
  maxAutoBatches = 3,
  filterItem,
  scoreBatch,
  fetchPage,
}: UseDiscoverFeedOptions) {
  const { compactCount, columns } = useCompactCount();
  // Reveal/paginate in whole grid rows so no ragged row appears while expanding.
  const batchStep = useMemo(
    () => Math.ceil(batchSize / Math.max(1, columns)) * Math.max(1, columns),
    [batchSize, columns],
  );
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(compactCount + batchStep);
  const [autoBatchesUsed, setAutoBatchesUsed] = useState(0);
  const [fetchedBatches, setFetchedBatches] = useState<MediaItem[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(Boolean(fetchPage && hasMoreInitial));
  const [sentinelNode, setSentinelNode] = useState<HTMLDivElement | null>(null);

  const cursorRef = useRef<DiscoverPageCursor>({
    page: initialFetchPage,
    cursor: initialCursor,
  });
  const loadingRef = useRef(false);
  const pendingRevealRef = useRef(false);
  const autoBatchesRef = useRef(0);
  autoBatchesRef.current = autoBatchesUsed;

  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const scoreBatchRef = useRef(scoreBatch);
  scoreBatchRef.current = scoreBatch;
  const filterItemRef = useRef(filterItem);
  filterItemRef.current = filterItem;

  // Keep initial cursor synced before the user fetches page 2+
  useEffect(() => {
    if (fetchedBatches.length === 0 && !loadingRef.current && initialCursor && !cursorRef.current.cursor) {
      cursorRef.current = {
        page: initialFetchPage,
        cursor: initialCursor,
      };
    }
  }, [initialCursor, initialFetchPage, fetchedBatches.length]);

  // Reset pagination cleanly only when structural resetKey changes (region, filter tab, API key)
  useEffect(() => {
    cursorRef.current = {
      page: initialFetchPage,
      cursor: initialCursor,
    };
    setFetchedBatches([]);
    setHasMore(Boolean(fetchPageRef.current && hasMoreInitial));
    setLoadingMore(false);
    loadingRef.current = false;
    pendingRevealRef.current = false;
    setAutoBatchesUsed(0);
    setVisibleCount(compactCount + batchStep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, hasMoreInitial, compactCount, batchStep]);

  // Keep seed list scored/deduped cleanly; fetched batches remain append-only so cards never jump
  const seedEntries = useMemo<DiscoverFeedEntry[]>(() => {
    const deduped = dedupeMediaList(seedItems);
    if (scoreBatch) {
      return scoreBatch(deduped);
    }
    return deduped.map((item) => ({ item }));
  }, [seedItems, scoreBatch]);

  const fetchedEntries = useMemo<DiscoverFeedEntry[]>(() => {
    if (fetchedBatches.length === 0) return [];
    const dedupedFetched: MediaItem[] = [];
    for (const item of fetchedBatches) {
      const dupInSeed = seedEntries.some((s) => isSameMediaItem(s.item, item));
      const dupInFetched = dedupedFetched.some((d) => isSameMediaItem(d, item));
      if (!dupInSeed && !dupInFetched) {
        dedupedFetched.push(item);
      }
    }
    if (scoreBatch) {
      return scoreBatch(dedupedFetched);
    }
    return dedupedFetched.map((item) => ({ item }));
  }, [fetchedBatches, seedEntries, scoreBatch]);

  const allEntries = useMemo<DiscoverFeedEntry[]>(() => {
    return [...seedEntries, ...fetchedEntries];
  }, [seedEntries, fetchedEntries]);

  const filteredEntries = useMemo<DiscoverFeedEntry[]>(() => {
    if (!filterItem) return allEntries;
    return allEntries.filter((entry) => filterItem(entry.item));
  }, [allEntries, filterItem]);

  const allItemsSnapshotRef = useRef<MediaItem[]>([]);
  allItemsSnapshotRef.current = allEntries.map((e) => e.item);

  const fetchNextPage = useCallback(async () => {
    const loader = fetchPageRef.current;
    if (!loader || loadingRef.current) return;

    loadingRef.current = true;
    setLoadingMore(true);

    try {
      let attempts = 0;
      let moreAvailable = true;

      while (attempts < 2 && moreAvailable) {
        attempts++;
        const currentCursor = cursorRef.current;
        const res = await loader(currentCursor);

        cursorRef.current = {
          page: currentCursor.page + 1,
          cursor: res.nextCursor ?? null,
        };
        moreAvailable = res.hasNextPage;

        const existing = allItemsSnapshotRef.current;
        const fresh: MediaItem[] = [];
        for (const item of res.items) {
          const alreadyKnown =
            existing.some((e) => isSameMediaItem(e, item)) ||
            fresh.some((f) => isSameMediaItem(f, item));
          if (!alreadyKnown) {
            fresh.push(item);
          }
        }

        if (fresh.length > 0) {
          setFetchedBatches((prev) => [...prev, ...fresh]);
          break;
        }
      }

      setHasMore(moreAvailable);
      if (pendingRevealRef.current) {
        pendingRevealRef.current = false;
        setVisibleCount((v) => v + batchStep);
        setAutoBatchesUsed((b) => b + 1);
      }
    } catch {
      pendingRevealRef.current = false;
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [batchStep]);

  // Background prefetch buffer while expanded so scrolling stays instant
  useEffect(() => {
    if (!expanded || !hasMore || loadingMore || !fetchPageRef.current) return;
    const remaining = filteredEntries.length - visibleCount;
    if (remaining < 16) {
      void fetchNextPage();
    }
  }, [expanded, hasMore, loadingMore, filteredEntries.length, visibleCount, fetchNextPage]);

  const isAutoPaused = autoBatchesUsed >= maxAutoBatches;

  // Metered infinite scroll via IntersectionObserver on bottom sentinel
  useEffect(() => {
    if (!expanded || !sentinelNode || isAutoPaused) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (obsEntries) => {
        if (!obsEntries.some((e) => e.isIntersecting)) return;
        if (autoBatchesRef.current >= maxAutoBatches) return;

        if (filteredEntries.length > visibleCount) {
          setVisibleCount((v) => v + batchStep);
          setAutoBatchesUsed((b) => b + 1);
        } else if (hasMore && !loadingRef.current && fetchPageRef.current) {
          pendingRevealRef.current = true;
          void fetchNextPage();
        }
      },
      { rootMargin: '420px' },
    );

    observer.observe(sentinelNode);
    return () => observer.disconnect();
  }, [
    expanded,
    sentinelNode,
    isAutoPaused,
    maxAutoBatches,
    filteredEntries.length,
    visibleCount,
    batchStep,
    hasMore,
    fetchNextPage,
  ]);

  const expand = useCallback(() => {
    setExpanded(true);
    setAutoBatchesUsed(0);
    setVisibleCount((v) => Math.max(v, compactCount + batchStep));
    if (hasMore && filteredEntries.length < compactCount + batchStep * 2) {
      void fetchNextPage();
    }
  }, [compactCount, batchStep, hasMore, filteredEntries.length, fetchNextPage]);

  const collapse = useCallback(() => {
    setExpanded(false);
    setAutoBatchesUsed(0);
    setVisibleCount(compactCount + batchStep);
    pendingRevealRef.current = false;
  }, [compactCount, batchStep]);

  const loadMoreManual = useCallback(() => {
    setAutoBatchesUsed(0);
    if (filteredEntries.length > visibleCount) {
      setVisibleCount((v) => v + batchStep);
    } else if (hasMore && !loadingRef.current && fetchPageRef.current) {
      pendingRevealRef.current = true;
      void fetchNextPage();
    }
  }, [filteredEntries.length, visibleCount, batchStep, hasMore, fetchNextPage]);

  const visibleEntries = useMemo(() => {
    const limit = expanded ? visibleCount : compactCount;
    return filteredEntries.slice(0, limit);
  }, [expanded, filteredEntries, visibleCount, compactCount]);

  return {
    visibleEntries,
    totalAvailable: filteredEntries.length,
    expanded,
    loadingMore,
    hasMore,
    isAutoPaused,
    compactCount,
    columns,
    batchStep,
    expand,
    collapse,
    loadMoreManual,
    sentinelRef: setSentinelNode,
  };
}
