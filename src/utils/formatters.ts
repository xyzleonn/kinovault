import type { AppLanguage, MediaType, WatchStatus } from '../types/media';

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Serie',
  anime: 'Anime',
};

export const MEDIA_TYPE_LABELS_EN: Record<MediaType, string> = {
  movie: 'Movie',
  tv: 'Series',
  anime: 'Anime',
};

export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  watchlist: 'Watchlist',
  watching: 'Schaue ich',
  watched: 'Gesehen',
  on_hold: 'Pausiert',
  dropped: 'Abgebrochen',
};

export const WATCH_STATUS_LABELS_EN: Record<WatchStatus, string> = {
  watchlist: 'Watchlist',
  watching: 'Watching',
  watched: 'Watched',
  on_hold: 'On Hold',
  dropped: 'Dropped',
};

export function getMediaTypeLabel(type: MediaType, lang?: AppLanguage): string {
  return lang === 'en' ? MEDIA_TYPE_LABELS_EN[type] : MEDIA_TYPE_LABELS[type];
}

export function getWatchStatusLabel(status: WatchStatus, lang?: AppLanguage): string {
  return lang === 'en' ? WATCH_STATUS_LABELS_EN[status] : WATCH_STATUS_LABELS[status];
}

export function formatGermanDate(isoDate?: string): string {
  if (!isoDate) return 'TBA';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatCountdown(isoDate?: string): { text: string; isPast: boolean; daysAway: number } | null {
  if (!isoDate) return null;
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return null;

  const diffMs = target - Date.now();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs <= 0) {
    return { text: 'Bereits erschienen', isPast: true, daysAway: diffDays };
  }
  if (diffHours < 24) {
    return { text: `In ${Math.max(1, diffHours)} Std.`, isPast: false, daysAway: 0 };
  }
  if (diffDays === 1) {
    return { text: 'Morgen', isPast: false, daysAway: 1 };
  }
  if (diffDays <= 60) {
    return { text: `In ${diffDays} Tagen`, isPast: false, daysAway: diffDays };
  }
  const months = Math.round(diffDays / 30);
  return { text: `In ca. ${months} Monaten`, isPast: false, daysAway: diffDays };
}

export function extractYoutubeId(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return match?.[1];
}
