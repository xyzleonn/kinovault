import type { AppSettings, MediaItem, WatchlistEntry } from '../types/media';
import { enrichMediaWithTmdb } from './mediaApi';

interface PosterApiResponse {
  posterUrl?: string;
  backdropUrl?: string;
  overview?: string;
  summaryDe?: string;
  genres?: string[];
  runtimeMinutes?: number;
  episodes?: number;
  seasons?: number;
  seasonEpisodes?: number[];
  communityRating?: number;
  ratings?: MediaItem['ratings'];
  facts?: MediaItem['facts'];
  tmdbId?: number;
  imdbId?: string;
  anilistId?: number;
  tvmazeId?: number;
  trailerUrl?: string;
  letterboxdUrl?: string;
  resolved: boolean;
}

/**
 * Resolves poster image & initial Letterboxd/TMDB metadata for an entry missing a poster.
 */
export async function resolvePosterForEntry(
  entry: WatchlistEntry,
  settings: AppSettings,
): Promise<Partial<WatchlistEntry> | null> {
  if (settings.tmdbApiKey.trim()) {
    const enriched = await enrichMediaWithTmdb(entry, settings.tmdbApiKey, settings.region);
    if (enriched.posterUrl) {
      return {
        posterUrl: enriched.posterUrl,
        backdropUrl: enriched.backdropUrl || entry.backdropUrl,
        overview: entry.overview || enriched.overview,
        summaryDe: entry.summaryDe || enriched.summaryDe,
        genres: entry.genres.length > 0 ? entry.genres : enriched.genres,
        runtimeMinutes: entry.runtimeMinutes || enriched.runtimeMinutes,
        episodes: entry.episodes || enriched.episodes,
        seasons: entry.seasons || enriched.seasons,
        seasonEpisodes: entry.seasonEpisodes?.length ? entry.seasonEpisodes : enriched.seasonEpisodes,
        communityRating: entry.communityRating || enriched.communityRating,
        ratings: { ...(entry.ratings ?? {}), ...(enriched.ratings ?? {}) },
        facts: { ...(entry.facts ?? {}), ...(enriched.facts ?? {}) },
        tmdbId: entry.tmdbId || enriched.tmdbId,
        imdbId: entry.imdbId || enriched.imdbId,
        trailerYoutubeId: entry.trailerYoutubeId || enriched.trailerYoutubeId,
        providers: entry.providers.length > 0 ? entry.providers : enriched.providers,
      };
    }
  }

  try {
    const params = new URLSearchParams();
    params.set('title', entry.title);
    params.set('mediaType', entry.mediaType);
    if (entry.year) params.set('year', String(entry.year));
    if (entry.letterboxdUrl && !entry.letterboxdUrl.includes('/search/')) {
      params.set('uri', entry.letterboxdUrl);
    }
    params.set('country', settings.region);

    const res = await fetch(`/api/poster?${params.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as PosterApiResponse;
    if (!data.resolved || !data.posterUrl) return null;

    return {
      posterUrl: data.posterUrl,
      backdropUrl: entry.backdropUrl || data.backdropUrl,
      overview: entry.overview || data.overview,
      summaryDe: entry.summaryDe || data.summaryDe,
      genres: entry.genres.length > 0 ? entry.genres : data.genres ?? [],
      runtimeMinutes: entry.runtimeMinutes || data.runtimeMinutes,
      episodes: entry.episodes || data.episodes,
      seasons: entry.seasons || data.seasons,
      seasonEpisodes: entry.seasonEpisodes?.length ? entry.seasonEpisodes : data.seasonEpisodes,
      communityRating: entry.communityRating || data.communityRating,
      ratings: data.ratings ? { ...(entry.ratings ?? {}), ...data.ratings } : entry.ratings,
      facts: data.facts ? { ...(entry.facts ?? {}), ...data.facts } : entry.facts,
      tmdbId: entry.tmdbId || data.tmdbId,
      imdbId: entry.imdbId || data.imdbId,
      anilistId: entry.anilistId || data.anilistId,
      tvmazeId: entry.tvmazeId || data.tvmazeId,
      trailerUrl: entry.trailerUrl || data.trailerUrl,
      letterboxdUrl: data.letterboxdUrl || entry.letterboxdUrl,
    };
  } catch {
    return null;
  }
}
