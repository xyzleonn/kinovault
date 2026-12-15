import {
  DEFAULT_CLOUD_SYNC_URL,
  normalizeCloudUrl,
  normalizeUserToken,
} from './cloudSyncService';
import { setActiveStorageUserId } from './storage';
import { tr } from '../utils/i18n';

export interface UserSession {
  token: string;
  userId: string;
  displayName: string;
  createdAt: string;
  cloudUrl: string;
}

const AUTH_SESSION_KEY = 'kinovault:auth:session-v1';
const MIGRATED_FLAG_KEY = 'kinovault:migrated-v1';

const LEGACY_KEYS = [
  { legacy: 'kinovault-entries-v1', suffix: 'entries' },
  { legacy: 'kinovault-settings-v1', suffix: 'settings' },
  { legacy: 'kinovault-deleted-v1', suffix: 'deleted' },
  { legacy: 'kinovault-lists-v1', suffix: 'lists' },
  { legacy: 'kinovault-top4-v1', suffix: 'top4' },
  { legacy: 'kinovault-sort-v1', suffix: 'sort' },
] as const;

function fallbackHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`.slice(0, 12);
}

export async function computeUserId(token: string): Promise<string> {
  const normalized = normalizeUserToken(token);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(normalized),
    );
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `u_${hex.slice(0, 12)}`;
  }
  return `u_${fallbackHashHex(normalized)}`;
}

export function loadStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (!parsed?.token || !parsed?.userId) return null;
    return {
      token: normalizeUserToken(parsed.token),
      userId: String(parsed.userId),
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      cloudUrl: normalizeCloudUrl(parsed.cloudUrl || DEFAULT_CLOUD_SYNC_URL),
    };
  } catch {
    return null;
  }
}

export function saveStoredSession(session: UserSession): void {
  try {
    const normalized: UserSession = {
      ...session,
      token: normalizeUserToken(session.token),
      displayName: session.displayName.trim().slice(0, 32),
      cloudUrl: normalizeCloudUrl(session.cloudUrl),
    };
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasLegacyLocalData(): boolean {
  try {
    const entriesRaw = localStorage.getItem('kinovault-entries-v1');
    if (entriesRaw) {
      const parsed = JSON.parse(entriesRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    }
    const listsRaw = localStorage.getItem('kinovault-lists-v1');
    if (listsRaw) {
      const parsed = JSON.parse(listsRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    }
    const top4Raw = localStorage.getItem('kinovault-top4-v1');
    if (top4Raw) {
      const parsed = JSON.parse(top4Raw);
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    }
    const settingsRaw = localStorage.getItem('kinovault-settings-v1');
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw) as { cloudSyncCode?: string; letterboxdUsername?: string };
      if (parsed?.cloudSyncCode?.trim() || parsed?.letterboxdUsername?.trim()) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function readLegacySyncCode(): string {
  try {
    const raw = localStorage.getItem('kinovault-settings-v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { cloudSyncCode?: string };
    return typeof parsed?.cloudSyncCode === 'string' ? parsed.cloudSyncCode.trim() : '';
  } catch {
    return '';
  }
}

export function migrateLegacyDataToUser(userId: string): void {
  try {
    for (const { legacy, suffix } of LEGACY_KEYS) {
      const targetKey = `kinovault:u:${userId}:${suffix}`;
      const existingLegacy = localStorage.getItem(legacy);
      if (existingLegacy !== null && localStorage.getItem(targetKey) === null) {
        localStorage.setItem(targetKey, existingLegacy);
      }
      localStorage.removeItem(legacy);
    }
    localStorage.setItem('kinovault-cleaned-v1', 'done');
    localStorage.setItem(MIGRATED_FLAG_KEY, userId);
  } catch {
    // Ignore storage errors
  }
}

export function migrateAnonymousDataToUser(userId: string): void {
  if (!userId) return;
  try {
    for (const suffix of ['entries', 'settings', 'deleted', 'lists', 'top4', 'sort', 'sync-updated-at']) {
      const sourceKey = `kinovault:anon:${suffix}`;
      const targetKey = `kinovault:u:${userId}:${suffix}`;
      const value = localStorage.getItem(sourceKey);
      if (value !== null) {
        localStorage.setItem(targetKey, value);
        localStorage.removeItem(sourceKey);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function migrateUserScopedData(fromUserId: string, toUserId: string): void {
  if (!fromUserId || !toUserId || fromUserId === toUserId) return;
  try {
    const suffixes = ['entries', 'settings', 'deleted', 'lists', 'top4', 'sort', 'sync-updated-at'];
    for (const suffix of suffixes) {
      const oldKey = `kinovault:u:${fromUserId}:${suffix}`;
      const newKey = `kinovault:u:${toUserId}:${suffix}`;
      const val = localStorage.getItem(oldKey);
      if (val !== null) {
        localStorage.setItem(newKey, val);
        localStorage.removeItem(oldKey);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearUserScopedLocalData(userId: string): void {
  if (!userId) return;
  try {
    const prefix = `kinovault:u:${userId}:`;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function activateSessionStorage(session: UserSession | null): void {
  setActiveStorageUserId(session ? session.userId : null);
}

export function downloadRecoveryTokenFile(session: UserSession): void {
  const loginUrl = `${normalizeCloudUrl(session.cloudUrl)}/#login=${encodeURIComponent(session.token)}`;
  const lines = [
    '====================================================',
    tr('  KinoVault — Persönliches User-Token (Recovery-Key)', '  KinoVault — Personal user token (recovery key)'),
    '====================================================',
    '',
    `User-Token:   ${session.token}`,
    `User-ID:      ${session.userId}`,
    ...(session.displayName ? [tr(`Anzeigename:  ${session.displayName}`, `Display name: ${session.displayName}`)] : []),
    tr(
      `Erstellt am:  ${new Date(session.createdAt).toLocaleString('de-DE')}`,
      `Created:      ${new Date(session.createdAt).toLocaleString('en-GB')}`,
    ),
    tr(`Direkt-Login: ${loginUrl}`, `Direct login: ${loginUrl}`),
    '',
    tr('WICHTIG:', 'IMPORTANT:'),
    tr('- KinoVault nutzt keine E-Mail-Adresse und kein Passwort.', '- KinoVault uses no email address and no password.'),
    tr('- Dieses Token ist der einzige Schlüssel zu deiner Watchlist,', '- This token is the only key to your watchlist,'),
    tr('  deinen Bewertungen, Listen und Einstellungen in der Cloud.', '  ratings, lists and settings in the cloud.'),
    tr('- Bewahre diese Datei sicher auf (z. B. im Passwort-Manager).', '- Keep this file safe (e.g. in a password manager).'),
    tr('- Teile dein Token niemals öffentlich mit anderen Personen.', '- Never share your token publicly with other people.'),
    '',
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `KinoVault-Recovery-Token-${session.userId}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}
