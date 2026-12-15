import type { MediaItem, MediaType, WatchlistEntry } from '../types/media';
import { tr } from './i18n';

export type EpisodeNumberingMode = 'auto' | 'per_season' | 'absolute';

export type BingePaceId = '1h' | '2h' | '3h' | '1ep';

export interface BingePaceOption {
  id: BingePaceId;
  label: string;
  shortLabel: string;
  minutesPerDay?: number;
  episodesPerDay?: number;
}

export const BINGE_PACE_OPTIONS: BingePaceOption[] = [
  { id: '1h', get label() { return tr('1 Std. / Tag', '1 hr / day'); }, get shortLabel() { return tr('1 Std./Tag', '1 hr/day'); }, minutesPerDay: 60 },
  { id: '2h', get label() { return tr('2 Std. / Tag', '2 hrs / day'); }, get shortLabel() { return tr('2 Std./Tag', '2 hrs/day'); }, minutesPerDay: 120 },
  { id: '3h', get label() { return tr('3 Std. / Tag', '3 hrs / day'); }, get shortLabel() { return tr('3 Std./Tag', '3 hrs/day'); }, minutesPerDay: 180 },
  { id: '1ep', get label() { return tr('1 Folge / Tag', '1 episode / day'); }, get shortLabel() { return tr('1 Folge/Tag', '1 ep/day'); }, episodesPerDay: 1 },
];

export interface WatchTimeSummary {
  totalEpisodes: number | null;
  totalSeasons: number;
  seasonEpisodes: number[] | null;
  minutesPerEpisode: number;
  isRuntimeEstimated: boolean;
  watchedTotalEpisodes: number;
  remainingEpisodes: number | null;
  displaySeason: number;
  displayEpisodeInSeason: number;
  effectiveMode: 'per_season' | 'absolute';
  interpretedAsAbsolute: boolean;
  totalMinutes: number | null;
  watchedMinutes: number;
  remainingMinutes: number | null;
  progressPercent: number;
  isFinished: boolean;
  estimatedDaysRemaining: number | null;
  estimatedDaysFromStart: number | null;
}

export function getDefaultEpisodeMinutes(mediaType: MediaType): number {
  if (mediaType === 'anime') return 24;
  if (mediaType === 'tv') return 45;
  return 115;
}

export function resolveMinutesPerEpisode(item: Pick<MediaItem, 'runtimeMinutes' | 'mediaType'>): {
  minutes: number;
  estimated: boolean;
} {
  if (item.runtimeMinutes && item.runtimeMinutes > 0) {
    return { minutes: item.runtimeMinutes, estimated: false };
  }
  return { minutes: getDefaultEpisodeMinutes(item.mediaType), estimated: true };
}

export function resolveTotalEpisodes(item: Pick<MediaItem, 'episodes' | 'seasonEpisodes' | 'mediaType'>): number | null {
  if (item.mediaType === 'movie') return 1;
  const fromSeasons =
    item.seasonEpisodes && item.seasonEpisodes.length > 0
      ? item.seasonEpisodes.reduce((sum, count) => sum + Math.max(0, count), 0)
      : 0;
  const declared = item.episodes && item.episodes > 0 ? item.episodes : 0;
  const best = Math.max(fromSeasons, declared);
  return best > 0 ? best : null;
}

export function resolveTotalSeasons(item: Pick<MediaItem, 'seasons' | 'seasonEpisodes' | 'mediaType'>): number {
  if (item.mediaType === 'movie') return 1;
  const fromArr = item.seasonEpisodes?.length ?? 0;
  const declared = item.seasons && item.seasons > 0 ? item.seasons : 0;
  return Math.max(1, fromArr, declared);
}

/**
 * Maps a logged (season, episode) pair to a total watched episode count across the series.
 * Supports both per-season numbering (S2 E5) and cumulative/absolute numbering (e.g. S2 E34).
 */
export function seasonEpisodeToTotal(params: {
  season: number;
  episode: number;
  seasonEpisodes?: number[];
  totalEpisodes?: number | null;
  totalSeasons?: number;
  mediaType?: MediaType;
  mode?: EpisodeNumberingMode;
}): {
  watchedTotal: number;
  effectiveMode: 'per_season' | 'absolute';
  interpretedAsAbsolute: boolean;
} {
  const season = Math.max(1, Math.floor(params.season || 1));
  const episode = Math.max(0, Math.floor(params.episode || 0));
  const mode = params.mode ?? 'auto';

  if (episode === 0 && season === 1) {
    return { watchedTotal: 0, effectiveMode: 'per_season', interpretedAsAbsolute: false };
  }

  if (mode === 'absolute') {
    return { watchedTotal: episode, effectiveMode: 'absolute', interpretedAsAbsolute: false };
  }

  const sArr = params.seasonEpisodes && params.seasonEpisodes.length > 0 ? params.seasonEpisodes : null;

  if (sArr) {
    // If metadata only has 1 continuous season (e.g. One Piece [1180]) and user enters Staffel > 1,
    // treat episode as cumulative rather than adding 1180!
    if (season > sArr.length) {
      if (sArr.length === 1) {
        return { watchedTotal: episode, effectiveMode: 'absolute', interpretedAsAbsolute: true };
      }
    }

    const sIdx = Math.min(season - 1, sArr.length - 1);
    const currentSeasonLen = sArr[sIdx] ?? 12;
    let prior = 0;
    for (let i = 0; i < Math.min(season - 1, sArr.length); i++) {
      prior += sArr[i] ?? 12;
    }

    // Smart detection: e.g. user logs "Staffel 2, Folge 34" on a 24+24 anime -> 34 is cumulative!
    if (mode === 'auto' && season > 1 && episode > currentSeasonLen) {
      return { watchedTotal: episode, effectiveMode: 'absolute', interpretedAsAbsolute: true };
    }

    return {
      watchedTotal: prior + episode,
      effectiveMode: 'per_season',
      interpretedAsAbsolute: false,
    };
  }

  // Fallback without exact per-season episode counts
  if (season <= 1) {
    return { watchedTotal: episode, effectiveMode: 'per_season', interpretedAsAbsolute: false };
  }

  const totalEps = params.totalEpisodes ?? null;
  const totalSeasons = params.totalSeasons && params.totalSeasons > 1 ? params.totalSeasons : null;

  // If show is modeled as 1 continuous season (e.g. One Piece 1180 eps, seasons=1) and user enters S2 E34:
  if (!totalSeasons && totalEps && totalEps > 50) {
    return { watchedTotal: episode, effectiveMode: 'absolute', interpretedAsAbsolute: true };
  }

  const estimatedSeasonLen =
    totalEps && totalSeasons
      ? Math.max(1, Math.round(totalEps / totalSeasons))
      : params.mediaType === 'anime'
        ? 12
        : 10;

  if (mode === 'auto' && episode > estimatedSeasonLen) {
    return { watchedTotal: episode, effectiveMode: 'absolute', interpretedAsAbsolute: true };
  }

  return {
    watchedTotal: (season - 1) * estimatedSeasonLen + episode,
    effectiveMode: 'per_season',
    interpretedAsAbsolute: false,
  };
}

/**
 * Converts a cumulative watched episode total back into (season, episodeInSeason).
 */
export function totalToSeasonEpisode(params: {
  watchedTotal: number;
  seasonEpisodes?: number[];
  totalEpisodes?: number | null;
  totalSeasons?: number;
  mediaType?: MediaType;
}): { season: number; episodeInSeason: number } {
  const total = Math.max(0, Math.floor(params.watchedTotal || 0));
  if (total === 0) return { season: 1, episodeInSeason: 0 };

  const sArr = params.seasonEpisodes && params.seasonEpisodes.length > 0 ? params.seasonEpisodes : null;
  if (sArr) {
    let remaining = total;
    for (let i = 0; i < sArr.length; i++) {
      const len = Math.max(1, sArr[i]);
      if (remaining <= len || i === sArr.length - 1) {
        return { season: i + 1, episodeInSeason: remaining };
      }
      remaining -= len;
    }
  }

  const totalEps = params.totalEpisodes ?? null;
  const totalSeasons = params.totalSeasons && params.totalSeasons > 1 ? params.totalSeasons : 1;
  if (totalSeasons <= 1) {
    return { season: 1, episodeInSeason: total };
  }

  const avgSeasonLen =
    totalEps && totalEps > 0
      ? Math.max(1, Math.round(totalEps / totalSeasons))
      : params.mediaType === 'anime'
        ? 12
        : 10;

  const season = Math.min(totalSeasons, Math.floor((total - 1) / avgSeasonLen) + 1);
  const episodeInSeason = total - (season - 1) * avgSeasonLen;
  return { season, episodeInSeason };
}

function computeDays(minutes: number | null, episodes: number | null, pace: BingePaceId): number | null {
  if (minutes === null || minutes <= 0) return minutes === 0 ? 0 : null;
  const opt = BINGE_PACE_OPTIONS.find((p) => p.id === pace) ?? BINGE_PACE_OPTIONS[1];
  if (opt.episodesPerDay && episodes !== null) {
    return episodes / opt.episodesPerDay;
  }
  const perDay = opt.minutesPerDay ?? 120;
  return minutes / perDay;
}

/**
 * Computes full & remaining watch-time metrics for any MediaItem + optional WatchlistEntry.
 */
export function computeWatchTimeSummary(
  item: MediaItem,
  entry?: WatchlistEntry,
  pace: BingePaceId = '2h',
): WatchTimeSummary {
  const totalEpisodes = resolveTotalEpisodes(item);
  const totalSeasons = resolveTotalSeasons(item);
  const seasonEpisodes =
    item.seasonEpisodes && item.seasonEpisodes.length > 0 ? item.seasonEpisodes : null;
  const { minutes: minutesPerEpisode, estimated: isRuntimeEstimated } = resolveMinutesPerEpisode(item);

  const mode: EpisodeNumberingMode = entry?.episodeNumberingMode ?? 'auto';

  let watchedTotalEpisodes = Math.max(0, entry?.watchedEpisodes ?? 0);
  let displaySeason = 1;
  let displayEpisodeInSeason = 0;
  let effectiveMode: 'per_season' | 'absolute' = 'per_season';
  let interpretedAsAbsolute = false;

  if (entry?.watchStatus === 'watched' && totalEpisodes !== null && watchedTotalEpisodes < totalEpisodes) {
    watchedTotalEpisodes = totalEpisodes;
  }

  if (entry?.currentSeason !== undefined && entry?.currentEpisodeInSeason !== undefined) {
    const mapped = seasonEpisodeToTotal({
      season: entry.currentSeason,
      episode: entry.currentEpisodeInSeason,
      seasonEpisodes: seasonEpisodes ?? undefined,
      totalEpisodes,
      totalSeasons,
      mediaType: item.mediaType,
      mode,
    });
    watchedTotalEpisodes = mapped.watchedTotal;
    effectiveMode = mapped.effectiveMode;
    interpretedAsAbsolute = mapped.interpretedAsAbsolute;

    if (mapped.effectiveMode === 'absolute') {
      const converted = totalToSeasonEpisode({
        watchedTotal: watchedTotalEpisodes,
        seasonEpisodes: seasonEpisodes ?? undefined,
        totalEpisodes,
        totalSeasons,
        mediaType: item.mediaType,
      });
      displaySeason = entry.currentSeason || converted.season;
      displayEpisodeInSeason = converted.episodeInSeason;
    } else {
      displaySeason = Math.max(1, entry.currentSeason);
      displayEpisodeInSeason = Math.max(0, entry.currentEpisodeInSeason);
    }
  } else {
    const converted = totalToSeasonEpisode({
      watchedTotal: watchedTotalEpisodes,
      seasonEpisodes: seasonEpisodes ?? undefined,
      totalEpisodes,
      totalSeasons,
      mediaType: item.mediaType,
    });
    displaySeason = converted.season;
    displayEpisodeInSeason = converted.episodeInSeason;
  }

  // Clamp remaining safely if totalEpisodes is known
  const effectiveWatched =
    totalEpisodes !== null ? Math.min(watchedTotalEpisodes, totalEpisodes) : watchedTotalEpisodes;
  const remainingEpisodes =
    totalEpisodes !== null ? Math.max(0, totalEpisodes - effectiveWatched) : null;

  const totalMinutes = totalEpisodes !== null ? totalEpisodes * minutesPerEpisode : null;
  const watchedMinutes = effectiveWatched * minutesPerEpisode;
  const remainingMinutes = remainingEpisodes !== null ? remainingEpisodes * minutesPerEpisode : null;

  const progressPercent =
    totalEpisodes !== null && totalEpisodes > 0
      ? Math.min(100, Math.round((effectiveWatched / totalEpisodes) * 100))
      : entry?.watchStatus === 'watched'
        ? 100
        : 0;

  const isFinished =
    entry?.watchStatus === 'watched' ||
    (totalEpisodes !== null && totalEpisodes > 0 && effectiveWatched >= totalEpisodes);

  return {
    totalEpisodes,
    totalSeasons,
    seasonEpisodes,
    minutesPerEpisode,
    isRuntimeEstimated,
    watchedTotalEpisodes: effectiveWatched,
    remainingEpisodes,
    displaySeason,
    displayEpisodeInSeason,
    effectiveMode,
    interpretedAsAbsolute,
    totalMinutes,
    watchedMinutes,
    remainingMinutes,
    progressPercent,
    isFinished,
    estimatedDaysRemaining: computeDays(remainingMinutes, remainingEpisodes, pace),
    estimatedDaysFromStart: computeDays(totalMinutes, totalEpisodes, pace),
  };
}

/**
 * Formats a minute duration in the current UI language.
 * - < 60m -> "45 Min." / "45 min"
 * - < 24h -> "5 Std. 36 Min." / "5 hr 36 min"
 * - >= 24h -> "2 Tage 4 Std." / "2 days 4 hr" (plus total hours in parentheses when !compact)
 */
export function formatDurationGerman(totalMinutes: number | null, compact = false): string {
  if (totalMinutes === null || !Number.isFinite(totalMinutes)) return tr('Unbekannt', 'Unknown');
  const minUnit = tr('Min.', 'min');
  const hourUnit = tr('Std.', 'hr');
  const rounded = Math.max(0, Math.round(totalMinutes));
  if (rounded === 0) return `0 ${minUnit}`;

  if (rounded < 60) {
    return `${rounded} ${minUnit}`;
  }

  const totalHours = Math.floor(rounded / 60);
  const mins = rounded % 60;

  if (totalHours < 24) {
    if (compact) {
      return mins > 0 ? `${totalHours}h ${mins}m` : `${totalHours} ${hourUnit}`;
    }
    return mins > 0 ? `${totalHours} ${hourUnit} ${mins} ${minUnit}` : `${totalHours} ${hourUnit}`;
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  const dayLabel = days === 1 ? tr('Tag', 'day') : tr('Tage', 'days');

  if (compact) {
    return remHours > 0 ? `${days}${tr('T', 'd')} ${remHours}h` : `${days} ${dayLabel}`;
  }

  const base = remHours > 0 ? `${days} ${dayLabel} ${remHours} ${hourUnit}` : `${days} ${dayLabel}`;
  return `${base} (${totalHours} ${hourUnit})`;
}

export function formatDaysEstimate(days: number | null): string | null {
  if (days === null || !Number.isFinite(days)) return null;
  if (days <= 0) return tr('Fertig!', 'Done!');
  if (days < 1) return tr('< 1 Tag', '< 1 day');
  const ceilDays = Math.ceil(days);
  if (ceilDays === 1) return tr('~1 Tag', '~1 day');
  if (ceilDays >= 60) {
    const months = Math.round((ceilDays / 30) * 10) / 10;
    return tr(
      `~${months.toString().replace('.', ',')} Monate (${ceilDays} Tage)`,
      `~${months} months (${ceilDays} days)`,
    );
  }
  return tr(`~${ceilDays} Tage`, `~${ceilDays} days`);
}
