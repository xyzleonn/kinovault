import * as WebPush from '@portable/web-push';
import { DurableObject } from 'cloudflare:workers';

export interface PushEnv {
  PUSH_PUBLIC_KEY?: string;
  PUSH_PRIVATE_KEY?: string;
  PUSH_SUBJECT?: string;
}

type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
type Reminder = { id: string; at: number; title: string; label: string };
type State = { subscription?: Subscription; pending: Reminder[]; sent: Record<string, number> };
type Command =
  | { action: 'list' }
  | { action: 'remove'; id: string }
  | { action: 'save'; subscription: Subscription; reminder: Reminder };
const DAY = 86_400_000;
const LIMIT = 20;
const MAX_BODY_BYTES = 4096;
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^r_[a-zA-Z0-9_-]{1,178}$/.test(id);

export const pushConfigured = (env: PushEnv) =>
  Boolean(env.PUSH_PUBLIC_KEY && env.PUSH_PRIVATE_KEY && env.PUSH_SUBJECT);

export function validPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const { protocol, hostname, port, username, password, pathname, hash } = new URL(value);
    const allowed = hostname === 'fcm.googleapis.com' || hostname === 'updates.push.services.mozilla.com'
      || hostname === 'web.push.apple.com' || hostname.endsWith('.push.apple.com')
      || hostname.endsWith('.notify.windows.com');
    return allowed && protocol === 'https:' && !port && !username && !password && !hash && pathname.length > 1;
  } catch {
    return false;
  }
}

function object(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function parseReminderCommand(value: unknown, now = Date.now()): Command | undefined {
  const cmd = object(value);
  if (cmd?.action === 'list') return { action: 'list' };
  if (cmd?.action === 'remove' && validId(cmd.id)) return { action: 'remove', id: cmd.id };
  if (cmd?.action !== 'save') return;
  const sub = object(cmd.subscription);
  const keys = object(sub?.keys);
  const r = object(cmd.reminder);
  if (!sub || !validPushEndpoint(sub.endpoint) || !keys ||
      typeof keys.p256dh !== 'string' || !/^B[A-Za-z0-9_-]{86}$/.test(keys.p256dh) ||
      typeof keys.auth !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(keys.auth) ||
      !r || !validId(r.id) || typeof r.at !== 'number' || !Number.isSafeInteger(r.at) ||
      r.at <= now || r.at > now + 366 * DAY ||
      typeof r.title !== 'string' || !r.title.trim() || r.title.length > 150 ||
      typeof r.label !== 'string' || !r.label.trim() || r.label.length > 64) return;
  return {
    action: 'save',
    reminder: { id: r.id, at: r.at, title: r.title.trim(), label: r.label.trim() },
    subscription: { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
  };
}

export async function readReminderCommand(request: Request): Promise<Command | undefined> {
  const reader = request.body?.getReader();
  if (!reader) return;
  const buffer = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > buffer.length) {
        await reader.cancel();
        return;
      }
      buffer.set(value, length);
      length += value.length;
    }
    return parseReminderCommand(JSON.parse(new TextDecoder().decode(buffer.subarray(0, length))));
  } catch {
    return;
  }
}

const emptyState = (): State => ({ pending: [], sent: {} });
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export class ReminderDO extends DurableObject<PushEnv> {
  private queue: Promise<unknown> = Promise.resolve();

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<State> {
    return await this.ctx.storage.get<State>('reminders') ?? emptyState();
  }

  private async persist(state: State): Promise<void> {
    const next = Math.min(...state.pending.map(r => r.at), ...Object.values(state.sent));
    if (Number.isFinite(next)) {
      if (!state.pending.length) delete state.subscription;
      await Promise.all([
        this.ctx.storage.put('reminders', state),
        this.ctx.storage.setAlarm(Math.max(Date.now(), next)),
      ]);
    } else {
      await Promise.all([
        this.ctx.storage.delete('reminders'),
        this.ctx.storage.deleteAlarm(),
      ]);
    }
  }

  run(command: Command): Promise<Response> {
    return this.exclusive(async () => {
      const state = await this.load();
      if (command.action === 'save') {
        const { reminder, subscription } = command;
        if (Object.hasOwn(state.sent, reminder.id)) return json({ error: 'already-sent' }, 409);
        const exists = state.pending.some(r => r.id === reminder.id);
        if (!exists && state.pending.length + Object.keys(state.sent).length >= LIMIT) {
          return json({ error: 'limit' }, 409);
        }
        state.pending = [...state.pending.filter(r => r.id !== reminder.id), reminder];
        state.subscription = subscription;
        await this.persist(state);
      } else if (command.action === 'remove') {
        state.pending = state.pending.filter(r => r.id !== command.id);
        await this.persist(state);
      }
      return json({ pending: state.pending });
    });
  }

  alarm(): Promise<void> {
    return this.exclusive(async () => {
      const state = await this.load();
      const now = Date.now();
      state.sent = Object.fromEntries(Object.entries(state.sent).filter(([, expires]) => expires > now));
      const due = state.pending.filter(r => r.at <= now);
      const subscription = state.subscription;
      state.pending = state.pending.filter(r => r.at > now);
      // Claim before outbound I/O: a retry or uncertain response must not send duplicate notices.
      for (const reminder of due) state.sent[reminder.id] = now + DAY;
      await this.persist(state);
      if (!subscription || !validPushEndpoint(subscription.endpoint) || !pushConfigured(this.env)) return;
      for (const r of due) {
        if (now - r.at > DAY) continue;
        try {
          const result = await WebPush.send({
            subscription,
            payload: JSON.stringify({ title: r.title, body: r.label, tag: r.id }),
            vapid: {
              subject: this.env.PUSH_SUBJECT!,
              publicKey: this.env.PUSH_PUBLIC_KEY!,
              privateKey: this.env.PUSH_PRIVATE_KEY!,
            },
            ttl: 3600,
            signal: AbortSignal.timeout(3000),
          });
          if (result.kind === 'gone') {
            await this.persist({ pending: [], sent: state.sent });
            break;
          }
        } catch {
          // No endpoint, watchlist title, or key material in logs.
          console.warn('KinoVault reminder delivery failed');
        }
      }
    });
  }
}
