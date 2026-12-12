export type MediaType = 'movie' | 'tv' | 'anime';

export type WatchStatus = 'watchlist' | 'watching' | 'watched' | 'on_hold' | 'dropped';

export type StreamingAccessType = 'flatrate' | 'rent' | 'buy' | 'cinema' | 'free' | 'ads';

export type RatingSource =
  | 'auto'
  | 'user'
  | 'letterboxd'
  | 'imdb'
  | 'rotten_tomatoes'
  | 'metacritic'
  | 'tmdb'
  | 'anilist';

export type ConcreteRatingSource = Exclude<RatingSource, 'auto'>;

export interface SourceRating {
  source: ConcreteRatingSource;
  value: number;
  displayValue: string;
  normalized10: number; // 0..10 scale for uniform sorting
  votes?: number;
  url?: string;
}

export interface ProductionFacts {
  budgetUsd?: number;
  boxOfficeUsd?: number;
  tagline?: string;
  directors?: string[];
  creators?: string[];
  studios?: string[];
  cast?: string[];
  countries?: string[];
  languages?: string[];
  ageRating?: string;
  awards?: string[];
  awardsSummary?: string;
  sourceMaterial?: string;
  rankings?: string[];
  highlights?: string[];
}

export interface StreamingProvider {
  id: string;
  name: string;
  accessType: StreamingAccessType;
  logoUrl?: string;
  url?: string;
  color: string;
  shortLabel: string;
}

export interface NextEpisodeInfo {
  episode: number;
  season?: number;
  airingAt: string; // ISO date string
  title?: string;
}

export interface MediaItem {
  id: string;
  title: string;
  originalTitle?: string;
  mediaType: MediaType;
  year?: number;
  releaseDate?: string; // YYYY-MM-DD
  endDate?: string;
  posterUrl?: string;
  backdropUrl?: string;
  overview?: string;
  summaryDe?: string;
  genres: string[];
  runtimeMinutes?: number;
  episodes?: number;
  seasons?: number;
  seasonEpisodes?: number[]; // Episodes per season (index 0 = Season 1)
  communityRating?: number; // legacy 0-10 fallback
  ratings?: Partial<Record<ConcreteRatingSource, SourceRating>>;
  facts?: ProductionFacts;
  detailsEnrichedAt?: string;
  trailerYoutubeId?: string;
  trailerUrl?: string;
  providers: StreamingProvider[];
  nextEpisode?: NextEpisodeInfo;
  statusTag?: 'upcoming' | 'airing' | 'released';
  tmdbId?: number;
  imdbId?: string;
  anilistId?: number;
  tvmazeId?: number;
  letterboxdSlug?: string;
  letterboxdUrl?: string;
  justwatchUrl?: string;
  source: 'curated' | 'tmdb' | 'anilist' | 'tvmaze' | 'itunes' | 'letterboxd' | 'justwatch' | 'manual';
}

export interface WatchlistEntry extends MediaItem {
  watchStatus: WatchStatus;
  userRating?: number; // 0.5 to 5.0 (Letterboxd half-star style)
  watchedEpisodes: number;
  currentSeason?: number; // 1-based season number
  currentEpisodeInSeason?: number; // 1-based episode logged by user
  episodeNumberingMode?: 'auto' | 'per_season' | 'absolute';
  favorite?: boolean;
  notes?: string;
  addedAt: string;
  updatedAt: string;
  watchedAt?: string;
  syncedFromLetterboxd?: boolean;
  syncedFromAniList?: boolean;
  letterboxdRewatch?: boolean;
}

export interface CustomList {
  id: string;
  name: string;
  description?: string;
  emoji: string;
  ranked: boolean;
  itemIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseEvent {
  id: string;
  media: MediaItem;
  date: string;
  label: string;
  isEpisode?: boolean;
  inWatchlist?: boolean;
}

export type WatchRegion = 'DE' | 'AT' | 'CH' | 'US' | 'GB';

export type AppLanguage = 'de' | 'en';

export type SeasonalThemeId = 'auto' | 'winter' | 'spring' | 'summer' | 'autumn' | 'halloween' | 'off';

export type ResolvedSeason = Exclude<SeasonalThemeId, 'auto' | 'off'> | 'none';

export interface AppSettings {
  letterboxdUsername: string;
  letterboxdLastSync?: string;
  letterboxdAutoSync: boolean;
  letterboxdImportReviews: boolean;
  anilistUsername: string;
  anilistLastSync?: string;
  anilistAutoSync: boolean;
  tmdbApiKey: string;
  omdbApiKey: string;
  geminiApiKey: string;
  preferredRatingSource: RatingSource;
  region: WatchRegion;
  language: AppLanguage;
  enabledMediaTypes: MediaType[];
  onboardingCompleted?: boolean;
  mySubscriptions: string[];
  theme: 'dark' | 'light' | 'system';
  seasonalThemeEnabled: boolean;
  seasonalTheme: SeasonalThemeId;
  seasonalParticles: boolean;
  mascotEnabled: boolean;
  desktopTrayEnabled: boolean;
  desktopNotificationsEnabled: boolean;
  globalRollyShortcutEnabled: boolean;
  cloudSyncEnabled: boolean;
  cloudSyncUrl: string;
  cloudSyncCode: string;
  cloudSyncLastAt?: string;
  cloudSyncIncludeApiKeys: boolean;
  autoCheckUpdates: boolean;
  skippedUpdateVersion: string;
}

export interface TasteProfile {
  topGenres: { genre: string; score: number }[];
  preferredTypes: Record<MediaType, number>;
  averageRating: number;
  totalWatched: number;
  totalWatchlist: number;
  totalHoursEstimated: number;
}

export interface SyncSummary {
  added: number;
  updated: number;
  watchlistCount: number;
  watchedCount: number;
  privateWatchlist?: boolean;
  sourceLabel: string;
}
