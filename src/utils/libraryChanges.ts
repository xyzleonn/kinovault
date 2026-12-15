import type { CustomList, WatchlistEntry } from '../types/media';
import { isSameMediaItem } from './dedupe';

/**
 * Bewusstes Wiederherstellen (Import, Backup, Rückgängig): Elemente mit Lösch-Markierung
 * bekommen ein neues `updatedAt`, sonst entfernt der nächste Merge sie wieder.
 */
export function reviveDeleted<T extends WatchlistEntry | CustomList>(
  items: T[],
  deletedIds: Record<string, string>,
  now = new Date().toISOString(),
): T[] {
  return items.map((item) => (deletedIds[item.id] ? { ...item, updatedAt: now } : item));
}

/**
 * Mischt das Ergebnis eines Hintergrund-Imports in den aktuellen Stand. `base` ist der Stand
 * beim Start: seitdem geänderte oder gelöschte Einträge bleiben unangetastet.
 */
export function applySyncResult(
  current: WatchlistEntry[],
  base: WatchlistEntry[],
  result: WatchlistEntry[],
  deletedIds: Record<string, string>,
): WatchlistEntry[] {
  const baseById = new Map(base.map((e) => [e.id, e]));
  const resultById = new Map(result.map((e) => [e.id, e]));
  let changed = false;
  const kept = current.map((entry) => {
    const next = resultById.get(entry.id);
    if (!next || next === entry || baseById.get(entry.id) !== entry) return entry;
    changed = true;
    return next;
  });
  const added = result.filter(
    (e) => !baseById.has(e.id) && !deletedIds[e.id] && !current.some((c) => isSameMediaItem(c, e)),
  );
  return changed || added.length > 0 ? [...added, ...kept] : current;
}

/** Stempelt `updatedAt` nur, wenn sich inhaltlich etwas geändert hat; sonst bleibt `previous`. */
export function stampIfChanged(previous: WatchlistEntry, next: WatchlistEntry, now: string): WatchlistEntry {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]) as Set<keyof WatchlistEntry>;
  keys.delete('updatedAt');
  for (const key of keys) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) return { ...next, updatedAt: now };
  }
  return previous;
}
