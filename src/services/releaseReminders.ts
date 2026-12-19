import type { ReleaseEvent } from '../types/media';
import { isNativeMobile } from '../utils/platform';

const API = '/api/reminders';
const STORAGE = 'kinovault:reminder-key';
const DAY = 86_400_000;

export interface ReleaseReminder {
  id: string;
  at: number;
  title: string;
  label: string;
}

export function isReminderWebApp(): boolean {
  const desktop = (window as Window & { kinovault?: { isDesktop?: boolean } }).kinovault?.isDesktop;
  return !desktop && !isNativeMobile() && window.isSecureContext;
}

export function supportsReminderPush(): boolean {
  return 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
}

export function getReleaseReminder(event: ReleaseEvent, entryId: string): ReleaseReminder | undefined {
  const at = Date.parse(event.date);
  if (!Number.isFinite(at) || at <= Date.now() || at > Date.now() + 366 * DAY) return;
  const episode = event.label.match(/(?:^|\b)(?:Folge|Episode) (\d+)/iu)?.[1];
  const season = event.label.match(/^S(\d+)/i)?.[1];
  const identity = event.isEpisode ? (episode ? `s${season ?? 0}e${episode}` : event.id) : 'release';
  const raw = new TextEncoder().encode(JSON.stringify([entryId, identity]));
  const id = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (id.length > 178) return;
  return { id: 'r_' + id, at, title: event.media.title.slice(0, 150), label: event.label.slice(0, 64) };
}

function readKey(): string | null {
  const key = localStorage.getItem(STORAGE);
  return key && /^[a-f0-9]{64}$/.test(key) ? key : null;
}

function reminderKey(): string {
  const existing = readKey();
  if (existing) return existing;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(STORAGE, key);
  return key;
}

async function command(payload: object, key: string): Promise<ReleaseReminder[]> {
  const response = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-KinoVault-Reminder-Key': key },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  const result = await response.json() as { pending?: ReleaseReminder[]; error?: string };
  if (!response.ok || !Array.isArray(result.pending)) throw new Error(result.error ?? 'unavailable');
  return result.pending;
}

export async function fetchReminderSetup(): Promise<{ publicKey: string | null; pending: ReleaseReminder[] }> {
  const config = await fetch(API, { cache: 'no-store' });
  if (!config.ok) return { publicKey: null, pending: [] };
  const { publicKey } = await config.json() as { publicKey?: string };
  const key = readKey();
  return { publicKey: publicKey || null, pending: publicKey && key ? await command({ action: 'list' }, key) : [] };
}

export async function removeReleaseReminder(id: string): Promise<ReleaseReminder[]> {
  const key = readKey();
  if (!key) throw new Error('unavailable');
  return command({ action: 'remove', id }, key);
}

export async function saveReleaseReminder(
  reminder: ReleaseReminder,
  publicKey: string,
): Promise<ReleaseReminder[]> {
  if (!supportsReminderPush()) throw new Error('unsupported');
  // Call before awaiting anything else so Safari still has the user's activation.
  const permission = Notification.permission === 'default'
    ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') throw new Error('permission');

  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error('service-worker');
  const appKey = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let sub = await registration.pushManager.getSubscription();
  if (sub) {
    const existing = sub.options.applicationServerKey;
    if (!existing || new Uint8Array(existing).some((b, i) => b !== appKey[i])
        || existing.byteLength !== appKey.length) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
  return command({ action: 'save', reminder, subscription: sub.toJSON() }, reminderKey());
}
