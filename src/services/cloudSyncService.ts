import {
  mergeCloudSnapshots,
  sanitizeSyncSettings,
  type CloudSyncProfile,
  type CloudSyncSnapshot,
} from '../utils/syncSnapshotMerge';

export { mergeCloudSnapshots, sanitizeSyncSettings, type CloudSyncProfile, type CloudSyncSnapshot };

export const DEFAULT_CLOUD_SYNC_URL = 'https://app.kinovault.workers.dev';

const LEGACY_CLOUD_SYNC_URLS = new Set([
  'https://kinovault-sync.workers.dev',
  'https://kinovault.leon54.workers.dev',
]);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSyncCode(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `KV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

export function normalizeUserToken(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, '');
  const alnum = trimmed.replace(/[^A-Z0-9]/g, '');
  if (alnum.length === 18 && alnum.startsWith('KV')) {
    const body = alnum.slice(2);
    return `KV-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}`;
  }
  return trimmed;
}

export function isValidUserToken(raw: string): boolean {
  const normalized = normalizeUserToken(raw);
  const alnum = normalized.replace(/[^A-Z0-9]/g, '');
  return normalized.length >= 12 && normalized.length <= 128 && alnum.length >= 12;
}

export function maskUserToken(token: string): string {
  const normalized = normalizeUserToken(token);
  if (normalized.length <= 6) return '••••••';
  const tail = normalized.slice(-4);
  if (normalized.startsWith('KV-') && normalized.length >= 22) {
    return `KV-••••-••••-••••-${tail}`;
  }
  return `${normalized.slice(0, 3)}••••${tail}`;
}

export function formatShortToken(token: string): string {
  const normalized = normalizeUserToken(token);
  if (normalized.length <= 8) return normalized;
  return `KV-…${normalized.slice(-4)}`;
}

export function normalizeCloudUrl(url?: string): string {
  const clean = (url || DEFAULT_CLOUD_SYNC_URL).trim().replace(/\/+$/, '');
  if (LEGACY_CLOUD_SYNC_URLS.has(clean)) return DEFAULT_CLOUD_SYNC_URL;
  return clean || DEFAULT_CLOUD_SYNC_URL;
}

export function buildPairingUrl(baseUrl: string, syncCode: string): string {
  const cleanBase = normalizeCloudUrl(baseUrl);
  return `${cleanBase}/#login=${encodeURIComponent(normalizeUserToken(syncCode))}`;
}

function resolveApiEndpoint(baseUrl: string, path: string): string {
  const cleanBase = normalizeCloudUrl(baseUrl);
  if (typeof window !== 'undefined' && window.location.origin === cleanBase) {
    return path;
  }
  return `${cleanBase}${path}`;
}

function resolveSyncEndpoint(baseUrl: string): string {
  return resolveApiEndpoint(baseUrl, '/api/sync');
}

export async function pullCloudSnapshot(
  baseUrl: string,
  syncCode: string,
): Promise<{ exists: boolean; snapshot?: CloudSyncSnapshot }> {
  const cleanCode = normalizeUserToken(syncCode);
  if (!cleanCode) {
    throw new Error('Kein Sync-Code angegeben.');
  }

  const res = await fetch(resolveSyncEndpoint(baseUrl), {
    method: 'GET',
    headers: {
      'X-KinoVault-Sync-Key': cleanCode,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Cloud-Pull fehlgeschlagen (HTTP ${res.status}).`);
  }

  return (await res.json()) as { exists: boolean; snapshot?: CloudSyncSnapshot };
}

export async function pushCloudSnapshot(
  baseUrl: string,
  syncCode: string,
  snapshot: CloudSyncSnapshot,
  includeApiKeys = false,
): Promise<CloudSyncSnapshot> {
  const cleanCode = normalizeUserToken(syncCode);
  if (!cleanCode) {
    throw new Error('Kein Sync-Code angegeben.');
  }

  const sanitized: CloudSyncSnapshot = {
    ...snapshot,
    settings: sanitizeSyncSettings(snapshot.settings, includeApiKeys),
  };

  const res = await fetch(resolveSyncEndpoint(baseUrl), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-KinoVault-Sync-Key': cleanCode,
      Accept: 'application/json',
    },
    body: JSON.stringify({ snapshot: sanitized, includeApiKeys }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Cloud-Push fehlgeschlagen (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { ok?: boolean; snapshot?: CloudSyncSnapshot };
  return data.snapshot ?? sanitized;
}

export interface CloudAccountCheckResult {
  exists: boolean;
  userId: string;
  profile?: CloudSyncProfile;
  itemCount?: number;
  listCount?: number;
  updatedAt?: string;
  snapshot?: CloudSyncSnapshot;
}

export async function fetchCloudAccount(
  baseUrl: string,
  token: string,
): Promise<CloudAccountCheckResult> {
  const cleanToken = normalizeUserToken(token);
  if (!isValidUserToken(cleanToken)) {
    throw new Error('Ungültiges User-Token (mindestens 12 Zeichen erforderlich).');
  }

  const res = await fetch(resolveApiEndpoint(baseUrl, '/api/account'), {
    method: 'GET',
    headers: {
      'X-KinoVault-Token': cleanToken,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Account-Prüfung fehlgeschlagen (HTTP ${res.status}).`);
  }

  return (await res.json()) as CloudAccountCheckResult;
}

export async function registerCloudAccount(
  baseUrl: string,
  token: string,
  payload?: {
    displayName?: string;
    snapshot?: CloudSyncSnapshot;
    includeApiKeys?: boolean;
  },
): Promise<{ ok: boolean; userId: string; profile: CloudSyncProfile; snapshot: CloudSyncSnapshot }> {
  const cleanToken = normalizeUserToken(token);
  if (!isValidUserToken(cleanToken)) {
    throw new Error('Ungültiges User-Token.');
  }

  const sanitizedSnapshot = payload?.snapshot
    ? {
        ...payload.snapshot,
        settings: sanitizeSyncSettings(payload.snapshot.settings, Boolean(payload.includeApiKeys)),
      }
    : undefined;

  const res = await fetch(resolveApiEndpoint(baseUrl, '/api/account/register'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-KinoVault-Token': cleanToken,
      Accept: 'application/json',
    },
    body: JSON.stringify({
      displayName: payload?.displayName,
      snapshot: sanitizedSnapshot,
      includeApiKeys: Boolean(payload?.includeApiKeys),
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Account-Registrierung fehlgeschlagen (HTTP ${res.status}).`);
  }

  return (await res.json()) as {
    ok: boolean;
    userId: string;
    profile: CloudSyncProfile;
    snapshot: CloudSyncSnapshot;
  };
}

export async function rotateCloudAccountToken(
  baseUrl: string,
  oldToken: string,
  newToken: string,
): Promise<{ ok: boolean; userId: string; profile: CloudSyncProfile; snapshot: CloudSyncSnapshot }> {
  const cleanOld = normalizeUserToken(oldToken);
  const cleanNew = normalizeUserToken(newToken);
  if (!isValidUserToken(cleanOld) || !isValidUserToken(cleanNew)) {
    throw new Error('Ungültiges Token-Format.');
  }

  const res = await fetch(resolveApiEndpoint(baseUrl, '/api/account/rotate'), {
    method: 'POST',
    headers: {
      'X-KinoVault-Token': cleanOld,
      'X-KinoVault-New-Token': cleanNew,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Token-Rotation fehlgeschlagen (HTTP ${res.status}).`);
  }

  return (await res.json()) as {
    ok: boolean;
    userId: string;
    profile: CloudSyncProfile;
    snapshot: CloudSyncSnapshot;
  };
}

export async function deleteCloudAccount(
  baseUrl: string,
  token: string,
): Promise<{ ok: boolean; deleted: boolean; userId: string }> {
  const cleanToken = normalizeUserToken(token);
  if (!isValidUserToken(cleanToken)) {
    throw new Error('Ungültiges User-Token.');
  }

  const res = await fetch(resolveApiEndpoint(baseUrl, '/api/account'), {
    method: 'DELETE',
    headers: {
      'X-KinoVault-Token': cleanToken,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Cloud-Account konnte nicht gelöscht werden (HTTP ${res.status}).`);
  }

  return (await res.json()) as { ok: boolean; deleted: boolean; userId: string };
}
