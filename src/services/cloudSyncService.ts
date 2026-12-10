import {
  mergeCloudSnapshots,
  sanitizeSyncSettings,
  type CloudSyncSnapshot,
} from '../utils/syncSnapshotMerge';

export { mergeCloudSnapshots, sanitizeSyncSettings, type CloudSyncSnapshot };

export const DEFAULT_CLOUD_SYNC_URL = 'https://kinovault.leon54.workers.dev';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSyncCode(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `KV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

export function normalizeCloudUrl(url?: string): string {
  const clean = (url || DEFAULT_CLOUD_SYNC_URL).trim().replace(/\/+$/, '');
  return clean || DEFAULT_CLOUD_SYNC_URL;
}

export function buildPairingUrl(baseUrl: string, syncCode: string): string {
  const cleanBase = normalizeCloudUrl(baseUrl);
  return `${cleanBase}/#sync=${encodeURIComponent(syncCode.trim())}`;
}

function resolveSyncEndpoint(baseUrl: string): string {
  const cleanBase = normalizeCloudUrl(baseUrl);
  if (typeof window !== 'undefined' && window.location.origin === cleanBase) {
    return '/api/sync';
  }
  return `${cleanBase}/api/sync`;
}

export async function pullCloudSnapshot(
  baseUrl: string,
  syncCode: string,
): Promise<{ exists: boolean; snapshot?: CloudSyncSnapshot }> {
  const cleanCode = syncCode.trim();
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
  const cleanCode = syncCode.trim();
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
