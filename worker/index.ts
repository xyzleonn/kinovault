import { handleApiRequest } from '../server/apiCore';
import { mergeCloudSnapshots, type CloudSyncSnapshot } from '../src/utils/syncSnapshotMerge';

interface KvPutOptions {
  expirationTtl?: number;
}

interface WorkerKVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: KvPutOptions): Promise<void>;
  delete(key: string): Promise<void>;
}

interface WorkerAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env {
  ASSETS: WorkerAssetsFetcher;
  KINOVAULT_SYNC: WorkerKVNamespace;
  WRITE_LIMIT?: RateLimiter;
  CREATE_LIMIT?: RateLimiter;
}

const MAX_SYNC_PAYLOAD_BYTES = 5 * 1024 * 1024;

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

// Markierung für gelöschte/ersetzte Tokens, damit alte Geräte den Vault nicht neu anlegen
const GONE_TTL_SECONDS = 365 * 24 * 60 * 60;

async function isGone(env: Env, kvKey: string): Promise<boolean> {
  return Boolean(await env.KINOVAULT_SYNC.get(`gone:${kvKey}`, 'text'));
}

async function removeVault(env: Env, kvKey: string): Promise<void> {
  await env.KINOVAULT_SYNC.put(`gone:${kvKey}`, '1', { expirationTtl: GONE_TTL_SECONDS });
  await env.KINOVAULT_SYNC.delete(kvKey);
}

function goneResponse(request: Request): Response {
  return jsonWithCors(request, { error: 'Dieser Account wurde gelöscht oder sein Token ersetzt.' }, 410);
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
  if (await isGone(env, kvKey)) return goneResponse(request);

  if (request.method === 'GET') {
    // Pass the stored JSON through untouched: parsing + re-stringifying a
    // multi-MB snapshot exceeds the free-plan CPU budget (503 / error 1102).
    const raw = (await env.KINOVAULT_SYNC.get(kvKey, 'text')) as string | null;
    if (!raw) {
      return jsonWithCors(request, { exists: false });
    }
    return textWithCors(request, `{"exists":true,"snapshot":${raw}}`);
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

    let body: { snapshot?: CloudSyncSnapshot; includeApiKeys?: boolean } = {};
    try {
      body = JSON.parse(rawText) as { snapshot?: CloudSyncSnapshot; includeApiKeys?: boolean };
    } catch {
      return jsonWithCors(request, { error: 'Ungültiges JSON-Format.' }, 400);
    }

    const incoming = body.snapshot;
    if (!incoming || !Array.isArray(incoming.entries)) {
      return jsonWithCors(request, { error: 'Ungültiger Snapshot.' }, 400);
    }

    const existing = (await env.KINOVAULT_SYNC.get(kvKey, 'json')) as CloudSyncSnapshot | null;
    if (!existing && (await isLimited(env.CREATE_LIMIT, request))) return tooManyRequests(request);
    const merged = mergeCloudSnapshots(incoming, existing, {
      includeApiKeys: Boolean(body.includeApiKeys),
    });

    const mergedText = JSON.stringify(merged);
    // Sonst wäre jeder folgende Push zu groß und der Vault dauerhaft blockiert
    if (mergedText.length > MAX_SYNC_PAYLOAD_BYTES) {
      return jsonWithCors(request, { error: 'Sync-Snapshot überschreitet 5 MB Limit.' }, 413);
    }
    await env.KINOVAULT_SYNC.put(kvKey, mergedText);
    return textWithCors(request, `{"ok":true,"snapshot":${mergedText}}`);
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
  // DELETE bleibt idempotent
  if (request.method !== 'DELETE' && (await isGone(env, kvKey))) return goneResponse(request);

  if (pathname === '/api/account' && request.method === 'GET') {
    const raw = (await env.KINOVAULT_SYNC.get(kvKey, 'text')) as string | null;
    if (!raw) {
      return jsonWithCors(request, { exists: false, userId });
    }
    // Parse only for the small meta fields; embed the snapshot raw so the
    // multi-MB payload is not re-serialized (free-plan CPU budget, see above).
    const existing = JSON.parse(raw) as CloudSyncSnapshot;
    const meta = {
      exists: true as const,
      userId,
      profile: existing.profile ?? {},
      itemCount: Array.isArray(existing.entries) ? existing.entries.length : 0,
      listCount: Array.isArray(existing.customLists) ? existing.customLists.length : 0,
      updatedAt: existing.updatedAt,
    };
    return textWithCors(
      request,
      `${JSON.stringify(meta).slice(0, -1)},"snapshot":${raw}}`,
    );
  }

  if (pathname === '/api/account/register' && request.method === 'POST') {
    if (await isLimited(env.CREATE_LIMIT, request)) return tooManyRequests(request);
    const existing = await env.KINOVAULT_SYNC.get(kvKey, 'text');
    if (existing) {
      return jsonWithCors(
        request,
        { error: 'Token ist bereits vergeben.', exists: true, userId },
        409,
      );
    }

    const rawText = await request.text();
    if (rawText.length > MAX_SYNC_PAYLOAD_BYTES) {
      return jsonWithCors(request, { error: 'Payload überschreitet 5 MB Limit.' }, 413);
    }

    let body: {
      displayName?: string;
      snapshot?: CloudSyncSnapshot;
      includeApiKeys?: boolean;
    } = {};
    if (rawText.trim()) {
      try {
        body = JSON.parse(rawText) as typeof body;
      } catch {
        return jsonWithCors(request, { error: 'Ungültiges JSON-Format.' }, 400);
      }
    }

    const now = new Date().toISOString();
    const displayName = (body.displayName ?? body.snapshot?.profile?.displayName ?? '')
      .trim()
      .slice(0, 32);

    const baseSnapshot: CloudSyncSnapshot =
      body.snapshot && Array.isArray(body.snapshot.entries)
        ? body.snapshot
        : {
            version: 2,
            updatedAt: now,
            entries: [],
            customLists: [],
            topFourIds: [],
            deletedIds: {},
          };

    const initialSnapshot = mergeCloudSnapshots(
      {
        ...baseSnapshot,
        updatedAt: baseSnapshot.updatedAt || now,
        profile: {
          ...(displayName ? { displayName } : {}),
          createdAt: baseSnapshot.profile?.createdAt || now,
        },
      },
      null,
      { includeApiKeys: Boolean(body.includeApiKeys) },
    );

    const initialText = JSON.stringify(initialSnapshot);
    await env.KINOVAULT_SYNC.put(kvKey, initialText);
    return textWithCors(
      request,
      `{"ok":true,"userId":${JSON.stringify(userId)},"profile":${JSON.stringify(initialSnapshot.profile ?? { createdAt: now })},"snapshot":${initialText}}`,
    );
  }

  if (pathname === '/api/account/rotate' && request.method === 'POST') {
    if (await isLimited(env.CREATE_LIMIT, request)) return tooManyRequests(request);
    const newToken = extractRequestToken(request, 'X-KinoVault-New-Token');
    if (!isValidTokenLength(newToken)) {
      return jsonWithCors(
        request,
        { error: 'Ungültiges oder fehlendes neues User-Token.' },
        400,
      );
    }

    const newKvKey = await hashSyncKey(newToken);
    if (newKvKey === kvKey) {
      return jsonWithCors(
        request,
        { error: 'Das neue Token muss sich vom bisherigen unterscheiden.' },
        400,
      );
    }

    const existing = (await env.KINOVAULT_SYNC.get(kvKey, 'json')) as CloudSyncSnapshot | null;
    if (!existing) {
      return jsonWithCors(
        request,
        { error: 'Bisheriger Account wurde in der Cloud nicht gefunden.' },
        404,
      );
    }

    if (await isGone(env, newKvKey)) return goneResponse(request);
    const collision = await env.KINOVAULT_SYNC.get(newKvKey, 'text');
    if (collision) {
      return jsonWithCors(
        request,
        { error: 'Das neue Token ist bereits vergeben.' },
        409,
      );
    }

    const newUserId = await derivePublicUserId(newToken);
    const rotatedSnapshot: CloudSyncSnapshot = {
      ...existing,
      updatedAt: new Date().toISOString(),
    };

    const rotatedText = JSON.stringify(rotatedSnapshot);
    await env.KINOVAULT_SYNC.put(newKvKey, rotatedText);
    await removeVault(env, kvKey);

    return textWithCors(
      request,
      `{"ok":true,"userId":${JSON.stringify(newUserId)},"profile":${JSON.stringify(rotatedSnapshot.profile ?? {})},"snapshot":${rotatedText}}`,
    );
  }

  if (pathname === '/api/account' && request.method === 'DELETE') {
    await removeVault(env, kvKey);
    return jsonWithCors(request, { ok: true, deleted: true, userId });
  }

  return jsonWithCors(request, { error: 'Account-Endpunkt oder Methode nicht erlaubt.' }, 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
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
