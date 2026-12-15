import type {
  AppSettings,
  MediaItem,
  MediaType,
  ReleaseEvent,
  StreamingProvider,
  WatchRegion,
} from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { makeProvider, normalizeProviderName } from './streamingHelpers';
import { dedupeMediaList } from '../utils/dedupe';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const TVMAZE_ENDPOINT = 'https://api.tvmaze.com';
const TMDB_ENDPOINT = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Abenteuer',
  16: 'Animation',
  35: 'Komödie',
  80: 'Krimi',
  99: 'Doku',
  18: 'Drama',
  10751: 'Familie',
  14: 'Fantasy',
  36: 'Geschichte',
  27: 'Horror',
  10402: 'Musik',
  9648: 'Mystery',
  10749: 'Romantik',
  878: 'Sci-Fi',
  10770: 'TV-Film',
  53: 'Thriller',
  10752: 'Krieg',
  37: 'Western',
  10759: 'Action & Abenteuer',
  10765: 'Sci-Fi & Fantasy',
  10768: 'Politik & Krieg',
};

function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatAniListDate(date?: { year?: number; month?: number; day?: number } | null): string | undefined {
  // Ohne Monat und Tag kein erfundenes Datum (sonst „1. Januar“ im Kalender)
  if (!date?.year || !date.month || !date.day) return undefined;
  const m = String(date.month).padStart(2, '0');
  const d = String(date.day).padStart(2, '0');
  return `${date.year}-${m}-${d}`;
}

interface AniListRawMedia {
  id: number;
  title?: { english?: string; romaji?: string; native?: string };
  description?: string;
  genres?: string[];
  episodes?: number;
  duration?: number;
  averageScore?: number;
  popularity?: number;
  favourites?: number;
  source?: string;
  countryOfOrigin?: string;
  status?: string;
  seasonYear?: number;
  startDate?: { year?: number; month?: number; day?: number };
  coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string;
  trailer?: { id?: string; site?: string };
  nextAiringEpisode?: { episode: number; airingAt: number };
  externalLinks?: { site: string; url: string; type?: string }[];
  studios?: { nodes?: { name: string }[] };
  rankings?: { rank: number; type: string; allTime: boolean; context: string }[];
}

const ANILIST_SOURCE_LABELS: Record<string, string> = {
  MANGA: 'Manga',
  LIGHT_NOVEL: 'Light Novel',
  ORIGINAL: 'Originalwerk',
  VISUAL_NOVEL: 'Visual Novel',
  VIDEO_GAME: 'Videospiel',
  WEB_NOVEL: 'Web Novel',
  NOVEL: 'Roman',
};

function mapAniListMedia(raw: AniListRawMedia): MediaItem {
  const title = raw.title?.english || raw.title?.romaji || raw.title?.native || 'Unbekannter Anime';
  const streamingLinks = (raw.externalLinks ?? []).filter((l) => {
    const s = l.site.toLowerCase();
    return (
      l.type === 'STREAMING' ||
      s.includes('crunchyroll') ||
      s.includes('netflix') ||
      s.includes('disney') ||
      s.includes('amazon') ||
      s.includes('hidive') ||
      s.includes('adn') ||
      s.includes('hulu')
    );
  });

  const seenProviders = new Set<string>();
  const providers: StreamingProvider[] = [];
  for (const link of streamingLinks) {
    const p = normalizeProviderName(link.site, 'flatrate', title, link.url);
    if (!seenProviders.has(p.id)) {
      seenProviders.add(p.id);
      providers.push(p);
    }
  }
  if (providers.length === 0) {
    providers.push(makeProvider('crunchyroll', 'flatrate', title));
  }

  const releaseDate = formatAniListDate(raw.startDate);
  const year = raw.seasonYear ?? raw.startDate?.year;
  const studios = (raw.studios?.nodes ?? []).map((n) => n.name).filter(Boolean).slice(0, 3);
  const rankings = (raw.rankings ?? [])
    .filter((r) => r.allTime && r.rank <= 100)
    .slice(0, 2)
    .map((r) =>
      r.type === 'RATED'
        ? `#${r.rank} Bestbewerteter Anime aller Zeiten`
        : `#${r.rank} Beliebtester Anime aller Zeiten`,
    );

  const ratings: MediaItem['ratings'] = raw.averageScore
    ? {
        anilist: {
          source: 'anilist',
          value: raw.averageScore,
          displayValue: `${raw.averageScore}%`,
          normalized10: Number((raw.averageScore / 10).toFixed(1)),
          votes: raw.popularity,
          url: `https://anilist.co/anime/${raw.id}`,
        },
      }
    : undefined;

  return {
    id: `anilist-${raw.id}`,
    anilistId: raw.id,
    title,
    originalTitle: raw.title?.romaji || raw.title?.native,
    mediaType: 'anime',
    year,
    releaseDate,
    posterUrl: raw.coverImage?.extraLarge || raw.coverImage?.large,
    backdropUrl: raw.bannerImage || raw.coverImage?.extraLarge,
    overview: stripHtml(raw.description),
    genres: (raw.genres ?? []).slice(0, 4),
    runtimeMinutes: raw.duration ?? 24,
    episodes:
      raw.episodes && raw.episodes > 0
        ? raw.episodes
        : raw.nextAiringEpisode?.episode && raw.nextAiringEpisode.episode > 1
          ? raw.nextAiringEpisode.episode - 1
          : undefined,
    communityRating: raw.averageScore ? Number((raw.averageScore / 10).toFixed(1)) : undefined,
    ratings,
    facts: {
      studios: studios.length > 0 ? studios : undefined,
      rankings: rankings.length > 0 ? rankings : undefined,
      sourceMaterial: raw.source ? ANILIST_SOURCE_LABELS[raw.source] || raw.source : undefined,
      countries: raw.countryOfOrigin === 'JP' ? ['Japan'] : raw.countryOfOrigin ? [raw.countryOfOrigin] : undefined,
    },
    trailerYoutubeId: raw.trailer?.site === 'youtube' ? raw.trailer.id : undefined,
    providers,
    nextEpisode: raw.nextAiringEpisode
      ? {
          episode: raw.nextAiringEpisode.episode,
          airingAt: new Date(raw.nextAiringEpisode.airingAt * 1000).toISOString(),
        }
      : undefined,
    statusTag:
      raw.status === 'NOT_YET_RELEASED'
        ? 'upcoming'
        : raw.status === 'RELEASING'
          ? 'airing'
          : 'released',
    source: 'anilist',
  };
}

const ANILIST_MEDIA_FIELDS = `
  id
  title { english romaji native }
  description(asHtml: false)
  genres
  episodes
  duration
  averageScore
  popularity
  favourites
  source
  countryOfOrigin
  status
  seasonYear
  startDate { year month day }
  coverImage { extraLarge large }
  bannerImage
  trailer { id site }
  nextAiringEpisode { episode airingAt }
  externalLinks { site url type }
  studios(isMain: true) { nodes { name } }
  rankings { rank type allTime context }
`;

async function queryAniList<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data as T;
  } catch {
    return null;
  }
}

export async function searchAnimeLive(term: string): Promise<MediaItem[]> {
  const query = `
    query ($search: String) {
      Page(page: 1, perPage: 12) {
        media(search: $search, type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
    }
  `;
  const data = await queryAniList<{ Page?: { media?: AniListRawMedia[] } }>(query, { search: term });
  return (data?.Page?.media ?? []).map(mapAniListMedia);
}

export async function fetchLiveAnimeDiscover(): Promise<{
  trending: MediaItem[];
  upcoming: MediaItem[];
  airingEvents: ReleaseEvent[];
  hydratedById: Record<number, MediaItem>;
}> {
  const nowSec = Math.floor(Date.now() / 1000);
  const query = `
    query ($now: Int, $curatedIds: [Int]) {
      trending: Page(page: 1, perPage: 20) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
      upcoming: Page(page: 1, perPage: 20) {
        media(type: ANIME, status: NOT_YET_RELEASED, isAdult: false, sort: POPULARITY_DESC) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
      curated: Page(page: 1, perPage: 10) {
        media(id_in: $curatedIds, type: ANIME) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
      schedule: Page(page: 1, perPage: 14) {
        airingSchedules(airingAt_greater: $now, sort: TIME) {
          id
          episode
          airingAt
          media {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    }
  `;

  const data = await queryAniList<{
    trending?: { media?: AniListRawMedia[] };
    upcoming?: { media?: AniListRawMedia[] };
    curated?: { media?: AniListRawMedia[] };
    schedule?: {
      airingSchedules?: { id: number; episode: number; airingAt: number; media: AniListRawMedia }[];
    };
  }>(query, { now: nowSec, curatedIds: [154587, 171018, 171627, 161645] });

  const trending = dedupeMediaList((data?.trending?.media ?? []).map(mapAniListMedia));
  const upcoming = dedupeMediaList((data?.upcoming?.media ?? []).map(mapAniListMedia));
  const hydratedById: Record<number, MediaItem> = {};
  for (const raw of data?.curated?.media ?? []) {
    hydratedById[raw.id] = mapAniListMedia(raw);
  }

  const seenScheduleMedia = new Set<number>();
  const airingEvents: ReleaseEvent[] = [];
  for (const entry of data?.schedule?.airingSchedules ?? []) {
    if (!entry.media || seenScheduleMedia.has(entry.media.id)) continue;
    seenScheduleMedia.add(entry.media.id);
    const media = mapAniListMedia(entry.media);
    airingEvents.push({
      id: `airing-${entry.id}`,
      media,
      date: new Date(entry.airingAt * 1000).toISOString(),
      label: `Folge ${entry.episode}`,
      isEpisode: true,
    });
  }

  return { trending, upcoming, airingEvents, hydratedById };
}

/* ==================== TVMAZE (Live Free TV Series) ==================== */

interface TvMazeShow {
  id: number;
  name: string;
  premiered?: string;
  ended?: string;
  status?: string;
  runtime?: number;
  averageRuntime?: number;
  genres?: string[];
  rating?: { average?: number };
  summary?: string;
  image?: { original?: string; medium?: string };
  network?: { name?: string } | null;
  webChannel?: { name?: string } | null;
  officialSite?: string;
}

function mapTvMazeShow(show: TvMazeShow): MediaItem {
  const networkName = show.webChannel?.name || show.network?.name;
  const providers: StreamingProvider[] = networkName
    ? [normalizeProviderName(networkName, 'flatrate', show.name, show.officialSite)]
    : [];
  const isAnime = (show.genres ?? []).some((g) => g.toLowerCase() === 'anime');

  return {
    id: `tvmaze-${show.id}`,
    tvmazeId: show.id,
    title: show.name,
    mediaType: isAnime ? 'anime' : 'tv',
    year: show.premiered ? Number.parseInt(show.premiered.slice(0, 4), 10) : undefined,
    releaseDate: show.premiered,
    posterUrl: show.image?.original || show.image?.medium,
    backdropUrl: show.image?.original,
    overview: stripHtml(show.summary),
    genres: (show.genres ?? []).slice(0, 4),
    runtimeMinutes: show.averageRuntime ?? show.runtime ?? (isAnime ? 24 : 45),
    communityRating: show.rating?.average ?? undefined,
    providers,
    statusTag:
      show.status === 'Running'
        ? 'airing'
        : show.status === 'In Development' || show.status === 'To Be Determined'
          ? 'upcoming'
          : 'released',
    source: 'tvmaze',
  };
}

export async function searchTvMazeLive(term: string): Promise<MediaItem[]> {
  try {
    const res = await fetch(`${TVMAZE_ENDPOINT}/search/shows?q=${encodeURIComponent(term)}`);
    if (!res.ok) return [];
    const list = (await res.json()) as { show: TvMazeShow }[];
    return list.slice(0, 10).map((row) => mapTvMazeShow(row.show));
  } catch {
    return [];
  }
}

/* ==================== iTunes Proxy (Live Free Movies + Previews) ==================== */

interface ItunesMovieResult {
  trackId: number;
  trackName: string;
  releaseDate?: string;
  artworkUrl100?: string;
  longDescription?: string;
  shortDescription?: string;
  primaryGenreName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  trackViewUrl?: string;
}

export async function searchItunesMoviesLive(
  term: string,
  region: WatchRegion = 'DE',
): Promise<MediaItem[]> {
  try {
    const res = await fetch(
      `/api/itunes/search?term=${encodeURIComponent(term)}&country=${encodeURIComponent(region)}&limit=10`,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesMovieResult[] };
    return (data.results ?? []).map((m) => {
      const releaseDate = m.releaseDate ? m.releaseDate.slice(0, 10) : undefined;
      const year = releaseDate ? Number.parseInt(releaseDate.slice(0, 4), 10) : undefined;
      const posterUrl = m.artworkUrl100
        ? m.artworkUrl100.replace(/100x100bb/, '600x900bb')
        : undefined;

      return {
        id: `itunes-${m.trackId}`,
        title: m.trackName,
        mediaType: 'movie',
        year,
        releaseDate,
        posterUrl,
        overview: m.longDescription || m.shortDescription || '',
        genres: m.primaryGenreName ? [m.primaryGenreName] : [],
        runtimeMinutes: m.trackTimeMillis ? Math.round(m.trackTimeMillis / 60000) : undefined,
        trailerUrl: m.previewUrl,
        providers: [makeProvider('appletv', 'rent', m.trackName, m.trackViewUrl)],
        statusTag: releaseDate && releaseDate > new Date().toISOString().slice(0, 10) ? 'upcoming' : 'released',
        letterboxdUrl: `https://letterboxd.com/search/${encodeURIComponent(m.trackName)}/`,
        source: 'itunes',
      };
    });
  } catch {
    return [];
  }
}

/* ==================== TMDB v3 (Optional API Key — Full Watch Providers + Trailers) ==================== */

function tmdbFetch(path: string, apiKey: string, params: Record<string, string> = {}) {
  const key = apiKey.trim();
  const isBearer = key.length > 50 || key.startsWith('eyJ');
  const url = new URL(`${TMDB_ENDPOINT}${path}`);
  if (!isBearer) {
    url.searchParams.set('api_key', key);
  }
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (isBearer) {
    headers.Authorization = `Bearer ${key}`;
  }
  return fetch(url.toString(), { headers });
}

interface TmdbRawItem {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  original_language?: string;
  runtime?: number;
  number_of_episodes?: number;
  number_of_seasons?: number;
  status?: string;
  next_episode_to_air?: {
    air_date?: string;
    episode_number: number;
    season_number: number;
    name?: string;
  } | null;
}

function mapTmdbItem(raw: TmdbRawItem, forcedType?: 'movie' | 'tv'): MediaItem {
  const rawType = forcedType ?? (raw.media_type === 'tv' ? 'tv' : 'movie');
  const genreIds = raw.genre_ids ?? raw.genres?.map((g) => g.id) ?? [];
  const isAnime = genreIds.includes(16) && raw.original_language === 'ja';
  const mediaType: MediaType = isAnime ? 'anime' : rawType;

  const title = raw.title || raw.name || 'Unbekannter Titel';
  const releaseDate = raw.release_date || raw.first_air_date;
  const year = releaseDate ? Number.parseInt(releaseDate.slice(0, 4), 10) : undefined;
  const genres =
    raw.genres?.map((g) => g.name) ??
    genreIds.map((id) => TMDB_GENRE_MAP[id]).filter((g): g is string => Boolean(g));

  const today = new Date().toISOString().slice(0, 10);

  return {
    id: `tmdb-${rawType}-${raw.id}`,
    tmdbId: raw.id,
    title,
    originalTitle: raw.original_title || raw.original_name,
    mediaType,
    year,
    releaseDate,
    posterUrl: raw.poster_path ? `${TMDB_IMG}/w500${raw.poster_path}` : undefined,
    backdropUrl: raw.backdrop_path ? `${TMDB_IMG}/w1280${raw.backdrop_path}` : undefined,
    overview: raw.overview,
    genres: genres.slice(0, 4),
    runtimeMinutes: raw.runtime,
    episodes: raw.number_of_episodes,
    seasons: raw.number_of_seasons,
    communityRating: raw.vote_average ? Number(raw.vote_average.toFixed(1)) : undefined,
    providers: [],
    nextEpisode: raw.next_episode_to_air?.air_date
      ? {
          episode: raw.next_episode_to_air.episode_number,
          season: raw.next_episode_to_air.season_number,
          airingAt: `${raw.next_episode_to_air.air_date}T18:00:00Z`,
          title: raw.next_episode_to_air.name,
        }
      : undefined,
    statusTag: releaseDate && releaseDate > today ? 'upcoming' : raw.next_episode_to_air ? 'airing' : 'released',
    letterboxdUrl:
      rawType === 'movie'
        ? `https://letterboxd.com/tmdb/${raw.id}/`
        : undefined,
    source: 'tmdb',
  };
}

export async function testTmdbApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) {
    return { ok: false, message: 'Bitte einen TMDB API-Key oder Read Access Token eingeben.' };
  }
  try {
    const res = await tmdbFetch('/configuration', apiKey);
    if (res.ok) {
      return { ok: true, message: 'TMDB verbunden! Live Streaming-Anbieter, Trailer & Releases aktiv.' };
    }
    return { ok: false, message: `TMDB lehnte den Key ab (HTTP ${res.status}).` };
  } catch {
    return { ok: false, message: 'Netzwerkfehler bei der Verbindung zu TMDB.' };
  }
}

export async function searchTmdbLive(
  query: string,
  apiKey: string,
  region: WatchRegion = 'DE',
): Promise<MediaItem[]> {
  try {
    const res = await tmdbFetch('/search/multi', apiKey, {
      query,
      language: region === 'US' || region === 'GB' ? 'en-US' : 'de-DE',
      include_adult: 'false',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: TmdbRawItem[] };
    return (data.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .slice(0, 15)
      .map((r) => mapTmdbItem(r));
  } catch {
    return [];
  }
}

export async function fetchTmdbDiscover(
  apiKey: string,
  region: WatchRegion = 'DE',
): Promise<{ trending: MediaItem[]; upcoming: MediaItem[] }> {
  const lang = region === 'US' || region === 'GB' ? 'en-US' : 'de-DE';
  try {
    const [trendingRes, upcomingRes] = await Promise.all([
      tmdbFetch('/trending/all/week', apiKey, { language: lang }),
      tmdbFetch('/movie/upcoming', apiKey, { language: lang, region }),
    ]);

    const trendingJson = trendingRes.ok ? ((await trendingRes.json()) as { results?: TmdbRawItem[] }) : {};
    const upcomingJson = upcomingRes.ok ? ((await upcomingRes.json()) as { results?: TmdbRawItem[] }) : {};

    return {
      trending: (trendingJson.results ?? [])
        .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
        .slice(0, 12)
        .map((r) => mapTmdbItem(r)),
      upcoming: (upcomingJson.results ?? []).slice(0, 12).map((r) => mapTmdbItem(r, 'movie')),
    };
  } catch {
    return { trending: [], upcoming: [] };
  }
}

export async function enrichMediaWithTmdb(
  item: MediaItem,
  apiKey: string,
  region: WatchRegion = 'DE',
): Promise<MediaItem> {
  if (!apiKey.trim()) return item;
  const lang = region === 'US' || region === 'GB' ? 'en-US' : 'de-DE';

  try {
    let tmdbId = item.tmdbId;
    let endpointType: 'movie' | 'tv' = item.mediaType === 'movie' ? 'movie' : 'tv';

    // If we don't have a TMDB ID yet (e.g. imported from Letterboxd watchlist), look it up by title + year
    if (!tmdbId) {
      const searchRes = await tmdbFetch(`/search/${endpointType}`, apiKey, {
        query: item.title,
        language: lang,
        ...(item.year ? { year: String(item.year) } : {}),
      });
      if (searchRes.ok) {
        const searchJson = (await searchRes.json()) as { results?: TmdbRawItem[] };
        if (searchJson.results?.[0]) {
          tmdbId = searchJson.results[0].id;
        }
      }
    }

    if (!tmdbId) return item;

    const detailRes = await tmdbFetch(`/${endpointType}/${tmdbId}`, apiKey, {
      language: lang,
      append_to_response: 'videos,watch/providers,credits,external_ids',
    });
    if (!detailRes.ok) return item;

    const detail = (await detailRes.json()) as TmdbRawItem & {
      budget?: number;
      revenue?: number;
      tagline?: string;
      imdb_id?: string;
      vote_count?: number;
      episode_run_time?: number[];
      seasons?: { season_number?: number; episode_count?: number }[];
      production_countries?: { name: string }[];
      production_companies?: { name: string }[];
      created_by?: { name: string }[];
      external_ids?: { imdb_id?: string };
      credits?: {
        cast?: { name: string }[];
        crew?: { name: string; job: string }[];
      };
      videos?: { results?: { key: string; site: string; type: string; official?: boolean }[] };
      'watch/providers'?: {
        results?: Record<
          string,
          {
            link?: string;
            flatrate?: { provider_id: number; provider_name: string; logo_path?: string }[];
            free?: { provider_id: number; provider_name: string; logo_path?: string }[];
            ads?: { provider_id: number; provider_name: string; logo_path?: string }[];
            rent?: { provider_id: number; provider_name: string; logo_path?: string }[];
            buy?: { provider_id: number; provider_name: string; logo_path?: string }[];
          }
        >;
      };
    };

    // Fallback to English videos if German returned none
    let videos = detail.videos?.results ?? [];
    if (videos.length === 0 && lang !== 'en-US') {
      const enVideosRes = await tmdbFetch(`/${endpointType}/${tmdbId}/videos`, apiKey, {
        language: 'en-US',
      });
      if (enVideosRes.ok) {
        const enJson = (await enVideosRes.json()) as {
          results?: { key: string; site: string; type: string; official?: boolean }[];
        };
        videos = enJson.results ?? [];
      }
    }

    const ytTrailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
      videos.find((v) => v.site === 'YouTube');

    const regionProviders = detail['watch/providers']?.results?.[region];
    const providers: StreamingProvider[] = [];
    const seen = new Set<string>();

    const pushList = (
      list: { provider_name: string; logo_path?: string }[] | undefined,
      accessType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy',
    ) => {
      for (const p of list ?? []) {
        const normalized = normalizeProviderName(
          p.provider_name,
          accessType,
          item.title,
          regionProviders?.link,
          p.logo_path ? `${TMDB_IMG}/w92${p.logo_path}` : undefined,
        );
        const key = `${normalized.id}-${accessType}`;
        if (!seen.has(key)) {
          seen.add(key);
          providers.push(normalized);
        }
      }
    };

    pushList(regionProviders?.free, 'free');
    pushList(regionProviders?.ads, 'ads');
    pushList(regionProviders?.flatrate, 'flatrate');
    pushList(regionProviders?.rent, 'rent');
    pushList(regionProviders?.buy, 'buy');

    const directors = detail.credits?.crew
      ?.filter((c) => c.job === 'Director')
      .map((c) => c.name)
      .slice(0, 3);
    const creators = detail.created_by?.map((c) => c.name).slice(0, 3);
    const cast = detail.credits?.cast?.map((c) => c.name).slice(0, 8);
    const imdbId = detail.imdb_id || detail.external_ids?.imdb_id || item.imdbId;

    const nextRatings = { ...(item.ratings ?? {}) };
    if (detail.vote_average && detail.vote_average > 0) {
      nextRatings.tmdb = {
        source: 'tmdb',
        value: Number(detail.vote_average.toFixed(1)),
        displayValue: detail.vote_average.toFixed(1),
        normalized10: Number(detail.vote_average.toFixed(1)),
        votes: detail.vote_count,
        url: `https://www.themoviedb.org/${endpointType}/${tmdbId}`,
      };
    }

    const tmdbSeasonEpisodes = (detail.seasons ?? [])
      .filter((s) => typeof s.season_number === 'number' && s.season_number > 0 && (s.episode_count ?? 0) > 0)
      .sort((a, b) => (a.season_number ?? 0) - (b.season_number ?? 0))
      .map((s) => s.episode_count!);
    const tmdbEpRuntime =
      detail.runtime ??
      (Array.isArray(detail.episode_run_time) && detail.episode_run_time.length > 0
        ? detail.episode_run_time[0]
        : undefined);

    return {
      ...item,
      tmdbId,
      imdbId,
      posterUrl: item.posterUrl || (detail.poster_path ? `${TMDB_IMG}/w500${detail.poster_path}` : undefined),
      backdropUrl:
        item.backdropUrl || (detail.backdrop_path ? `${TMDB_IMG}/w1280${detail.backdrop_path}` : undefined),
      overview: detail.overview || item.overview,
      summaryDe: lang === 'de-DE' && detail.overview ? detail.overview : item.summaryDe,
      genres: detail.genres?.length ? detail.genres.map((g) => g.name).slice(0, 4) : item.genres,
      runtimeMinutes: tmdbEpRuntime ?? item.runtimeMinutes,
      episodes: detail.number_of_episodes ?? item.episodes,
      seasons: detail.number_of_seasons ?? (tmdbSeasonEpisodes.length > 0 ? tmdbSeasonEpisodes.length : item.seasons),
      seasonEpisodes: tmdbSeasonEpisodes.length > 0 ? tmdbSeasonEpisodes : item.seasonEpisodes,
      communityRating: detail.vote_average ? Number(detail.vote_average.toFixed(1)) : item.communityRating,
      ratings: nextRatings,
      facts: {
        ...(item.facts ?? {}),
        budgetUsd: detail.budget && detail.budget > 0 ? detail.budget : item.facts?.budgetUsd,
        boxOfficeUsd: detail.revenue && detail.revenue > 0 ? detail.revenue : item.facts?.boxOfficeUsd,
        tagline: detail.tagline || item.facts?.tagline,
        directors: directors?.length ? directors : item.facts?.directors,
        creators: creators?.length ? creators : item.facts?.creators,
        cast: cast?.length ? cast : item.facts?.cast,
        countries: detail.production_countries?.length
          ? detail.production_countries.map((c) => c.name).slice(0, 4)
          : item.facts?.countries,
        studios: detail.production_companies?.length
          ? detail.production_companies.map((c) => c.name).slice(0, 4)
          : item.facts?.studios,
      },
      trailerYoutubeId: ytTrailer?.key || item.trailerYoutubeId,
      providers: providers.length > 0 ? providers : item.providers,
      nextEpisode: detail.next_episode_to_air?.air_date
        ? {
            episode: detail.next_episode_to_air.episode_number,
            season: detail.next_episode_to_air.season_number,
            airingAt: `${detail.next_episode_to_air.air_date}T18:00:00Z`,
            title: detail.next_episode_to_air.name,
          }
        : item.nextEpisode,
    };
  } catch {
    return item;
  }
}

export async function testOmdbApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) {
    return { ok: false, message: 'Bitte einen OMDb API-Key eingeben.' };
  }
  try {
    // Keys gehören in Header: URLs landen in Logs und Traces
    const res = await fetch('/api/omdb/test', { headers: { 'X-KinoVault-OMDb-Key': apiKey.trim() } });
    if (!res.ok) return { ok: false, message: `OMDb-Test fehlgeschlagen (HTTP ${res.status}).` };
    return (await res.json()) as { ok: boolean; message: string };
  } catch {
    return { ok: false, message: 'Netzwerkfehler beim OMDb-Test.' };
  }
}

export async function fetchRichDetails(item: MediaItem, settings: AppSettings): Promise<MediaItem> {
  let enriched = item;

  // 1. Optional TMDB enrichment (providers, German overview, budget/revenue, imdbId, trailer)
  if (settings.tmdbApiKey.trim()) {
    enriched = await enrichMediaWithTmdb(enriched, settings.tmdbApiKey, settings.region);
  }

  // 2. Local server proxy /api/details (Letterboxd + Wikidata Budget/BoxOffice/Awards/IMDb/RT/MC + Wikipedia DE Summary + optional OMDb)
  try {
    const params = new URLSearchParams();
    params.set('title', enriched.title);
    params.set('mediaType', enriched.mediaType);
    params.set('country', settings.region);
    if (enriched.year) params.set('year', String(enriched.year));
    if (enriched.imdbId) params.set('imdbId', enriched.imdbId);
    if (enriched.tvmazeId) params.set('tvmazeId', String(enriched.tvmazeId));
    if (enriched.anilistId) params.set('anilistId', String(enriched.anilistId));
    if (enriched.letterboxdUrl && !enriched.letterboxdUrl.includes('/search/')) {
      params.set('uri', enriched.letterboxdUrl);
    }
    const headers: Record<string, string> = {};
    if (settings.omdbApiKey.trim()) {
      headers['X-KinoVault-OMDb-Key'] = settings.omdbApiKey.trim();
    }

    const res = await fetch(`/api/details?${params.toString()}`, { headers });
    if (res.ok) {
      const data = (await res.json()) as {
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
        offers?: {
          providerName: string;
          accessType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' | 'cinema';
          url?: string;
          logoUrl?: string;
        }[];
        justwatchUrl?: string;
        tmdbId?: number;
        imdbId?: string;
        anilistId?: number;
        tvmazeId?: number;
        letterboxdUrl?: string;
      };

      const mergedFacts = {
        ...(enriched.facts ?? {}),
        ...(data.facts ?? {}),
        budgetUsd: enriched.facts?.budgetUsd || data.facts?.budgetUsd,
        boxOfficeUsd:
          enriched.facts?.boxOfficeUsd && data.facts?.boxOfficeUsd
            ? Math.max(enriched.facts.boxOfficeUsd, data.facts.boxOfficeUsd)
            : enriched.facts?.boxOfficeUsd || data.facts?.boxOfficeUsd,
        directors: enriched.facts?.directors?.length ? enriched.facts.directors : data.facts?.directors,
        cast: enriched.facts?.cast?.length ? enriched.facts.cast : data.facts?.cast,
        studios: enriched.facts?.studios?.length ? enriched.facts.studios : data.facts?.studios,
        countries: enriched.facts?.countries?.length ? enriched.facts.countries : data.facts?.countries,
        awards: data.facts?.awards?.length ? data.facts.awards : enriched.facts?.awards,
        awardsSummary: data.facts?.awardsSummary || enriched.facts?.awardsSummary,
        tagline: enriched.facts?.tagline || data.facts?.tagline,
      };

      // Prefer fresh server season/episode data (heals stale cached values like episodes: 1 for ongoing anime)
      const hasFreshServerEps = Boolean(
        (data.episodes && data.episodes > 1) || (data.seasonEpisodes && data.seasonEpisodes.length > 0),
      );
      const nextSeasonEpisodes =
        data.seasonEpisodes && data.seasonEpisodes.length > 0
          ? data.seasonEpisodes
          : hasFreshServerEps
            ? undefined
            : enriched.seasonEpisodes;
      const sumFromSeasons = nextSeasonEpisodes?.reduce((sum, n) => sum + n, 0);
      const nextEpisodes = hasFreshServerEps
        ? Math.max(data.episodes ?? 0, sumFromSeasons ?? 0) || undefined
        : Math.max(enriched.episodes ?? 0, data.episodes ?? 0, sumFromSeasons ?? 0) || undefined;
      const nextSeasons = hasFreshServerEps
        ? Math.max(data.seasons ?? 0, nextSeasonEpisodes?.length ?? 0) || undefined
        : Math.max(enriched.seasons ?? 0, data.seasons ?? 0, nextSeasonEpisodes?.length ?? 0) || undefined;

      // Merge live legal streaming offers (JustWatch DE/AT/CH/US/GB — Free, Ads, Flatrate, Rent, Buy, Cinema)
      const liveProviders: StreamingProvider[] = [];
      const seenOfferKeys = new Set<string>();
      for (const offer of data.offers ?? []) {
        const normalized = normalizeProviderName(
          offer.providerName,
          offer.accessType,
          enriched.title,
          offer.url,
          offer.logoUrl,
        );
        const key = `${normalized.id}:${normalized.accessType}`;
        if (!seenOfferKeys.has(key)) {
          seenOfferKeys.add(key);
          liveProviders.push(normalized);
        }
      }
      // Keep any existing TMDB/curated providers not already covered by JustWatch
      for (const p of enriched.providers) {
        const key = `${p.id}:${p.accessType}`;
        if (!seenOfferKeys.has(key)) {
          seenOfferKeys.add(key);
          liveProviders.push(p);
        }
      }

      enriched = {
        ...enriched,
        posterUrl: enriched.posterUrl || data.posterUrl,
        backdropUrl: enriched.backdropUrl || data.backdropUrl,
        overview: enriched.overview || data.overview,
        summaryDe: enriched.summaryDe || data.summaryDe,
        genres: enriched.genres.length > 0 ? enriched.genres : data.genres ?? [],
        runtimeMinutes: enriched.runtimeMinutes || data.runtimeMinutes,
        episodes: nextEpisodes,
        seasons: nextSeasons,
        seasonEpisodes: nextSeasonEpisodes,
        communityRating: enriched.communityRating || data.communityRating,
        tmdbId: enriched.tmdbId || data.tmdbId,
        imdbId: enriched.imdbId || data.imdbId,
        anilistId: enriched.anilistId || data.anilistId,
        tvmazeId: enriched.tvmazeId || data.tvmazeId,
        letterboxdUrl: data.letterboxdUrl || enriched.letterboxdUrl,
        justwatchUrl: data.justwatchUrl || enriched.justwatchUrl,
        providers: liveProviders.length > 0 ? liveProviders : enriched.providers,
        ratings: {
          ...(data.ratings ?? {}),
          ...(enriched.ratings ?? {}),
          // Always allow fresh OMDb/Wikidata/Letterboxd ratings from /api/details to fill missing sources
          ...(data.ratings?.letterboxd ? { letterboxd: data.ratings.letterboxd } : {}),
          ...(data.ratings?.imdb ? { imdb: data.ratings.imdb } : {}),
          ...(data.ratings?.rotten_tomatoes ? { rotten_tomatoes: data.ratings.rotten_tomatoes } : {}),
          ...(data.ratings?.metacritic ? { metacritic: data.ratings.metacritic } : {}),
        },
        facts: mergedFacts,
        detailsEnrichedAt: new Date().toISOString(),
      };
    }
  } catch {
    // Graceful degradation
  }

  return enriched;
}

/* ==================== UNIFIED SEARCH ==================== */

function computeSearchRelevanceScore(item: MediaItem, lowerQuery: string): number {
  const title = item.title.toLowerCase();
  const orig = item.originalTitle?.toLowerCase() ?? '';
  let score = 0;

  if (title === lowerQuery || orig === lowerQuery) {
    score += 1000;
  } else if (title.startsWith(lowerQuery) || orig.startsWith(lowerQuery)) {
    score += 700;
  } else if (title.includes(lowerQuery) || orig.includes(lowerQuery)) {
    score += 450;
  } else {
    // Genre-only curated matches appear after direct title hits
    score += 50;
  }

  if (item.posterUrl) score += 80;
  if (item.providers.length > 0) score += 30;
  if (item.communityRating) score += item.communityRating * 4;
  return score;
}

export async function searchAllMedia(
  query: string,
  filterType: MediaType | 'all',
  settings: AppSettings,
): Promise<MediaItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const lower = trimmed.toLowerCase();
  const curatedMatches = CURATED_CATALOG.filter(
    (item) =>
      (filterType === 'all' || item.mediaType === filterType) &&
      (item.title.toLowerCase().includes(lower) ||
        item.originalTitle?.toLowerCase().includes(lower) ||
        item.genres.some((g) => g.toLowerCase().includes(lower))),
  );

  const tasks: Promise<MediaItem[]>[] = [];

  if (settings.tmdbApiKey.trim() && (filterType === 'all' || filterType === 'movie' || filterType === 'tv')) {
    tasks.push(
      searchTmdbLive(trimmed, settings.tmdbApiKey, settings.region).then((tmdbHits) =>
        tmdbHits.length > 0
          ? tmdbHits
          : searchCatalogLive(trimmed, filterType, settings.region),
      ),
    );
  } else {
    if (filterType === 'all' || filterType === 'movie' || filterType === 'tv') {
      tasks.push(searchCatalogLive(trimmed, filterType, settings.region));
    }
    if (filterType === 'all' || filterType === 'tv') {
      tasks.push(searchTvMazeLive(trimmed));
    }
  }

  if (filterType === 'all' || filterType === 'anime') {
    tasks.push(searchAnimeLive(trimmed));
  }

  const results = (await Promise.all(tasks)).flat();
  const combined = [...results, ...curatedMatches];

  // Cross-source & multi-season deduplication (merges TVMaze tv + AniList anime & groups seasons)
  const deduped = dedupeMediaList(combined)
    .filter((item) => filterType === 'all' || item.mediaType === filterType)
    .sort((a, b) => computeSearchRelevanceScore(b, lower) - computeSearchRelevanceScore(a, lower));
  return deduped.slice(0, 30);
}

/* ==================== LIVE SIMILAR RECOMMENDATIONS (Letterboxd + AniList) ==================== */

export async function fetchLiveSimilarMovies(
  titleOrSlug: {
    title?: string;
    slug?: string;
    mediaType?: 'movie' | 'tv';
    country?: string;
    language?: 'de' | 'en';
    tmdbKey?: string;
  },
  limit = 10,
): Promise<{
  referenceTitle: string;
  referenceOverview?: string;
  referenceGenres?: string[];
  items: (MediaItem & { matchReason?: string })[];
}> {
  try {
    const params = new URLSearchParams();
    if (titleOrSlug.slug) params.set('slug', titleOrSlug.slug);
    if (titleOrSlug.title) params.set('title', titleOrSlug.title);
    if (titleOrSlug.mediaType) params.set('mediaType', titleOrSlug.mediaType);
    if (titleOrSlug.country) params.set('country', titleOrSlug.country);
    if (titleOrSlug.language) params.set('lang', titleOrSlug.language);
    params.set('limit', String(limit));

    const headers: Record<string, string> = {};
    if (titleOrSlug.tmdbKey?.trim()) headers['X-KinoVault-TMDB-Key'] = titleOrSlug.tmdbKey.trim();
    const res = await fetch(`/api/similar?${params.toString()}`, { headers });
    if (!res.ok) return { referenceTitle: titleOrSlug.title ?? '', items: [] };
    const data = (await res.json()) as {
      referenceTitle?: string;
      referenceOverview?: string;
      referenceGenres?: string[];
      items?: {
        id?: string;
        mediaType?: 'movie' | 'tv';
        title: string;
        originalTitle?: string;
        year?: number;
        slug?: string;
        posterUrl?: string;
        backdropUrl?: string;
        overview?: string;
        genres?: string[];
        runtimeMinutes?: number;
        communityRating?: number;
        imdbScore?: number;
        tmdbScore?: number;
        ratings?: MediaItem['ratings'];
        facts?: MediaItem['facts'];
        offers?: {
          providerId?: string;
          providerName: string;
          accessType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' | 'cinema';
          url?: string;
          logoUrl?: string;
        }[];
        justwatchUrl?: string;
        tmdbId?: number;
        imdbId?: string;
        letterboxdUrl?: string;
        matchReason?: string;
      }[];
    };

    const mapped: (MediaItem & { matchReason?: string })[] = (data.items ?? []).map((it) => {
      const mType: MediaType = it.mediaType === 'tv' ? 'tv' : 'movie';
      const slug = it.slug || '';
      const ratings: MediaItem['ratings'] = { ...(it.ratings ?? {}) };
      if (it.imdbScore && !ratings.imdb) {
        ratings.imdb = {
          source: 'imdb',
          value: it.imdbScore,
          displayValue: it.imdbScore.toFixed(1),
          normalized10: it.imdbScore,
        };
      }
      if (it.tmdbScore && !ratings.tmdb) {
        ratings.tmdb = {
          source: 'tmdb',
          value: it.tmdbScore,
          displayValue: it.tmdbScore.toFixed(1),
          normalized10: it.tmdbScore,
        };
      }
      return {
        id: it.id || (it.tmdbId ? `tmdb-${mType}-${it.tmdbId}` : `lb-${slug || it.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`),
        title: it.title,
        originalTitle: it.originalTitle,
        mediaType: mType,
        year: it.year,
        releaseDate: it.year ? `${it.year}-01-01` : undefined,
        posterUrl: it.posterUrl,
        backdropUrl: it.backdropUrl,
        overview: it.overview,
        genres: it.genres ?? [],
        runtimeMinutes: it.runtimeMinutes,
        communityRating: it.communityRating ?? it.imdbScore ?? it.tmdbScore,
        ratings: Object.keys(ratings).length > 0 ? ratings : undefined,
        facts: it.facts,
        tmdbId: it.tmdbId,
        imdbId: it.imdbId,
        letterboxdSlug: slug || undefined,
        letterboxdUrl: it.letterboxdUrl || (slug ? `https://letterboxd.com/film/${slug}/` : undefined),
        justwatchUrl: it.justwatchUrl,
        providers: (it.offers ?? []).map((o) => ({
          id: o.providerId || o.providerName.toLowerCase().replace(/[^a-z0-9]+/g, ''),
          name: o.providerName,
          shortLabel: o.providerName.slice(0, 4).toUpperCase(),
          color: '#3b82f6',
          accessType: o.accessType,
          url: o.url,
          logoUrl: o.logoUrl,
        })),
        statusTag: 'released',
        source: 'justwatch',
        matchReason: it.matchReason,
      };
    });

    return {
      referenceTitle: data.referenceTitle || titleOrSlug.title || '',
      referenceOverview: data.referenceOverview,
      referenceGenres: data.referenceGenres,
      items: mapped,
    };
  } catch {
    return { referenceTitle: titleOrSlug.title ?? '', items: [] };
  }
}

export async function fetchLiveSimilarAnime(
  animeTitle: string,
  limit = 10,
): Promise<{ referenceTitle: string; items: MediaItem[] }> {
  const query = `
    query ($search: String, $perPage: Int) {
      Media(search: $search, type: ANIME, isAdult: false) {
        id
        title { english romaji }
        recommendations(sort: RATING_DESC, perPage: $perPage) {
          nodes {
            rating
            mediaRecommendation {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      }
    }
  `;

  const data = await queryAniList<{
    Media?: {
      title?: { english?: string; romaji?: string };
      recommendations?: {
        nodes?: { rating?: number; mediaRecommendation?: AniListRawMedia | null }[];
      };
    };
  }>(query, { search: animeTitle, perPage: limit });

  const refTitle = data?.Media?.title?.english || data?.Media?.title?.romaji || animeTitle;
  const items: MediaItem[] = [];
  const seen = new Set<number>();

  for (const node of data?.Media?.recommendations?.nodes ?? []) {
    const rec = node.mediaRecommendation;
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    items.push(mapAniListMedia(rec));
  }

  return { referenceTitle: refTitle, items };
}

/* ==================== LIVE PAGINATED DISCOVERY (JustWatch, AniList & Optional TMDB) ==================== */

const justWatchDiscoverSessionCache = new Map<
  string,
  { items: MediaItem[]; nextCursor: string | null; hasNextPage: boolean }
>();
const animeDiscoverSessionCache = new Map<string, { items: MediaItem[]; hasNextPage: boolean }>();
const tmdbDiscoverSessionCache = new Map<string, { items: MediaItem[]; hasNextPage: boolean }>();

interface ServerCatalogItemPayload {
  id: string;
  objectId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  year?: number;
  releaseDate?: string;
  overview?: string;
  posterUrl?: string;
  backdropUrl?: string;
  runtimeMinutes?: number;
  genres?: string[];
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
  imdbId?: string;
  tmdbId?: number;
  trailerYoutubeId?: string;
  justwatchUrl?: string;
  offers?: {
    providerName: string;
    accessType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' | 'cinema';
    url?: string;
    logoUrl?: string;
  }[];
}

function mapServerItemsToMediaItems(
  rawItems: ServerCatalogItemPayload[],
  source: 'justwatch' | 'tvmaze' | 'imdb' = 'justwatch',
): MediaItem[] {
  const currentYear = new Date().getFullYear();
  return rawItems.map((it) => {
    const providers: StreamingProvider[] = [];
    const seenProviders = new Set<string>();
    for (const o of it.offers ?? []) {
      const normalized = normalizeProviderName(o.providerName, o.accessType, it.title, o.url, o.logoUrl);
      const key = `${normalized.id}:${normalized.accessType}`;
      if (!seenProviders.has(key)) {
        seenProviders.add(key);
        providers.push(normalized);
      }
    }

    const ratings: MediaItem['ratings'] = {};
    if (it.imdbScore && it.imdbScore > 0) {
      ratings.imdb = {
        source: 'imdb',
        value: it.imdbScore,
        displayValue: it.imdbScore.toFixed(1),
        normalized10: it.imdbScore,
        votes: it.imdbVotes,
        url: it.imdbId ? `https://www.imdb.com/title/${it.imdbId}/` : undefined,
      };
    }
    if (it.tmdbScore && it.tmdbScore > 0) {
      ratings.tmdb = {
        source: 'tmdb',
        value: it.tmdbScore,
        displayValue: it.tmdbScore.toFixed(1),
        normalized10: it.tmdbScore,
        url: it.tmdbId ? `https://www.themoviedb.org/${it.mediaType}/${it.tmdbId}` : undefined,
      };
    }

    const resolvedSource: MediaItem['source'] = source === 'tvmaze' ? 'tvmaze' : 'justwatch';

    return {
      id: it.tmdbId
        ? `tmdb-${it.mediaType}-${it.tmdbId}`
        : it.imdbId
          ? `imdb-${it.mediaType}-${it.imdbId}`
          : it.id || `jw-${it.mediaType}-${it.objectId}`,
      tmdbId: it.tmdbId,
      imdbId: it.imdbId,
      tvmazeId: source === 'tvmaze' ? it.objectId : undefined,
      title: it.title,
      originalTitle: it.originalTitle,
      mediaType: it.mediaType,
      year: it.year,
      releaseDate: it.releaseDate,
      posterUrl: it.posterUrl,
      backdropUrl: it.backdropUrl,
      overview: it.overview,
      genres: (it.genres ?? []).slice(0, 4),
      runtimeMinutes: it.runtimeMinutes,
      communityRating: it.imdbScore || it.tmdbScore,
      ratings: Object.keys(ratings).length > 0 ? ratings : undefined,
      trailerYoutubeId: it.trailerYoutubeId,
      providers,
      justwatchUrl: it.justwatchUrl,
      letterboxdUrl:
        it.mediaType === 'movie' && it.tmdbId
          ? `https://letterboxd.com/tmdb/${it.tmdbId}/`
          : `https://letterboxd.com/search/${encodeURIComponent(it.title)}/`,
      statusTag: it.year && it.year > currentYear ? 'upcoming' : 'released',
      source: resolvedSource,
    };
  });
}

export async function searchCatalogLive(
  term: string,
  filterType: 'all' | 'movie' | 'tv' = 'all',
  region: WatchRegion = 'DE',
): Promise<MediaItem[]> {
  const trimmed = term.trim();
  if (!trimmed) return [];

  try {
    const params = new URLSearchParams({
      q: trimmed,
      type: filterType,
      country: region,
      limit: '20',
    });
    const res = await fetch(`/api/search?${params.toString()}`);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      items?: ServerCatalogItemPayload[];
      source?: 'justwatch' | 'imdb';
    };
    return mapServerItemsToMediaItems(data.items ?? [], data.source === 'imdb' ? 'imdb' : 'justwatch');
  } catch {
    return [];
  }
}

export async function fetchJustWatchDiscoverPage(opts: {
  kind: 'for_you' | 'movies_tv' | 'movies' | 'tv';
  region: WatchRegion;
  after?: string | null;
  page?: number;
  genres?: string[];
}): Promise<{ items: MediaItem[]; nextCursor: string | null; hasNextPage: boolean }> {
  const page = Math.max(1, opts.page ?? 1);
  const cleanGenres = (opts.genres ?? []).map((g) => g.trim()).filter(Boolean).slice(0, 4);
  const cacheKey = `${opts.kind}|${opts.region}|${cleanGenres.join(',')}|${opts.after || page}`;
  const cached = justWatchDiscoverSessionCache.get(cacheKey);
  if (cached) return cached;

  try {
    const params = new URLSearchParams();
    params.set('kind', opts.kind);
    params.set('country', opts.region);
    params.set('page', String(page));
    if (opts.after) params.set('after', opts.after);
    if (cleanGenres.length > 0) params.set('genres', cleanGenres.join(','));

    const res = await fetch(`/api/discover?${params.toString()}`);
    if (!res.ok) return { items: [], nextCursor: null, hasNextPage: false };

    const data = (await res.json()) as {
      items?: ServerCatalogItemPayload[];
      nextCursor?: string | null;
      hasNextPage?: boolean;
      source?: 'justwatch' | 'tvmaze';
    };

    const items = mapServerItemsToMediaItems(
      data.items ?? [],
      data.source === 'tvmaze' ? 'tvmaze' : 'justwatch',
    );

    const result = {
      items,
      nextCursor: data.nextCursor ?? null,
      hasNextPage: Boolean(data.hasNextPage && items.length > 0),
    };
    if (items.length > 0) {
      justWatchDiscoverSessionCache.set(cacheKey, result);
    }
    return result;
  } catch {
    return { items: [], nextCursor: null, hasNextPage: false };
  }
}

const ANILIST_GENRE_ALIASES: Record<string, string> = {
  action: 'Action',
  'action & abenteuer': 'Action',
  abenteuer: 'Adventure',
  adventure: 'Adventure',
  komödie: 'Comedy',
  comedy: 'Comedy',
  drama: 'Drama',
  fantasy: 'Fantasy',
  horror: 'Horror',
  mystery: 'Mystery',
  krimi: 'Mystery',
  psychological: 'Psychological',
  psychothriller: 'Psychological',
  romantik: 'Romance',
  romance: 'Romance',
  liebesfilm: 'Romance',
  'sci-fi': 'Sci-Fi',
  'science fiction': 'Sci-Fi',
  'science-fiction': 'Sci-Fi',
  'sci-fi & fantasy': 'Sci-Fi',
  'slice of life': 'Slice of Life',
  alltag: 'Slice of Life',
  sports: 'Sports',
  sport: 'Sports',
  supernatural: 'Supernatural',
  übernatürlich: 'Supernatural',
  thriller: 'Thriller',
};

export async function fetchAnimeDiscoverPage(opts: {
  page: number;
  mode: 'season' | 'for_you';
  preferredGenres?: string[];
}): Promise<{ items: MediaItem[]; hasNextPage: boolean }> {
  const safePage = Math.max(1, opts.page);
  const mappedGenres = Array.from(
    new Set(
      (opts.preferredGenres ?? [])
        .map((g) => ANILIST_GENRE_ALIASES[g.trim().toLowerCase()])
        .filter((g): g is string => Boolean(g)),
    ),
  ).slice(0, 3);

  const cacheKey = `${opts.mode}|${safePage}|${mappedGenres.join(',')}`;
  const cached = animeDiscoverSessionCache.get(cacheKey);
  if (cached) return cached;

  let query = '';
  let variables: Record<string, unknown> = {};

  if (opts.mode === 'season') {
    if (safePage === 1) {
      query = `
        query {
          Page(page: 1, perPage: 20) {
            pageInfo { hasNextPage }
            media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      `;
    } else if (safePage === 2) {
      query = `
        query {
          Page(page: 1, perPage: 20) {
            pageInfo { hasNextPage }
            media(type: ANIME, status: NOT_YET_RELEASED, isAdult: false, sort: POPULARITY_DESC) {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      `;
    } else if (safePage === 3) {
      query = `
        query {
          Page(page: 1, perPage: 20) {
            pageInfo { hasNextPage }
            media(type: ANIME, status: RELEASING, isAdult: false, sort: POPULARITY_DESC) {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      `;
    } else {
      query = `
        query ($page: Int) {
          Page(page: $page, perPage: 20) {
            pageInfo { hasNextPage }
            media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC, SCORE_DESC]) {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      `;
      variables = { page: safePage - 3 };
    }
  } else if (mappedGenres.length > 0 && safePage <= 4) {
    query = `
      query ($page: Int, $genres: [String]) {
        Page(page: $page, perPage: 20) {
          pageInfo { hasNextPage }
          media(type: ANIME, isAdult: false, genre_in: $genres, sort: [POPULARITY_DESC, SCORE_DESC]) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    `;
    variables = { page: safePage, genres: mappedGenres };
  } else {
    query = `
      query ($page: Int) {
        Page(page: $page, perPage: 20) {
          pageInfo { hasNextPage }
          media(type: ANIME, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    `;
    variables = { page: mappedGenres.length > 0 ? Math.max(1, safePage - 4) : safePage };
  }

  const data = await queryAniList<{
    Page?: { pageInfo?: { hasNextPage?: boolean }; media?: AniListRawMedia[] };
  }>(query, variables);

  let rawList = data?.Page?.media ?? [];
  let hasNext = Boolean(data?.Page?.pageInfo?.hasNextPage) || (opts.mode === 'season' && safePage < 4);

  // Fallback to unfiltered SCORE_DESC if genre filter returned nothing
  if (rawList.length === 0 && opts.mode === 'for_you' && mappedGenres.length > 0) {
    const fallbackQuery = `
      query ($page: Int) {
        Page(page: $page, perPage: 20) {
          pageInfo { hasNextPage }
          media(type: ANIME, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    `;
    const fb = await queryAniList<{
      Page?: { pageInfo?: { hasNextPage?: boolean }; media?: AniListRawMedia[] };
    }>(fallbackQuery, { page: safePage });
    rawList = fb?.Page?.media ?? [];
    hasNext = Boolean(fb?.Page?.pageInfo?.hasNextPage);
  }

  const items = dedupeMediaList(rawList.map(mapAniListMedia));
  const result = { items, hasNextPage: hasNext && items.length > 0 };
  if (items.length > 0) {
    animeDiscoverSessionCache.set(cacheKey, result);
  }
  return result;
}

const TMDB_NAME_TO_ID: Record<string, number> = {
  action: 28,
  abenteuer: 12,
  adventure: 12,
  animation: 16,
  komödie: 35,
  comedy: 35,
  krimi: 80,
  crime: 80,
  doku: 99,
  documentary: 99,
  drama: 18,
  familie: 10751,
  family: 10751,
  fantasy: 14,
  geschichte: 36,
  history: 36,
  horror: 27,
  musik: 10402,
  music: 10402,
  mystery: 9648,
  romantik: 10749,
  romance: 10749,
  'sci-fi': 878,
  'science fiction': 878,
  thriller: 53,
  krieg: 10752,
  war: 10752,
  western: 37,
  'action & abenteuer': 10759,
  'sci-fi & fantasy': 10765,
};

export async function fetchTmdbDiscoverPage(opts: {
  apiKey: string;
  region: WatchRegion;
  kind: 'for_you' | 'movies_tv' | 'movies' | 'tv';
  page: number;
  preferredGenres?: string[];
}): Promise<{ items: MediaItem[]; hasNextPage: boolean }> {
  if (!opts.apiKey.trim()) return { items: [], hasNextPage: false };
  const safePage = Math.min(Math.max(1, opts.page), 20);
  const lang = opts.region === 'US' || opts.region === 'GB' ? 'en-US' : 'de-DE';
  const genreIds = Array.from(
    new Set(
      (opts.preferredGenres ?? [])
        .map((g) => TMDB_NAME_TO_ID[g.trim().toLowerCase()])
        .filter((id): id is number => Boolean(id)),
    ),
  ).slice(0, 3);

  const cacheKey = `${opts.kind}|${opts.region}|${safePage}|${genreIds.join(',')}`;
  const cached = tmdbDiscoverSessionCache.get(cacheKey);
  if (cached) return cached;

  try {
    if (opts.kind === 'movies') {
      const path = safePage <= 2 ? '/movie/upcoming' : '/discover/movie';
      const res = await tmdbFetch(path, opts.apiKey, {
        language: lang,
        region: opts.region,
        page: String(safePage <= 2 ? safePage : safePage - 2),
        sort_by: 'popularity.desc',
      });
      if (!res.ok) return { items: [], hasNextPage: false };
      const json = (await res.json()) as { results?: TmdbRawItem[]; total_pages?: number };
      const items = (json.results ?? []).map((r) => mapTmdbItem(r, 'movie'));
      const result = { items, hasNextPage: safePage < Math.min(json.total_pages ?? 20, 20) && items.length > 0 };
      if (items.length > 0) tmdbDiscoverSessionCache.set(cacheKey, result);
      return result;
    }

    if (opts.kind === 'tv') {
      const path = safePage === 1 ? '/tv/on_the_air' : '/discover/tv';
      const res = await tmdbFetch(path, opts.apiKey, {
        language: lang,
        page: String(safePage === 1 ? 1 : safePage - 1),
        sort_by: 'popularity.desc',
      });
      if (!res.ok) return { items: [], hasNextPage: false };
      const json = (await res.json()) as { results?: TmdbRawItem[]; total_pages?: number };
      const items = (json.results ?? []).map((r) => mapTmdbItem(r, 'tv'));
      const result = { items, hasNextPage: safePage < Math.min(json.total_pages ?? 20, 20) && items.length > 0 };
      if (items.length > 0) tmdbDiscoverSessionCache.set(cacheKey, result);
      return result;
    }

    if (opts.kind === 'for_you') {
      const [mRes, tvRes] = await Promise.all([
        tmdbFetch('/discover/movie', opts.apiKey, {
          language: lang,
          region: opts.region,
          page: String(safePage),
          sort_by: 'popularity.desc',
          ...(genreIds.length > 0 ? { with_genres: genreIds.join('|') } : {}),
        }),
        tmdbFetch('/discover/tv', opts.apiKey, {
          language: lang,
          page: String(safePage),
          sort_by: 'popularity.desc',
        }),
      ]);
      const mJson = mRes.ok ? ((await mRes.json()) as { results?: TmdbRawItem[]; total_pages?: number }) : {};
      const tvJson = tvRes.ok ? ((await tvRes.json()) as { results?: TmdbRawItem[]; total_pages?: number }) : {};
      const movies = (mJson.results ?? []).map((r) => mapTmdbItem(r, 'movie'));
      const shows = (tvJson.results ?? []).map((r) => mapTmdbItem(r, 'tv'));
      const interleaved: MediaItem[] = [];
      const maxLen = Math.max(movies.length, shows.length);
      for (let i = 0; i < maxLen; i++) {
        if (movies[i]) interleaved.push(movies[i]);
        if (shows[i]) interleaved.push(shows[i]);
      }
      const items = dedupeMediaList(interleaved).filter((m) => m.mediaType !== 'anime');
      const result = { items, hasNextPage: safePage < 15 && items.length > 0 };
      if (items.length > 0) tmdbDiscoverSessionCache.set(cacheKey, result);
      return result;
    }

    // movies_tv
    const [trRes, upRes] = await Promise.all([
      tmdbFetch('/trending/all/week', opts.apiKey, { language: lang, page: String(safePage) }),
      tmdbFetch('/movie/upcoming', opts.apiKey, { language: lang, region: opts.region, page: String(safePage) }),
    ]);
    const trJson = trRes.ok ? ((await trRes.json()) as { results?: TmdbRawItem[] }) : {};
    const upJson = upRes.ok ? ((await upRes.json()) as { results?: TmdbRawItem[] }) : {};
    const trending = (trJson.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => mapTmdbItem(r));
    const upcoming = (upJson.results ?? []).map((r) => mapTmdbItem(r, 'movie'));
    const items = dedupeMediaList([...upcoming, ...trending]);
    const result = { items, hasNextPage: safePage < 15 && items.length > 0 };
    if (items.length > 0) tmdbDiscoverSessionCache.set(cacheKey, result);
    return result;
  } catch {
    return { items: [], hasNextPage: false };
  }
}
