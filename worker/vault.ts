import { DurableObject } from 'cloudflare:workers';
import { mergeCloudSnapshots, type CloudSyncSnapshot } from '../src/utils/syncSnapshotMerge';

export const MAX_SYNC_PAYLOAD_BYTES = 5 * 1024 * 1024;

/** SQLite-Zeilen fassen 2 MB; 500k UTF-16-Zeichen bleiben auch als UTF-8 darunter. */
const CHUNK_CHARS = 500_000;

export interface LegacyKV {
  get(key: string, type: 'text'): Promise<string | null>;
  delete(key: string): Promise<void>;
}

export interface VaultResult {
  status: number;
  body: string;
  /** Vault existiert nicht: Der Worker prüft erst das Limit für Neuanlagen. */
  needsCreate?: boolean;
}

interface Meta {
  chunks: number;
  gone?: boolean;
}

function result(payload: unknown, status = 200): VaultResult {
  return { status, body: JSON.stringify(payload) };
}

const GONE = () => result({ error: 'Dieser Account wurde gelöscht oder sein Token ersetzt.' }, 410);
const TOO_LARGE = () => result({ error: 'Sync-Snapshot überschreitet 5 MB Limit.' }, 413);

/**
 * Ein Objekt pro Token (Name = `vault:<sha256>`). Alle Operationen laufen nacheinander,
 * dadurch geht bei gleichzeitigen Schreibern nichts verloren. Bestehende KV-Vaults werden
 * beim ersten Zugriff übernommen; der KV-Eintrag bleibt als Sicherung liegen.
 */
export class VaultDO extends DurableObject<{ KINOVAULT_SYNC: LegacyKV }> {
  private queue: Promise<unknown> = Promise.resolve();

  /** Auch KV-Zugriffe während der Übernahme dürfen sich nicht überlappen. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async load(kvKey: string): Promise<{ gone: boolean; raw: string | null }> {
    const meta = await this.ctx.storage.get<Meta>('meta');
    if (meta) {
      if (meta.gone) return { gone: true, raw: null };
      const keys = Array.from({ length: meta.chunks }, (_, i) => `c${i}`);
      const parts = await this.ctx.storage.get<string>(keys);
      return { gone: false, raw: keys.map((k) => parts.get(k) ?? '').join('') || null };
    }

    const legacy = this.env.KINOVAULT_SYNC;
    if (await legacy.get(`gone:${kvKey}`, 'text')) {
      await this.ctx.storage.put<Meta>('meta', { chunks: 0, gone: true });
      return { gone: true, raw: null };
    }
    const raw = await legacy.get(kvKey, 'text');
    // Unbekannte Tokens schreiben nichts
    if (raw) await this.save(raw);
    return { gone: false, raw };
  }

  private async save(raw: string): Promise<void> {
    const previous = (await this.ctx.storage.get<Meta>('meta'))?.chunks ?? 0;
    const entries: Record<string, unknown> = {};
    let chunks = 0;
    for (let i = 0; i < raw.length; i += CHUNK_CHARS) {
      entries[`c${chunks++}`] = raw.slice(i, i + CHUNK_CHARS);
    }
    entries.meta = { chunks } satisfies Meta;
    // Ohne `await` dazwischen fasst die Runtime beides zu einer Transaktion zusammen
    const write = this.ctx.storage.put(entries);
    const stale = Array.from({ length: Math.max(0, previous - chunks) }, (_, i) => `c${chunks + i}`);
    if (stale.length) void this.ctx.storage.delete(stale);
    await write;
  }

  /** Account löschen/ersetzen; auch die alte KV-Sicherung verschwindet. */
  private async retire(kvKey: string): Promise<void> {
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.put<Meta>('meta', { chunks: 0, gone: true });
    await this.env.KINOVAULT_SYNC.delete(kvKey);
  }

  read(kvKey: string): Promise<VaultResult> {
    return this.exclusive(async () => {
      const { gone, raw } = await this.load(kvKey);
      if (gone) return GONE();
      if (!raw) return result({ exists: false });
      return { status: 200, body: `{"exists":true,"snapshot":${raw}}` };
    });
  }

  account(kvKey: string, userId: string): Promise<VaultResult> {
    return this.exclusive(async () => {
      const { gone, raw } = await this.load(kvKey);
      if (gone) return GONE();
      if (!raw) return result({ exists: false, userId });
      const existing = JSON.parse(raw) as CloudSyncSnapshot;
      const meta = JSON.stringify({
        exists: true,
        userId,
        profile: existing.profile ?? {},
        itemCount: Array.isArray(existing.entries) ? existing.entries.length : 0,
        listCount: Array.isArray(existing.customLists) ? existing.customLists.length : 0,
        updatedAt: existing.updatedAt,
      });
      return { status: 200, body: `${meta.slice(0, -1)},"snapshot":${raw}}` };
    });
  }

  merge(kvKey: string, rawBody: string, allowCreate: boolean): Promise<VaultResult> {
    return this.exclusive(async () => {
      const { gone, raw } = await this.load(kvKey);
      if (gone) return GONE();

      let body: { snapshot?: CloudSyncSnapshot; includeApiKeys?: boolean };
      try {
        body = JSON.parse(rawBody) as typeof body;
      } catch {
        return result({ error: 'Ungültiges JSON-Format.' }, 400);
      }
      const incoming = body?.snapshot;
      if (!incoming || !Array.isArray(incoming.entries)) {
        return result({ error: 'Ungültiger Snapshot.' }, 400);
      }
      if (!raw && !allowCreate) return { status: 0, body: '', needsCreate: true };

      const merged = mergeCloudSnapshots(incoming, raw ? (JSON.parse(raw) as CloudSyncSnapshot) : null, {
        includeApiKeys: Boolean(body.includeApiKeys),
      });
      const mergedText = JSON.stringify(merged);
      // Sonst wäre jeder folgende Push zu groß und der Vault dauerhaft blockiert
      if (mergedText.length > MAX_SYNC_PAYLOAD_BYTES) return TOO_LARGE();
      await this.save(mergedText);
      return { status: 200, body: `{"ok":true,"snapshot":${mergedText}}` };
    });
  }

  register(kvKey: string, userId: string, rawBody: string): Promise<VaultResult> {
    return this.exclusive(async () => {
      const { gone, raw } = await this.load(kvKey);
      if (gone) return GONE();
      if (raw) return result({ error: 'Token ist bereits vergeben.', exists: true, userId }, 409);

      let body: { displayName?: string; snapshot?: CloudSyncSnapshot; includeApiKeys?: boolean } = {};
      if (rawBody.trim()) {
        try {
          body = JSON.parse(rawBody) as typeof body;
        } catch {
          return result({ error: 'Ungültiges JSON-Format.' }, 400);
        }
      }

      const now = new Date().toISOString();
      const displayName = (body.displayName ?? body.snapshot?.profile?.displayName ?? '')
        .trim()
        .slice(0, 32);
      const base: CloudSyncSnapshot =
        body.snapshot && Array.isArray(body.snapshot.entries)
          ? body.snapshot
          : { version: 2, updatedAt: now, entries: [], customLists: [], topFourIds: [], deletedIds: {} };
      const initial = mergeCloudSnapshots(
        {
          ...base,
          updatedAt: base.updatedAt || now,
          profile: {
            ...(displayName ? { displayName } : {}),
            createdAt: base.profile?.createdAt || now,
          },
        },
        null,
        { includeApiKeys: Boolean(body.includeApiKeys) },
      );

      const text = JSON.stringify(initial);
      await this.save(text);
      return {
        status: 200,
        body: `{"ok":true,"userId":${JSON.stringify(userId)},"profile":${JSON.stringify(initial.profile ?? { createdAt: now })},"snapshot":${text}}`,
      };
    });
  }

  /** Übernimmt beim Token-Wechsel die Daten; nur in einen freien Vault. */
  adopt(kvKey: string, raw: string): Promise<VaultResult> {
    return this.exclusive(async () => {
      const current = await this.load(kvKey);
      if (current.gone) return GONE();
      if (current.raw) return result({ error: 'Das neue Token ist bereits vergeben.' }, 409);
      await this.save(raw);
      return result({ ok: true });
    });
  }

  rotate(
    kvKey: string,
    newKvKey: string,
    newUserId: string,
    target: { adopt(kvKey: string, raw: string): Promise<VaultResult> },
  ): Promise<VaultResult> {
    return this.exclusive(async () => {
      const { gone, raw } = await this.load(kvKey);
      if (gone) return GONE();
      if (!raw) return result({ error: 'Bisheriger Account wurde in der Cloud nicht gefunden.' }, 404);

      const rotated: CloudSyncSnapshot = {
        ...(JSON.parse(raw) as CloudSyncSnapshot),
        updatedAt: new Date().toISOString(),
      };
      const text = JSON.stringify(rotated);
      const adopted = await target.adopt(newKvKey, text);
      if (adopted.status !== 200) return adopted;
      await this.retire(kvKey);
      return {
        status: 200,
        body: `{"ok":true,"userId":${JSON.stringify(newUserId)},"profile":${JSON.stringify(rotated.profile ?? {})},"snapshot":${text}}`,
      };
    });
  }

  remove(kvKey: string, userId: string): Promise<VaultResult> {
    return this.exclusive(async () => {
      await this.retire(kvKey);
      return result({ ok: true, deleted: true, userId });
    });
  }
}
