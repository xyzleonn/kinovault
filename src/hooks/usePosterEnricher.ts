import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, WatchlistEntry } from '../types/media';
import { resolvePosterForEntry } from '../services/posterEnricher';

const MAX_CONCURRENCY = 4;

/**
 * Automatically resolves missing poster images (e.g. from Letterboxd ZIP/CSV imports
 * or public watchlist sync) with viewport-first priority and polite background loading.
 */
export function usePosterEnricher(
  entries: WatchlistEntry[],
  settings: AppSettings,
  onPatchEntry: (id: string, patch: Partial<WatchlistEntry>) => void,
) {
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onPatchRef = useRef(onPatchEntry);
  onPatchRef.current = onPatchEntry;

  const attemptedRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<Set<string>>(new Set());
  const priorityQueueRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  const [inFlightCount, setInFlightCount] = useState(0);

  const missingCount = entries.filter(
    (e) => !e.posterUrl && !attemptedRef.current.has(e.id),
  ).length;

  const pump = useCallback(() => {
    if (!mountedRef.current) return;

    while (inFlightRef.current.size < MAX_CONCURRENCY) {
      // 1. Prefer viewport-prioritized IDs first
      let nextEntry: WatchlistEntry | undefined;
      while (priorityQueueRef.current.length > 0 && !nextEntry) {
        const candidateId = priorityQueueRef.current.shift()!;
        if (attemptedRef.current.has(candidateId) || inFlightRef.current.has(candidateId)) {
          continue;
        }
        const found = entriesRef.current.find((e) => e.id === candidateId && !e.posterUrl);
        if (found) nextEntry = found;
      }

      // 2. Otherwise pick next unattempted missing-poster entry in background
      if (!nextEntry) {
        nextEntry = entriesRef.current.find(
          (e) => !e.posterUrl && !attemptedRef.current.has(e.id) && !inFlightRef.current.has(e.id),
        );
      }

      if (!nextEntry) break;

      const target = nextEntry;
      inFlightRef.current.add(target.id);
      attemptedRef.current.add(target.id);
      setInFlightCount(inFlightRef.current.size);

      resolvePosterForEntry(target, settingsRef.current)
        .then((patch) => {
          if (!mountedRef.current) return;
          if (patch && patch.posterUrl) {
            onPatchRef.current(target.id, patch);
          }
        })
        .catch(() => {
          // Ignore individual lookup failures gracefully
        })
        .finally(() => {
          inFlightRef.current.delete(target.id);
          if (mountedRef.current) {
            setInFlightCount(inFlightRef.current.size);
            // Gentle pacing so upstream stays responsive
            setTimeout(() => pump(), 90);
          }
        });
    }
  }, []);

  // Re-trigger pump whenever entries change (e.g. after ZIP import or Letterboxd sync)
  useEffect(() => {
    if (missingCount > 0) {
      pump();
    }
  }, [missingCount, pump]);

  // Reset attempts if user adds a TMDB API key later so previously unresolved items retry via TMDB
  useEffect(() => {
    if (settings.tmdbApiKey.trim()) {
      attemptedRef.current.clear();
      pump();
    }
  }, [settings.tmdbApiKey, pump]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const repairedRef = useRef<Set<string>>(new Set());

  const prioritizeEntry = useCallback(
    (id: string) => {
      if (attemptedRef.current.has(id) || inFlightRef.current.has(id)) return;
      if (!priorityQueueRef.current.includes(id)) {
        priorityQueueRef.current.unshift(id);
      }
      pump();
    },
    [pump],
  );

  // Self-heal entries whose saved posterUrl returned 404 (triggers once per entry per session)
  const repairBrokenPoster = useCallback(
    (id: string) => {
      if (repairedRef.current.has(id) || inFlightRef.current.has(id)) return;
      const target = entriesRef.current.find((e) => e.id === id);
      if (!target) return;
      repairedRef.current.add(id);
      inFlightRef.current.add(id);
      attemptedRef.current.add(id);

      resolvePosterForEntry({ ...target, posterUrl: undefined }, settingsRef.current)
        .then((patch) => {
          if (!mountedRef.current) return;
          if (patch?.posterUrl && patch.posterUrl !== target.posterUrl) {
            onPatchRef.current(id, patch);
          }
        })
        .catch(() => {
          // Ignore repair failures
        })
        .finally(() => {
          inFlightRef.current.delete(id);
        });
    },
    [],
  );

  return {
    prioritizeEntry,
    repairBrokenPoster,
    enrichingCount: inFlightCount + missingCount,
    isEnriching: inFlightCount > 0 || missingCount > 0,
  };
}
