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

/** Heutiges Datum der lokalen Zeitzone als `JJJJ-MM-TT`. */
export function localDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

let formatLanguage: AppLanguage = 'de';

/** Von App beim Rendern gesetzt, damit Datums- und Countdown-Texte der UI-Sprache folgen. */
export function setFormatLanguage(lang: AppLanguage): void {
  formatLanguage = lang;
}

export function formatGermanDate(isoDate?: string, lang: AppLanguage = formatLanguage): string {
  if (!isoDate) return 'TBA';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatCountdown(
  isoDate?: string,
  lang: AppLanguage = formatLanguage,
): { text: string; isPast: boolean; daysAway: number } | null {
  if (!isoDate) return null;
  const en = lang === 'en';
  // Reine Datumsangaben (auch als `…T12:00:00Z`) nach Kalendertagen zählen, nicht nach Stunden
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})(T12:00:00Z)?$/.exec(isoDate);
  const now = new Date();
  const target = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])).getTime()
    : new Date(isoDate).getTime();
  if (Number.isNaN(target)) return null;

  const from = dateOnly ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() : now.getTime();
  const diffMs = target - from;
  const dayMs = 1000 * 60 * 60 * 24;
  const diffDays = dateOnly ? Math.round(diffMs / dayMs) : Math.ceil(diffMs / dayMs);

  if (dateOnly ? diffDays < 0 : diffMs <= 0) {
    return { text: en ? 'Out now' : 'Bereits erschienen', isPast: true, daysAway: diffDays };
  }
  if (dateOnly && diffDays === 0) {
    return { text: en ? 'Today' : 'Heute', isPast: false, daysAway: 0 };
  }
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  if (!dateOnly && diffHours < 24) {
    const hours = Math.max(1, diffHours);
    return { text: en ? `In ${hours}h` : `In ${hours} Std.`, isPast: false, daysAway: 0 };
  }
  if (diffDays === 1) {
    return { text: en ? 'Tomorrow' : 'Morgen', isPast: false, daysAway: 1 };
  }
  if (diffDays <= 60) {
    return { text: en ? `In ${diffDays} days` : `In ${diffDays} Tagen`, isPast: false, daysAway: diffDays };
  }
  const months = Math.round(diffDays / 30);
  return {
    text: en ? `In about ${months} months` : `In ca. ${months} Monaten`,
    isPast: false,
    daysAway: diffDays,
  };
}

export function extractYoutubeId(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return match?.[1];
}
