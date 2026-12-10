import { handleApiRequest } from '../server/apiCore';
import { mergeCloudSnapshots, type CloudSyncSnapshot } from '../src/utils/syncSnapshotMerge';

interface KvPutOptions {
  expirationTtl?: number;
}

interface WorkerKVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: KvPutOptions): Promise<void>;
}

interface WorkerAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: WorkerAssetsFetcher;
  KINOVAULT_SYNC: WorkerKVNamespace;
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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-KinoVault-Sync-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonWithCors(request: Request, payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(request),
    },
  });
}

async function hashSyncKey(syncCode: string): Promise<string> {
  const normalized = syncCode.trim().toUpperCase();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(normalized),
  );
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `vault:${hex}`;
}

async function handleCloudSync(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
  }

  const syncKey = (request.headers.get('X-KinoVault-Sync-Key') ?? '').trim();
  if (syncKey.length < 12 || syncKey.length > 128) {
    return jsonWithCors(
      request,
      { error: 'Ungültiger oder fehlender Sync-Key.' },
      400,
    );
  }

  const kvKey = await hashSyncKey(syncKey);

  if (request.method === 'GET') {
    const existing = (await env.KINOVAULT_SYNC.get(kvKey, 'json')) as CloudSyncSnapshot | null;
    if (!existing) {
      return jsonWithCors(request, { exists: false });
    }
    return jsonWithCors(request, { exists: true, snapshot: existing });
  }

  if (request.method === 'PUT') {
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
    const merged = mergeCloudSnapshots(incoming, existing, {
      includeApiKeys: Boolean(body.includeApiKeys),
    });

    await env.KINOVAULT_SYNC.put(kvKey, JSON.stringify(merged));
    return jsonWithCors(request, { ok: true, snapshot: merged });
  }

  return jsonWithCors(request, { error: 'Methode nicht erlaubt.' }, 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (url.pathname === '/api/sync') {
        return await handleCloudSync(request, env);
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
          return new Response(apiRes.body, {
            status: apiRes.status,
            statusText: apiRes.statusText,
            headers,
          });
        }
        return jsonWithCors(request, { error: 'API-Endpunkt nicht gefunden.' }, 404);
      }

      return await env.ASSETS.fetch(request);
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
