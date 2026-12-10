import { Capacitor } from '@capacitor/core';

export const REMOTE_API_ORIGIN = 'https://app.kinovault.workers.dev';

let fetchBridgeInstalled = false;

export function isNativeMobile(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function resolveApiUrl(path: string): string {
  if (path.startsWith('/api/') && isNativeMobile()) {
    return `${REMOTE_API_ORIGIN}${path}`;
  }
  return path;
}

function rewriteApiUrl(rawUrl: string): string | null {
  if (rawUrl.startsWith('/api/')) {
    return `${REMOTE_API_ORIGIN}${rawUrl}`;
  }
  if (typeof window !== 'undefined') {
    const localPrefix = `${window.location.origin}/api/`;
    if (rawUrl.startsWith(localPrefix)) {
      return `${REMOTE_API_ORIGIN}${rawUrl.slice(window.location.origin.length)}`;
    }
  }
  return null;
}

/**
 * In native Capacitor shells (e.g. Android APK), static assets are served from
 * https://localhost. Rewrite relative `/api/*` requests to our Cloudflare Workers API.
 */
export function installNativeFetchBridge(): void {
  if (fetchBridgeInstalled || !isNativeMobile() || typeof window === 'undefined') {
    return;
  }
  fetchBridgeInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string') {
      const next = rewriteApiUrl(input);
      return originalFetch(next ?? input, init);
    }

    if (input instanceof URL) {
      const next = rewriteApiUrl(input.toString());
      return originalFetch(next ? new URL(next) : input, init);
    }

    if (typeof Request !== 'undefined' && input instanceof Request) {
      const next = rewriteApiUrl(input.url);
      if (next) {
        return originalFetch(new Request(next, input), init);
      }
    }

    return originalFetch(input, init);
  };
}
