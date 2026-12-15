import type { StreamingProvider, SyncSummary, WatchlistEntry, WatchStatus } from '../types/media';
import { dedupeWatchlistEntries, findMatchingEntry } from '../utils/dedupe';
import { makeProvider, normalizeProviderName } from './streamingHelpers';
import { stampIfChanged } from '../utils/libraryChanges';
import { tr } from '../utils/i18n';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const ANILIST_SOURCE_LABELS: Record<string, string> = {
  MANGA: 'Manga',
  LIGHT_NOVEL: 'Light Novel',
  ORIGINAL: 'Originalwerk',
  VISUAL_NOVEL: 'Visual Novel',
  VIDEO_GAME: 'Videospiel',
  WEB_NOVEL: 'Web Novel',
  NOVEL: 'Roman',
};

interface AniListUserListEntry {
  status: 'CURRENT' | 'PLANNING' | 'COMPLETED' | 'DROPPED' | 'PAUSED' | 'REPEATING';
  progress: number;
  score: number;
  updatedAt?: number;
  completedAt?: { year?: number; month?: number; day?: number };
  media: {
    id: number;
    title?: { english?: string; romaji?: string; native?: string };
    description?: string;
    genres?: string[];
    episodes?: number;
    duration?: number;
    averageScore?: number;
    popularity?: number;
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
  };
}

function mapAniListStatus(status: AniListUserListEntry['status']): WatchStatus {
  switch (status) {
    case 'CURRENT':
    case 'REPEATING':
      return 'watching';
    case 'COMPLETED':
      return 'watched';
    case 'PAUSED':
      return 'on_hold';
    case 'DROPPED':
      return 'dropped';
    case 'PLANNING':
    default:
      return 'watchlist';
  }
}

function formatDateObj(d?: { year?: number; month?: number; day?: number } | null): string | undefined {
  if (!d?.year) return undefined;
  const m = String(d.month ?? 1).padStart(2, '0');
  const day = String(d.day ?? 1).padStart(2, '0');
  return `${d.year}-${m}-${day}`;
}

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

export async function syncAniListLive(
  rawUsername: string,
  existingEntries: WatchlistEntry[],
): Promise<{ entries: WatchlistEntry[]; summary: SyncSummary; resolvedUsername: string }> {
  const username = rawUsername.trim().replace(/^@/, '');
  if (!username) {
    throw new Error(tr('Bitte gib deinen AniList-Benutzernamen ein.', 'Please enter your AniList username.'));
  }

  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: ANIME) {
        user {
          id
          name
        }
        lists {
          name
          status
          entries {
            status
            progress
            score(format: POINT_10_DECIMAL)
            updatedAt
            completedAt { year month day }
            media {
              id
              title { english romaji native }
              description(asHtml: false)
              genres
              episodes
              duration
              averageScore
              popularity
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
            }
          }
        }
      }
    }
  `;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables: { userName: username } }),
  });

  const json = (await res.json()) as {
    data?: {
      MediaListCollection?: {
        user?: { id: number; name: string };
        lists?: { name: string; status: string; entries: AniListUserListEntry[] }[];
      } | null;
    };
    errors?: { message: string; status?: number }[];
  };

  if (!res.ok || json.errors?.length) {
    const errMsg = json.errors?.[0]?.message || tr(`AniList antwortete mit Status ${res.status}.`, `AniList responded with status ${res.status}.`);
    if (/not found/i.test(errMsg) || res.status === 404) {
      throw new Error(tr(`AniList-Profil „${username}“ wurde nicht gefunden oder ist privat.`, `AniList profile “${username}” was not found or is private.`));
    }
    throw new Error(errMsg);
  }

  const collection = json.data?.MediaListCollection;
  if (!collection) {
    throw new Error(tr(`Keine öffentliche Anime-Liste für „${username}“ gefunden.`, `No public anime list found for “${username}”.`));
  }

  const resolvedUsername = collection.user?.name || username;
  const now = new Date().toISOString();
  const next = [...existingEntries];
  let added = 0;
  let updated = 0;
  let watchedCount = 0;
  let watchlistCount = 0;

  const seenMediaIds = new Set<number>();

  for (const list of collection.lists ?? []) {
    for (const row of list.entries ?? []) {
      const m = row.media;
      if (!m || seenMediaIds.has(m.id)) continue;
      seenMediaIds.add(m.id);

      const title = m.title?.english || m.title?.romaji || m.title?.native || 'Unbekannter Anime';
      const mappedStatus = mapAniListStatus(row.status);
      if (mappedStatus === 'watched') watchedCount++;
      else if (mappedStatus === 'watchlist') watchlistCount++;

      // Map 0-10 score to 0.5-5.0 half-star scale
      const userRating =
        row.score && row.score > 0
          ? Math.min(5, Math.max(0.5, Math.round(row.score) / 2))
          : undefined;

      const streamingLinks = (m.externalLinks ?? []).filter((l) => {
        const s = l.site.toLowerCase();
        return (
          l.type === 'STREAMING' ||
          s.includes('crunchyroll') ||
          s.includes('netflix') ||
          s.includes('disney') ||
          s.includes('amazon') ||
          s.includes('hidive') ||
          s.includes('adn')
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

      const studios = (m.studios?.nodes ?? []).map((n) => n.name).filter(Boolean).slice(0, 3);
      const rankings = (m.rankings ?? [])
        .filter((r) => r.allTime && r.rank <= 100)
        .slice(0, 2)
        .map((r) =>
          r.type === 'RATED'
            ? `#${r.rank} Bestbewerteter Anime aller Zeiten`
            : `#${r.rank} Beliebtester Anime aller Zeiten`,
        );

      const candidate: WatchlistEntry = {
        id: `anilist-${m.id}`,
        anilistId: m.id,
        title,
        originalTitle: m.title?.romaji || m.title?.native,
        mediaType: 'anime',
        year: m.seasonYear ?? m.startDate?.year,
        releaseDate: formatDateObj(m.startDate),
        posterUrl: m.coverImage?.extraLarge || m.coverImage?.large,
        backdropUrl: m.bannerImage || m.coverImage?.extraLarge,
        overview: stripHtml(m.description),
        genres: (m.genres ?? []).slice(0, 4),
        runtimeMinutes: m.duration ?? 24,
        episodes: m.episodes ?? undefined,
        communityRating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : undefined,
        ratings: m.averageScore
          ? {
              anilist: {
                source: 'anilist',
                value: m.averageScore,
                displayValue: `${m.averageScore}%`,
                normalized10: Number((m.averageScore / 10).toFixed(1)),
                votes: m.popularity,
                url: `https://anilist.co/anime/${m.id}`,
              },
            }
          : undefined,
        facts: {
          studios: studios.length > 0 ? studios : undefined,
          rankings: rankings.length > 0 ? rankings : undefined,
          sourceMaterial: m.source ? ANILIST_SOURCE_LABELS[m.source] || m.source : undefined,
          countries:
            m.countryOfOrigin === 'JP'
              ? ['Japan']
              : m.countryOfOrigin
                ? [m.countryOfOrigin]
                : undefined,
        },
        trailerYoutubeId: m.trailer?.site === 'youtube' ? m.trailer.id : undefined,
        providers,
        nextEpisode: m.nextAiringEpisode
          ? {
              episode: m.nextAiringEpisode.episode,
              airingAt: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString(),
            }
          : undefined,
        statusTag:
          m.status === 'NOT_YET_RELEASED'
            ? 'upcoming'
            : m.status === 'RELEASING'
              ? 'airing'
              : 'released',
        source: 'anilist',
        watchStatus: mappedStatus,
        userRating,
        watchedEpisodes: row.progress ?? (mappedStatus === 'watched' ? m.episodes ?? 1 : 0),
        watchedAt: formatDateObj(row.completedAt),
        syncedFromAniList: true,
        addedAt: now,
        updatedAt: row.updatedAt ? new Date(row.updatedAt * 1000).toISOString() : now,
      };

      const matched = findMatchingEntry(next, candidate);
      const matchIdx = matched ? next.findIndex((item) => item.id === matched.id) : -1;
      if (matchIdx >= 0) {
        const existing = next[matchIdx];
        next[matchIdx] = stampIfChanged(existing, {
          ...existing,
          ...candidate,
          id: existing.id,
          watchStatus: mappedStatus,
          userRating: userRating ?? existing.userRating,
          watchedEpisodes: Math.max(candidate.watchedEpisodes, existing.watchedEpisodes ?? 0),
          watchedAt: candidate.watchedAt || existing.watchedAt,
          favorite: existing.favorite,
          notes: existing.notes,
          addedAt: existing.addedAt,
          syncedFromAniList: true,
        }, new Date().toISOString());
        updated++;
      } else {
        next.unshift(candidate);
        added++;
      }
    }
  }

  const { entries: deduped } = dedupeWatchlistEntries(next);

  return {
    entries: deduped,
    resolvedUsername,
    summary: {
      added,
      updated,
      watchedCount,
      watchlistCount,
      sourceLabel: `${resolvedUsername} (AniList)`,
    },
  };
}
