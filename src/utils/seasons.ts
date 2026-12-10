import type { AppSettings, ResolvedSeason, SeasonalThemeId } from '../types/media';

export interface SeasonMeta {
  id: Exclude<ResolvedSeason, 'none'>;
  label: string;
  shortLabel: string;
  emoji: string;
  tagline: string;
  particleSymbol: string;
}

export const SEASON_META: Record<Exclude<ResolvedSeason, 'none'>, SeasonMeta> = {
  winter: {
    id: 'winter',
    label: 'Winter / Cozy Cinema',
    shortLabel: 'Winter',
    emoji: '❄️',
    tagline: 'Winter-Kinoabend mit eisigem Glow & Schneeflocken',
    particleSymbol: '❄',
  },
  spring: {
    id: 'spring',
    label: 'Frühling / Sakura',
    shortLabel: 'Frühling',
    emoji: '🌸',
    tagline: 'Sanfte Kirschblüten-Akzente & frische Anime-Season',
    particleSymbol: '✿',
  },
  summer: {
    id: 'summer',
    label: 'Sommer / Open-Air',
    shortLabel: 'Sommer',
    emoji: '☀️',
    tagline: 'Warmer Golden-Hour-Flair & Sommer-Blockbuster',
    particleSymbol: '✦',
  },
  autumn: {
    id: 'autumn',
    label: 'Herbst / Cozy Amber',
    shortLabel: 'Herbst',
    emoji: '🍁',
    tagline: 'Warme Bernstein-Töne & gemütliche Serien-Abende',
    particleSymbol: '🍂',
  },
  halloween: {
    id: 'halloween',
    label: 'Halloween / Spooky',
    shortLabel: 'Halloween',
    emoji: '🎃',
    tagline: 'Neon-Kürbis & Grusel-Kino-Atmosphäre',
    particleSymbol: '✦',
  },
};

export const SEASONAL_THEME_OPTIONS: { id: SeasonalThemeId; label: string }[] = [
  { id: 'auto', label: 'Automatisch nach Jahreszeit' },
  { id: 'winter', label: '❄️ Winter / Cozy Cinema' },
  { id: 'spring', label: '🌸 Frühling / Sakura' },
  { id: 'summer', label: '☀️ Sommer / Open-Air' },
  { id: 'autumn', label: '🍁 Herbst / Cozy Amber' },
  { id: 'halloween', label: '🎃 Halloween / Spooky' },
  { id: 'off', label: 'Aus (Klassisch)' },
];

export function detectCalendarSeason(date = new Date()): Exclude<ResolvedSeason, 'none'> {
  const month = date.getMonth() + 1; // 1..12
  const day = date.getDate();

  if ((month === 10 && day >= 20) || (month === 11 && day <= 2)) {
    return 'halloween';
  }
  if (month === 12 || month === 1 || month === 2) return 'winter';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  return 'autumn';
}

export function resolveActiveSeason(settings: AppSettings): ResolvedSeason {
  if (!settings.seasonalThemeEnabled || settings.seasonalTheme === 'off') {
    return 'none';
  }
  if (settings.seasonalTheme === 'auto') {
    return detectCalendarSeason();
  }
  return settings.seasonalTheme;
}
