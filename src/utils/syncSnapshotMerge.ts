import type { AppSettings, CustomList, WatchlistEntry } from '../types/media';
import {
  collectDuplicateCandidateIndexes,
  dedupeWatchlistEntries,
  isSameMediaItem,
  registerDuplicateIndex,
} from './dedupe';

export interface CloudSyncProfile {
  displayName?: string;
  createdAt?: string;
}

export interface CloudSyncSnapshot {
  version: number;
  updatedAt: string;
  entries: WatchlistEntry[];
  customLists: CustomList[];
  topFourIds: string[];
  deletedIds?: Record<string, string>;
  settings?: Partial<AppSettings>;
  profile?: CloudSyncProfile;
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

/** Liegt in `deletedIds`: Zeitpunkt der letzten Top-4-Änderung (auch „geleert“). */
export const TOP_FOUR_STAMP_KEY = 'meta:top4';

/** Vom Nutzer leerbare Felder: beim selben Eintrag gilt auch „entfernt“ des neueren Stands. */
const CLEARABLE_FIELDS = [
  'userRating',
  'notes',
  'watchedAt',
  'favorite',
  'currentSeason',
  'currentEpisodeInSeason',
  'episodeNumberingMode',
] as const;

function parseTime(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function pruneTombstones(raw?: Record<string, string>): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const cutoff = Date.now() - NINETY_DAYS_MS;
  const out: Record<string, string> = {};
  for (const [id, iso] of Object.entries(raw)) {
    if (typeof iso !== 'string') continue;
    const ms = parseTime(iso);
    if (ms >= cutoff) {
      out[id] = iso;
    }
  }
  return out;
}

export function sanitizeSyncSettings(
  settings?: Partial<AppSettings>,
  includeApiKeys = false,
): Partial<AppSettings> | undefined {
  if (!settings || typeof settings !== 'object') return undefined;
  const copy: Partial<AppSettings> = { ...settings };
  // Never propagate device-specific pairing credentials or desktop tray flags over cloud
  delete copy.cloudSyncCode;
  delete copy.cloudSyncEnabled;
  delete copy.cloudSyncUrl;
  delete copy.cloudSyncLastAt;
  delete copy.cloudSyncIncludeApiKeys;
  delete copy.desktopTrayEnabled;
  delete copy.desktopNotificationsEnabled;
  delete copy.globalRollyShortcutEnabled;
  if (!includeApiKeys) {
    delete copy.tmdbApiKey;
    delete copy.omdbApiKey;
    delete copy.geminiApiKey;
  }
  return copy;
}

function mergeTwoEntries(a: WatchlistEntry, b: WatchlistEntry): WatchlistEntry {
  const ta = parseTime(a.updatedAt || a.addedAt);
  const tb = parseTime(b.updatedAt || b.addedAt);
  const newer = tb > ta ? b : a;
  const older = newer === b ? a : b;
  const merged: WatchlistEntry = {
    ...older,
    ...newer,
    id: a.id,
    posterUrl: newer.posterUrl || older.posterUrl,
    backdropUrl: newer.backdropUrl || older.backdropUrl,
    summaryDe: newer.summaryDe || older.summaryDe,
    overview: newer.overview || older.overview,
    facts: newer.facts ?? older.facts,
    ratings: { ...(older.ratings ?? {}), ...(newer.ratings ?? {}) },
    providers: newer.providers?.length ? newer.providers : older.providers ?? [],
    genres: newer.genres?.length ? newer.genres : older.genres ?? [],
  };
  // `undefined` fehlt im JSON und würde sonst vom älteren Stand wieder aufgefüllt
  if (a.id === b.id && ta !== tb) {
    for (const field of CLEARABLE_FIELDS) {
      if (newer[field] === undefined) delete merged[field];
    }
  }
  return merged;
}

export function mergeCloudSnapshots(
  local: CloudSyncSnapshot,
  remote: CloudSyncSnapshot | null | undefined,
  options?: { includeApiKeys?: boolean },
): CloudSyncSnapshot {
  const includeApiKeys = Boolean(options?.includeApiKeys);
  if (!remote) {
    return {
      ...local,
      deletedIds: pruneTombstones(local.deletedIds),
      settings: sanitizeSyncSettings(local.settings, includeApiKeys),
    };
  }

  // 1. Merge deletedIds tombstones (newest deletion timestamp wins)
  const mergedDeleted = pruneTombstones(remote.deletedIds);
  for (const [id, iso] of Object.entries(pruneTombstones(local.deletedIds))) {
    if (!mergedDeleted[id] || parseTime(iso) > parseTime(mergedDeleted[id])) {
      mergedDeleted[id] = iso;
    }
  }

  // 2. Merge entries (match by exact id or media identity; newest updatedAt wins)
  // Indexed lookup instead of O(n²) findIndex scans — the scans exceeded the
  // Worker free-plan CPU budget on large libraries (503 / error 1102).
  const mergedList: WatchlistEntry[] = [];
  const byIdIdx = new Map<string, number>();
  const byExternalIdIdx = new Map<string, number>();
  const byTitleKeyIdx = new Map<string, number[]>();
  const pushEntry = (incoming: WatchlistEntry) => {
    if (!incoming?.id || !incoming.title) return;
    const exactIdx = byIdIdx.get(incoming.id);
    if (exactIdx !== undefined) {
      mergedList[exactIdx] = mergeTwoEntries(mergedList[exactIdx], incoming);
      registerDuplicateIndex(mergedList[exactIdx], exactIdx, byIdIdx, byExternalIdIdx, byTitleKeyIdx);
      return;
    }
    const candidates = collectDuplicateCandidateIndexes(incoming, byIdIdx, byExternalIdIdx, byTitleKeyIdx);
    const mediaIdx = candidates.find((idx) => isSameMediaItem(mergedList[idx], incoming));
    if (mediaIdx !== undefined) {
      mergedList[mediaIdx] = mergeTwoEntries(mergedList[mediaIdx], incoming);
      registerDuplicateIndex(mergedList[mediaIdx], mediaIdx, byIdIdx, byExternalIdIdx, byTitleKeyIdx);
      return;
    }
    registerDuplicateIndex(incoming, mergedList.length, byIdIdx, byExternalIdIdx, byTitleKeyIdx);
    mergedList.push(incoming);
  };

  for (const e of remote.entries ?? []) pushEntry(e);
  for (const e of local.entries ?? []) pushEntry(e);

  // 3. Filter deleted tombstones unless entry was modified AFTER deletion
  const surviving = mergedList.filter((entry) => {
    const delIso = mergedDeleted[entry.id];
    if (!delIso) return true;
    const entryMs = parseTime(entry.updatedAt || entry.addedAt);
    const delMs = parseTime(delIso);
    if (entryMs > delMs) {
      delete mergedDeleted[entry.id];
      return true;
    }
    return false;
  });

  const { entries: cleanedEntries } = dedupeWatchlistEntries(surviving);
  const validIds = new Set(cleanedEntries.map((e) => e.id));

  // 4. Merge custom lists by id + updatedAt
  const listMap = new Map<string, CustomList>();
  for (const list of [...(remote.customLists ?? []), ...(local.customLists ?? [])]) {
    if (!list?.id) continue;
    const deletedAt = mergedDeleted[list.id];
    if (deletedAt && parseTime(list.updatedAt) <= parseTime(deletedAt)) continue;
    const existing = listMap.get(list.id);
    if (!existing || parseTime(list.updatedAt) >= parseTime(existing.updatedAt)) {
      listMap.set(list.id, {
        ...list,
        itemIds: (list.itemIds ?? []).filter((id) => !mergedDeleted[id] && validIds.has(id)),
      });
    }
  }

  // 5. Pick Top 4 from newer snapshot (or non-empty fallback)
  const localMs = parseTime(local.updatedAt);
  const remoteMs = parseTime(remote.updatedAt);
  const localTopStamp = parseTime(local.deletedIds?.[TOP_FOUR_STAMP_KEY]);
  const remoteTopStamp = parseTime(remote.deletedIds?.[TOP_FOUR_STAMP_KEY]);
  const preferredTop4 =
    localTopStamp !== remoteTopStamp
      ? (localTopStamp > remoteTopStamp ? local.topFourIds : remote.topFourIds)
      : remoteMs > localMs
      ? (remote.topFourIds?.length ? remote.topFourIds : local.topFourIds)
      : (local.topFourIds?.length ? local.topFourIds : remote.topFourIds);
  const topFourIds = (preferredTop4 ?? [])
    .filter((id) => !mergedDeleted[id] && validIds.has(id))
    .slice(0, 4);

  // 6. Merge sanitized settings (newer snapshot overrides older)
  const localSettings = sanitizeSyncSettings(local.settings, includeApiKeys);
  const remoteSettings = sanitizeSyncSettings(remote.settings, includeApiKeys);
  const mergedSettings =
    remoteMs > localMs
      ? { ...(localSettings ?? {}), ...(remoteSettings ?? {}) }
      : { ...(remoteSettings ?? {}), ...(localSettings ?? {}) };

  // 7. Merge profile (older createdAt wins, newer displayName wins — including explicit clear '')
  const localName =
    local.profile?.displayName !== undefined ? local.profile.displayName.trim() : undefined;
  const remoteName =
    remote.profile?.displayName !== undefined ? remote.profile.displayName.trim() : undefined;
  const mergedDisplayName =
    remoteMs > localMs
      ? remoteName !== undefined
        ? remoteName
        : localName
      : localName !== undefined
        ? localName
        : remoteName;

  const localCreated = parseTime(local.profile?.createdAt);
  const remoteCreated = parseTime(remote.profile?.createdAt);
  let mergedCreatedAt: string | undefined;
  if (localCreated && remoteCreated) {
    mergedCreatedAt = localCreated <= remoteCreated ? local.profile?.createdAt : remote.profile?.createdAt;
  } else {
    mergedCreatedAt = remote.profile?.createdAt || local.profile?.createdAt;
  }

  const mergedProfile: CloudSyncProfile | undefined =
    mergedDisplayName !== undefined || mergedCreatedAt
      ? {
          ...(mergedDisplayName !== undefined ? { displayName: mergedDisplayName } : {}),
          ...(mergedCreatedAt ? { createdAt: mergedCreatedAt } : {}),
        }
      : undefined;

  return {
    version: Math.max(local.version || 2, remote.version || 2),
    updatedAt: new Date(Math.max(localMs, remoteMs, Date.now())).toISOString(),
    entries: cleanedEntries,
    customLists: Array.from(listMap.values()),
    topFourIds,
    deletedIds: mergedDeleted,
    settings: Object.keys(mergedSettings).length > 0 ? mergedSettings : undefined,
    ...(mergedProfile ? { profile: mergedProfile } : {}),
  };
}

/** JSON mit sortierten Schlüsseln; `undefined` entfällt wie bei `JSON.stringify`. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/** Inhaltlicher Fingerabdruck ohne Zeitstempel und Reihenfolge: gleich = nichts hochzuladen. */
export function snapshotFingerprint(snap: CloudSyncSnapshot, includeApiKeys = false): string {
  const byId = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id.localeCompare(b.id));
  return stableJson({
    entries: byId(snap.entries ?? []),
    customLists: byId(snap.customLists ?? []),
    topFourIds: snap.topFourIds ?? [],
    deletedIds: snap.deletedIds ?? {},
    settings: sanitizeSyncSettings(snap.settings, includeApiKeys) ?? {},
    displayName: snap.profile?.displayName?.trim() ?? '',
  });
}
