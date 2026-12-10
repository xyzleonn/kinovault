import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { handleApiRequest } from './apiCore';

async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const method = (req.method || 'GET').toUpperCase();
  const headers = new Headers();
  for (const [key, val] of Object.entries(req.headers)) {
    if (Array.isArray(val)) {
      headers.set(key, val.join(', '));
    } else if (typeof val === 'string') {
      headers.set(key, val);
    }
  }

  let body: Uint8Array<ArrayBuffer> | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    if (chunks.length > 0) {
      const merged = Buffer.concat(chunks);
      const copy = new Uint8Array(new ArrayBuffer(merged.length));
      copy.set(merged);
      body = copy;
    }
  }

  const host = req.headers.host || '127.0.0.1';
  const targetUrl = `http://${host}${req.url || '/'}`;
  return new Request(targetUrl, { method, headers, body });
}

export async function handleApiMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): Promise<void> {
  if (!req.url || !req.url.startsWith('/api/')) {
    return next();
  }

  try {
    const webReq = await toWebRequest(req);
    const webRes = await handleApiRequest(webReq);
    if (!webRes) {
      return next();
    }

    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    if (webRes.status === 204 || !webRes.body) {
      res.end();
      return;
    }

    const buf = Buffer.from(await webRes.arrayBuffer());
    res.end(buf);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter Proxy-Fehler';
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: message }));
  }
}

function attachMiddleware(middlewares: {
  use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
}) {
  middlewares.use((req, res, next) => {
    void handleApiMiddleware(req, res, next);
  });
}

export function letterboxdProxyPlugin(): Plugin {
  return {
    name: 'kinovault-letterboxd-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}
