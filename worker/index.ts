import { handleApiRequest } from '../server/apiCore';
import { MAX_SYNC_PAYLOAD_BYTES, VaultDO, type VaultResult } from './vault';

import { pushConfigured, readReminderCommand, ReminderDO, type PushEnv } from './reminders';

export { VaultDO, ReminderDO };

interface WorkerAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

type VaultStub = Pick<VaultDO, 'read' | 'account' | 'merge' | 'register' | 'rotate' | 'adopt' | 'remove'>;

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env extends PushEnv {
  ASSETS: WorkerAssetsFetcher;
  VAULT: {
    idFromName(name: string): unknown;
    get(id: unknown): VaultStub;
  };
  REMINDERS?: {
    idFromName(name: string): unknown;
    get(id: unknown): Pick<ReminderDO, 'run'>;
  };
  REMINDER_LIMIT?: RateLimiter;
  WRITE_LIMIT?: RateLimiter;
  CREATE_LIMIT?: RateLimiter;
}

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const url = new URL(request.url);
  const isLocal =
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin) ||
    /^capacitor:\/\/localhost$/i.test(origin) ||
    origin === 'null';
  const isSameOrigin = origin === url.origin;
  const allowOrigin = isSameOrigin || isLocal ? origin || '*' : url.origin;

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-KinoVault-Sync-Key, X-KinoVault-Token, X-KinoVault-New-Token, X-KinoVault-OMDb-Key, X-KinoVault-TMDB-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonWithCors(request: Request, payload: unknown, status = 200): Response {
  return textWithCors(request, JSON.stringify(payload), status);
}

/**
 * Sends a pre-serialized JSON body without re-serializing it. On the free plan
 * (10 ms CPU) re-stringifying a multi-MB snapshot makes Cloudflare kill the
 * request with a 503 (error 1102), so large payloads are passed through raw.
 */
function textWithCors(request: Request, body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(request),
    },
  });
}

async function sha256TokenHex(token: string): Promise<string> {
  const normalized = token.trim().toUpperCase();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(normalized),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashSyncKey(syncCode: string): Promise<string> {
  return `vault:${await sha256TokenHex(syncCode)}`;
}

async function derivePublicUserId(token: string): Promise<string> {
  const hex = await sha256TokenHex(token);
  return `u_${hex.slice(0, 12)}`;
}

// Pro IP und Cloudflare-Standort, nur näherungsweise: bremst Missbrauch, ist keine harte Quote
async function isLimited(limiter: RateLimiter | undefined, request: Request): Promise<boolean> {
  if (!limiter) return false;
  const key = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  return !(await limiter.limit({ key })).success;
}

function tooManyRequests(request: Request): Response {
  return jsonWithCors(request, { error: 'Zu viele Anfragen. Bitte kurz warten.' }, 429);
}

function vaultFor(env: Env, kvKey: string): VaultStub {
  return env.VAULT.get(env.VAULT.idFromName(kvKey));
}

function relay(request: Request, result: VaultResult): Response {
  return textWithCors(request, result.body, result.status);
}

function extractRequestToken(request: Request, headerName = 'X-KinoVault-Token'): string {
  const primary = (request.headers.get(headerName) ?? '').trim();
  if (primary) return primary;
  if (headerName === 'X-KinoVault-Token') {
    return (request.headers.get('X-KinoVault-Sync-Key') ?? '').trim();
  }
  return '';
}

function isValidTokenLength(token: string): boolean {
  const cleaned = token.trim().toUpperCase();
  const alnum = cleaned.replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 12 && cleaned.length <= 128 && alnum.length >= 12;
}

async function handleCloudSync(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
  }

  const syncKey = extractRequestToken(request);
  if (!isValidTokenLength(syncKey)) {
    return jsonWithCors(
      request,
      { error: 'Ungültiger oder fehlender Sync-Key.' },
      400,
    );
  }

  const kvKey = await hashSyncKey(syncKey);
  const vault = vaultFor(env, kvKey);

  if (request.method === 'GET') {
    return relay(request, await vault.read(kvKey));
  }

  if (request.method === 'PUT') {
    if (await isLimited(env.WRITE_LIMIT, request)) return tooManyRequests(request);
    const contentLength = Number.parseInt(request.headers.get('Content-Length') ?? '0', 10);
    if (contentLength > MAX_SYNC_PAYLOAD_BYTES) {
      return jsonWithCors(request, { error: 'Sync-Snapshot überschreitet 5 MB Limit.' }, 413);
    }

    const rawText = await request.text();
    if (rawText.length > MAX_SYNC_PAYLOAD_BYTES) {
      return jsonWithCors(request, { error: 'Sync-Snapshot überschreitet 5 MB Limit.' }, 413);
    }

    // Parsen und Mergen passiert im Durable Object (eigenes, größeres CPU-Budget)
    let merged = await vault.merge(kvKey, rawText, false);
    if (merged.needsCreate) {
      if (await isLimited(env.CREATE_LIMIT, request)) return tooManyRequests(request);
      merged = await vault.merge(kvKey, rawText, true);
    }
    return relay(request, merged);
  }

  return jsonWithCors(request, { error: 'Methode nicht erlaubt.' }, 405);
}

async function handleAccountEndpoint(request: Request, env: Env, pathname: string): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
  }

  const token = extractRequestToken(request);
  if (!isValidTokenLength(token)) {
    return jsonWithCors(
      request,
      { error: 'Ungültiges oder fehlendes User-Token.' },
      400,
    );
  }

  const kvKey = await hashSyncKey(token);
  const userId = await derivePublicUserId(token);
  const vault = vaultFor(env, kvKey);

  if (pathname === '/api/account' && request.method === 'GET') {
    return relay(request, await vault.account(kvKey, userId));
  }

  if (pathname === '/api/account/register' && request.method === 'POST') {
    if (await isLimited(env.CREATE_LIMIT, request)) return tooManyRequests(request);
    const rawText = await request.text();
    if (rawText.length > MAX_SYNC_PAYLOAD_BYTES) {
      return jsonWithCors(request, { error: 'Payload überschreitet 5 MB Limit.' }, 413);
    }
    return relay(request, await vault.register(kvKey, userId, rawText));
  }

  if (pathname === '/api/account/rotate' && request.method === 'POST') {
    if (await isLimited(env.CREATE_LIMIT, request)) return tooManyRequests(request);
    const newToken = extractRequestToken(request, 'X-KinoVault-New-Token');
    if (!isValidTokenLength(newToken)) {
      return jsonWithCors(request, { error: 'Ungültiges oder fehlendes neues User-Token.' }, 400);
    }

    const newKvKey = await hashSyncKey(newToken);
    if (newKvKey === kvKey) {
      return jsonWithCors(request, { error: 'Das neue Token muss sich vom bisherigen unterscheiden.' }, 400);
    }

    const newUserId = await derivePublicUserId(newToken);
    return relay(request, await vault.rotate(kvKey, newKvKey, newUserId, vaultFor(env, newKvKey)));
  }

  if (pathname === '/api/account' && request.method === 'DELETE') {
    if (await isLimited(env.WRITE_LIMIT, request)) return tooManyRequests(request);
    return relay(request, await vault.remove(kvKey, userId));
  }

  return jsonWithCors(request, { error: 'Account-Endpunkt oder Methode nicht erlaubt.' }, 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (url.pathname === '/api/reminders') {
        const enabled = pushConfigured(env) && Boolean(env.REMINDERS);
        if (request.method === 'GET') {
          return jsonWithCors(request, { publicKey: enabled ? env.PUSH_PUBLIC_KEY : null });
        }
        const reply = (error: string, status: number) =>
          Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
        if (request.method !== 'POST') return reply('method', 405);
        if (!enabled) return reply('unavailable', 503);
        if (request.headers.get('Origin') !== url.origin) return reply('origin', 403);
        if (await isLimited(env.REMINDER_LIMIT, request)) return reply('rate-limit', 429);
        const token = request.headers.get('X-KinoVault-Reminder-Key');
        if (!token || !/^[a-f0-9]{64}$/.test(token)) return reply('key', 400);
        const command = await readReminderCommand(request);
        if (!command) return reply('invalid', 400);
        const namespace = env.REMINDERS!;
        const id = namespace.idFromName(await sha256TokenHex(token));
        return await namespace.get(id).run(command);
      }

      if (url.pathname === '/api/sync') {
        return await handleCloudSync(request, env);
      }

      if (url.pathname === '/api/account' || url.pathname.startsWith('/api/account/')) {
        return await handleAccountEndpoint(request, env, url.pathname);
      }

      if (url.pathname.startsWith('/api/')) {
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
        }
        const apiRes = await handleApiRequest(request);
        if (apiRes) {
          const headers = new Headers(apiRes.headers);
          for (const [key, value] of Object.entries(buildCorsHeaders(request))) {
            headers.set(key, value);
          }
          headers.set('X-Content-Type-Options', 'nosniff');
          headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
          return new Response(apiRes.body, {
            status: apiRes.status,
            statusText: apiRes.statusText,
            headers,
          });
        }
        return jsonWithCors(request, { error: 'API-Endpunkt nicht gefunden.' }, 404);
      }

      const assetRes = await env.ASSETS.fetch(request);
      // Fehlende Build-Assets dürfen nicht als 200-HTML (SPA-Fallback) ausgeliefert werden
      if (
        url.pathname.startsWith('/assets/') &&
        assetRes.headers.get('content-type')?.includes('text/html')
      ) {
        return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
      }
      return assetRes;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unbekannter Serverfehler';
      console.error(
        JSON.stringify({
          level: 'error',
          path: url.pathname,
          method: request.method,
          error: message,
        }),
      );
      return jsonWithCors(request, { error: 'Interner Serverfehler' }, 500);
    }
  },
} satisfies {
  fetch(request: Request, env: Env): Promise<Response>;
};
