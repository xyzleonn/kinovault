import type { SyncSummary, WatchlistEntry } from '../types/media';
import { dedupeWatchlistEntries } from '../utils/dedupe';
import { stampIfChanged } from '../utils/libraryChanges';
import { tr } from '../utils/i18n';

interface RssApiResponse {
  username: string;
  profileTitle?: string;
  items: {
    title: string;
    year?: number;
    rating?: number;
    watchedDate?: string;
    rewatch?: boolean;
    tmdbId?: number;
    mediaType: 'movie' | 'tv';
    letterboxdUrl: string;
    posterUrl?: string;
    review?: string;
  }[];
  error?: string;
}

interface WatchlistApiResponse {
  username: string;
  privateWatchlist?: boolean;
  items: {
    title: string;
    year?: number;
    slug: string;
    letterboxdUrl: string;
    posterUrl?: string;
  }[];
  error?: string;
}

function normalizeTitleKey(title: string, year?: number): string {
  const clean = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
  return year ? `${clean}-${year}` : clean;
}

function findMatchingIndex(
  entries: WatchlistEntry[],
  candidate: { tmdbId?: number; letterboxdSlug?: string; title: string; year?: number },
): number {
  const keyWithYear = normalizeTitleKey(candidate.title, candidate.year);
  const keyNoYear = normalizeTitleKey(candidate.title);

  return entries.findIndex((entry) => {
    if (candidate.tmdbId && entry.tmdbId && entry.tmdbId === candidate.tmdbId) return true;
    if (candidate.letterboxdSlug && entry.letterboxdSlug && entry.letterboxdSlug === candidate.letterboxdSlug)
      return true;
    const entryWithYear = normalizeTitleKey(entry.title, entry.year);
    if (entryWithYear === keyWithYear) return true;
    if (!candidate.year || !entry.year) {
      return normalizeTitleKey(entry.title) === keyNoYear && entry.mediaType === 'movie';
    }
    return false;
  });
}

function slugFromLetterboxdUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const match = url.match(/\/film\/([^/]+)/i);
  return match?.[1];
}

export async function syncLetterboxdLive(
  rawUsername: string,
  existingEntries: WatchlistEntry[],
  options: { importReviews?: boolean } = {},
): Promise<{ entries: WatchlistEntry[]; summary: SyncSummary }> {
  const importReviews = Boolean(options.importReviews);
  const username = rawUsername.trim().replace(/^@/, '');
  if (!username) {
    throw new Error(tr('Bitte gib deinen Letterboxd-Benutzernamen ein.', 'Please enter your Letterboxd username.'));
  }

  async function letterboxdJson(path: string): Promise<unknown> {
    // Im Electron-Desktop-App läuft der Letterboxd-Proxy im Main-Prozess (kein CORS, kein separater Server)
    const api = (window as unknown as {
      kinovault?: { letterboxdFetch: (p: string) => Promise<unknown> };
    }).kinovault;
    if (api?.letterboxdFetch) return api.letterboxdFetch(path);
    const res = await fetch(path);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  let rssJson: RssApiResponse;
  try {
    rssJson = (await letterboxdJson(
      `/api/letterboxd/rss?username=${encodeURIComponent(username)}`,
    )) as RssApiResponse;
  } catch (err) {
    throw new Error((err as Error)?.message || tr('Letterboxd-Sync fehlgeschlagen.', 'Letterboxd sync failed.'));
  }

  let watchlistJson: WatchlistApiResponse = { username, items: [], privateWatchlist: false };
  try {
    watchlistJson = (await letterboxdJson(
      `/api/letterboxd/watchlist?username=${encodeURIComponent(username)}&pages=4`,
    )) as WatchlistApiResponse;
  } catch (err) {
    // Watchlist privat oder nicht gefunden → RSS-Einträge werden trotzdem importiert
    console.warn(`Letterboxd-Watchlist für @${username} konnte nicht geladen werden:`, (err as Error)?.message);
  }

  const next = [...existingEntries];
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;

  // 1. Merge RSS Watched / Diary items
  for (const item of rssJson.items ?? []) {
    const slug = slugFromLetterboxdUrl(item.letterboxdUrl);
    const idx = findMatchingIndex(next, {
      tmdbId: item.tmdbId,
      letterboxdSlug: slug,
      title: item.title,
      year: item.year,
    });

    if (idx >= 0) {
      const existing = next[idx];
      next[idx] = stampIfChanged(existing, {
        ...existing,
        watchStatus: 'watched',
        userRating: item.rating ?? existing.userRating,
        watchedAt: item.watchedDate ?? existing.watchedAt,
        notes: importReviews ? item.review || existing.notes : existing.notes,
        posterUrl: existing.posterUrl || item.posterUrl,
        tmdbId: existing.tmdbId || item.tmdbId,
        letterboxdSlug: existing.letterboxdSlug || slug,
        letterboxdUrl: item.letterboxdUrl || existing.letterboxdUrl,
        letterboxdRewatch: item.rewatch || existing.letterboxdRewatch,
        syncedFromLetterboxd: true,
      }, now);
      updated++;
    } else {
      next.unshift({
        id: item.tmdbId
          ? `tmdb-${item.mediaType}-${item.tmdbId}`
          : `lb-${slug || normalizeTitleKey(item.title, item.year)}`,
        title: item.title,
        mediaType: item.mediaType === 'tv' ? 'tv' : 'movie',
        year: item.year,
        posterUrl: item.posterUrl,
        genres: [],
        providers: [],
        tmdbId: item.tmdbId,
        letterboxdSlug: slug,
        letterboxdUrl: item.letterboxdUrl,
        source: 'letterboxd',
        watchStatus: 'watched',
        userRating: item.rating,
        watchedEpisodes: 1,
        notes: importReviews ? item.review : undefined,
        watchedAt: item.watchedDate,
        letterboxdRewatch: item.rewatch,
        syncedFromLetterboxd: true,
        addedAt: now,
        updatedAt: now,
      });
      added++;
    }
  }

  // 2. Merge Public Watchlist items
  for (const item of watchlistJson.items ?? []) {
    const idx = findMatchingIndex(next, {
      letterboxdSlug: item.slug,
      title: item.title,
      year: item.year,
    });

    if (idx >= 0) {
      const existing = next[idx];
      next[idx] = stampIfChanged(existing, {
        ...existing,
        posterUrl: existing.posterUrl || item.posterUrl,
        letterboxdSlug: existing.letterboxdSlug || item.slug,
        letterboxdUrl: existing.letterboxdUrl || item.letterboxdUrl,
        syncedFromLetterboxd: true,
      }, now);
      updated++;
    } else {
      next.unshift({
        id: `lb-${item.slug}`,
        title: item.title,
        mediaType: 'movie',
        year: item.year,
        posterUrl: item.posterUrl,
        genres: [],
        providers: [],
        letterboxdSlug: item.slug,
        letterboxdUrl: item.letterboxdUrl,
        source: 'letterboxd',
        watchStatus: 'watchlist',
        watchedEpisodes: 0,
        syncedFromLetterboxd: true,
        addedAt: now,
        updatedAt: now,
      });
      added++;
    }
  }

  const deduped = dedupeWatchlistEntries(next);

  return {
    entries: deduped.entries,
    summary: {
      added,
      updated,
      watchedCount: rssJson.items?.length ?? 0,
      watchlistCount: watchlistJson.items?.length ?? 0,
      privateWatchlist: watchlistJson.privateWatchlist,
      sourceLabel: `@${username} (Letterboxd Live)`,
    },
  };
}

/* ==================== CSV / ZIP Export Importer ==================== */

function parseCsvRows(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      current.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      current.push(field.trim());
      if (current.some((cell) => cell.length > 0)) {
        rows.push(current);
      }
      current = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || current.length > 0) {
    current.push(field.trim());
    if (current.some((cell) => cell.length > 0)) {
      rows.push(current);
    }
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });
    return record;
  });
}

export async function importLetterboxdExportFile(
  file: File,
  existingEntries: WatchlistEntry[],
  options: { importReviews?: boolean } = {},
): Promise<{ entries: WatchlistEntry[]; summary: SyncSummary }> {
  const importReviews = Boolean(options.importReviews);
  const filesMap = new Map<string, string>();

  if (file.name.toLowerCase().endsWith('.zip')) {
    // Erst beim ZIP-Import laden, nicht beim App-Start
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(file);
    for (const [path, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;
      const base = path.split('/').pop()?.toLowerCase() ?? '';
      if (['watchlist.csv', 'watched.csv', 'ratings.csv', 'diary.csv', 'reviews.csv'].includes(base)) {
        filesMap.set(base, await entry.async('string'));
      }
    }
  } else if (file.name.toLowerCase().endsWith('.csv')) {
    filesMap.set(file.name.toLowerCase(), await file.text());
  } else {
    throw new Error(tr('Bitte lade eine Letterboxd .zip-Exportdatei oder eine .csv-Datei hoch.', 'Please upload a Letterboxd .zip export or a .csv file.'));
  }

  if (filesMap.size === 0) {
    throw new Error(tr('Keine Letterboxd CSV-Dateien (watchlist.csv, watched.csv, ratings.csv, diary.csv) gefunden.', 'No Letterboxd CSV files (watchlist.csv, watched.csv, ratings.csv, diary.csv) found.'));
  }

  // Build rating & review lookup maps by normalized title+year
  const ratingsMap = new Map<string, number>();
  const reviewsMap = new Map<string, string>();
  const watchedDateMap = new Map<string, string>();

  if (filesMap.has('ratings.csv')) {
    for (const row of parseCsvRows(filesMap.get('ratings.csv')!)) {
      const name = row['Name'];
      const year = row['Year'] ? Number.parseInt(row['Year'], 10) : undefined;
      const rating = row['Rating'] ? Number.parseFloat(row['Rating']) : undefined;
      if (name && rating && Number.isFinite(rating)) {
        ratingsMap.set(normalizeTitleKey(name, year), rating);
      }
    }
  }

  if (filesMap.has('reviews.csv')) {
    for (const row of parseCsvRows(filesMap.get('reviews.csv')!)) {
      const name = row['Name'];
      const year = row['Year'] ? Number.parseInt(row['Year'], 10) : undefined;
      if (name && row['Review']) {
        reviewsMap.set(normalizeTitleKey(name, year), row['Review']);
      }
    }
  }

  if (filesMap.has('diary.csv')) {
    for (const row of parseCsvRows(filesMap.get('diary.csv')!)) {
      const name = row['Name'];
      const year = row['Year'] ? Number.parseInt(row['Year'], 10) : undefined;
      const key = normalizeTitleKey(name, year);
      if (row['Watched Date']) watchedDateMap.set(key, row['Watched Date']);
      if (row['Rating']) {
        const r = Number.parseFloat(row['Rating']);
        if (Number.isFinite(r)) ratingsMap.set(key, r);
      }
    }
  }

  const next = [...existingEntries];
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;
  let watchlistCount = 0;
  let watchedCount = 0;

  const upsertRow = (row: Record<string, string>, status: 'watched' | 'watchlist') => {
    const title = row['Name'] || row['Title'];
    if (!title) return;
    const year = row['Year'] ? Number.parseInt(row['Year'], 10) : undefined;
    const uri = row['Letterboxd URI'] || '';
    const key = normalizeTitleKey(title, year);
    const rowRating = row['Rating'] ? Number.parseFloat(row['Rating']) : ratingsMap.get(key);
    const watchedDate = row['Watched Date'] || watchedDateMap.get(key) || (status === 'watched' ? row['Date'] : undefined);
    const review = importReviews ? row['Review'] || reviewsMap.get(key) : undefined;

    if (status === 'watchlist') watchlistCount++;
    else watchedCount++;

    const idx = findMatchingIndex(next, { title, year });
    if (idx >= 0) {
      const existing = next[idx];
      next[idx] = stampIfChanged(existing, {
        ...existing,
        watchStatus: status === 'watched' ? 'watched' : existing.watchStatus,
        userRating: Number.isFinite(rowRating) ? rowRating : existing.userRating,
        watchedAt: watchedDate || existing.watchedAt,
        notes: review || existing.notes,
        letterboxdUrl: uri || existing.letterboxdUrl,
        syncedFromLetterboxd: true,
      }, now);
      updated++;
    } else {
      next.unshift({
        id: `lb-csv-${key}`,
        title,
        mediaType: 'movie',
        year: Number.isFinite(year) ? year : undefined,
        genres: [],
        providers: [],
        letterboxdUrl: uri || `https://letterboxd.com/search/${encodeURIComponent(title)}/`,
        source: 'letterboxd',
        watchStatus: status,
        userRating: Number.isFinite(rowRating) ? rowRating : undefined,
        watchedEpisodes: status === 'watched' ? 1 : 0,
        watchedAt: watchedDate,
        notes: review,
        syncedFromLetterboxd: true,
        addedAt: row['Date'] ? `${row['Date']}T12:00:00Z` : now,
        updatedAt: now,
      });
      added++;
    }
  };

  if (filesMap.has('watched.csv')) {
    for (const row of parseCsvRows(filesMap.get('watched.csv')!)) {
      upsertRow(row, 'watched');
    }
  } else if (filesMap.has('diary.csv')) {
    for (const row of parseCsvRows(filesMap.get('diary.csv')!)) {
      upsertRow(row, 'watched');
    }
  } else if (filesMap.has('ratings.csv')) {
    for (const row of parseCsvRows(filesMap.get('ratings.csv')!)) {
      upsertRow(row, 'watched');
    }
  }

  if (filesMap.has('watchlist.csv')) {
    for (const row of parseCsvRows(filesMap.get('watchlist.csv')!)) {
      upsertRow(row, 'watchlist');
    }
  }

  // Handle single generically named CSV file
  if (filesMap.size === 1 && watchlistCount === 0 && watchedCount === 0) {
    const [filename, content] = Array.from(filesMap.entries())[0];
    const isWatchlist = filename.includes('watchlist');
    for (const row of parseCsvRows(content)) {
      upsertRow(row, isWatchlist ? 'watchlist' : 'watched');
    }
  }

  const deduped = dedupeWatchlistEntries(next);

  return {
    entries: deduped.entries,
    summary: {
      added,
      updated,
      watchedCount,
      watchlistCount,
      sourceLabel: file.name,
    },
  };
}
