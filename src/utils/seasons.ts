import type { AppSettings, ResolvedSeason, SeasonalThemeId } from '../types/media';
import { tr } from './i18n';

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
    get tagline() { return tr('Winter-Kinoabend mit eisigem Glow & Schneeflocken', 'Winter movie night with an icy glow & snowflakes'); },
    particleSymbol: '❄',
  },
  spring: {
    id: 'spring',
    get label() { return tr('Frühling / Sakura', 'Spring / Sakura'); },
    get shortLabel() { return tr('Frühling', 'Spring'); },
    emoji: '🌸',
    get tagline() { return tr('Sanfte Kirschblüten-Akzente & frische Anime-Season', 'Soft cherry blossom accents & a fresh anime season'); },
    particleSymbol: '✿',
  },
  summer: {
    id: 'summer',
    get label() { return tr('Sommer / Open-Air', 'Summer / Open-Air'); },
    get shortLabel() { return tr('Sommer', 'Summer'); },
    emoji: '☀️',
    get tagline() { return tr('Warmer Golden-Hour-Flair & Sommer-Blockbuster', 'Warm golden-hour flair & summer blockbusters'); },
    particleSymbol: '✦',
  },
  autumn: {
    id: 'autumn',
    get label() { return tr('Herbst / Cozy Amber', 'Autumn / Cozy Amber'); },
    get shortLabel() { return tr('Herbst', 'Autumn'); },
    emoji: '🍁',
    get tagline() { return tr('Warme Bernstein-Töne & gemütliche Serien-Abende', 'Warm amber tones & cozy series nights'); },
    particleSymbol: '🍂',
  },
  halloween: {
    id: 'halloween',
    label: 'Halloween / Spooky',
    shortLabel: 'Halloween',
    emoji: '🎃',
    get tagline() { return tr('Neon-Kürbis & Grusel-Kino-Atmosphäre', 'Neon pumpkin & spooky cinema atmosphere'); },
    particleSymbol: '✦',
  },
};

export const SEASONAL_THEME_OPTIONS: { id: SeasonalThemeId; label: string }[] = [
  { id: 'auto', get label() { return tr('Automatisch nach Jahreszeit', 'Automatic by season'); } },
  { id: 'winter', label: '❄️ Winter / Cozy Cinema' },
  { id: 'spring', get label() { return tr('🌸 Frühling / Sakura', '🌸 Spring / Sakura'); } },
  { id: 'summer', get label() { return tr('☀️ Sommer / Open-Air', '☀️ Summer / Open-Air'); } },
  { id: 'autumn', get label() { return tr('🍁 Herbst / Cozy Amber', '🍁 Autumn / Cozy Amber'); } },
  { id: 'halloween', label: '🎃 Halloween / Spooky' },
  { id: 'off', get label() { return tr('Aus (Klassisch)', 'Off (classic)'); } },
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
