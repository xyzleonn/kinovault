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

export function useCompactCount(): { compactCount: number; isMobile: boolean } {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 768px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(max-width: 768px)');
    const onChange = () => setIsMobile(mql.matches);
    onChange();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return {
    compactCount: isMobile ? 6 : 10,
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
  const { compactCount, isMobile } = useCompactCount();
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(compactCount + batchSize);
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
    setVisibleCount(compactCount + batchSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, hasMoreInitial, compactCount, batchSize]);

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
        setVisibleCount((v) => v + batchSize);
        setAutoBatchesUsed((b) => b + 1);
      }
    } catch {
      pendingRevealRef.current = false;
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [batchSize]);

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
          setVisibleCount((v) => v + batchSize);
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
    batchSize,
    hasMore,
    fetchNextPage,
  ]);

  const expand = useCallback(() => {
    setExpanded(true);
    setAutoBatchesUsed(0);
    setVisibleCount((v) => Math.max(v, compactCount + batchSize));
    if (hasMore && filteredEntries.length < compactCount + batchSize * 2) {
      void fetchNextPage();
    }
  }, [compactCount, batchSize, hasMore, filteredEntries.length, fetchNextPage]);

  const collapse = useCallback(() => {
    setExpanded(false);
    setAutoBatchesUsed(0);
    setVisibleCount(compactCount + batchSize);
    pendingRevealRef.current = false;
  }, [compactCount, batchSize]);

  const loadMoreManual = useCallback(() => {
    setAutoBatchesUsed(0);
    if (filteredEntries.length > visibleCount) {
      setVisibleCount((v) => v + batchSize);
    } else if (hasMore && !loadingRef.current && fetchPageRef.current) {
      pendingRevealRef.current = true;
      void fetchNextPage();
    }
  }, [filteredEntries.length, visibleCount, batchSize, hasMore, fetchNextPage]);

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
    isMobile,
    expand,
    collapse,
    loadMoreManual,
    sentinelRef: setSentinelNode,
  };
}
