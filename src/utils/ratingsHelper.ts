import type {
  ConcreteRatingSource,
  MediaItem,
  RatingSource,
  SourceRating,
  WatchlistEntry,
} from '../types/media';

export interface RatingSourceMeta {
  id: ConcreteRatingSource;
  shortLabel: string;
  name: string;
  accentColor: string;
  scaleLabel: string;
}

export const RATING_SOURCE_META: Record<ConcreteRatingSource, RatingSourceMeta> = {
  user: {
    id: 'user',
    shortLabel: 'Du',
    name: 'Deine Bewertung',
    accentColor: '#ffb703',
    scaleLabel: '/ 5',
  },
  letterboxd: {
    id: 'letterboxd',
    shortLabel: 'LB',
    name: 'Letterboxd',
    accentColor: '#00e054',
    scaleLabel: '/ 5',
  },
  imdb: {
    id: 'imdb',
    shortLabel: 'IMDb',
    name: 'IMDb',
    accentColor: '#f5c518',
    scaleLabel: '/ 10',
  },
  rotten_tomatoes: {
    id: 'rotten_tomatoes',
    shortLabel: 'RT',
    name: 'Rotten Tomatoes',
    accentColor: '#fa320a',
    scaleLabel: '%',
  },
  metacritic: {
    id: 'metacritic',
    shortLabel: 'MC',
    name: 'Metacritic',
    accentColor: '#66cc33',
    scaleLabel: '/ 100',
  },
  tmdb: {
    id: 'tmdb',
    shortLabel: 'TMDB',
    name: 'TMDB',
    accentColor: '#01b4e4',
    scaleLabel: '/ 10',
  },
  anilist: {
    id: 'anilist',
    shortLabel: 'AL',
    name: 'AniList',
    accentColor: '#a78bfa',
    scaleLabel: '%',
  },
};

export const RATING_SOURCE_OPTIONS: { id: RatingSource; label: string }[] = [
  { id: 'auto', label: 'Bewertung: Auto' },
  { id: 'user', label: 'Eigene Bewertung' },
  { id: 'letterboxd', label: 'Letterboxd' },
  { id: 'imdb', label: 'IMDb' },
  { id: 'rotten_tomatoes', label: 'Rotten Tomatoes' },
  { id: 'metacritic', label: 'Metacritic' },
  { id: 'tmdb', label: 'TMDB' },
  { id: 'anilist', label: 'AniList' },
];

export interface ResolvedCardRating {
  source: ConcreteRatingSource;
  shortLabel: string;
  name: string;
  displayValue: string;
  normalized10: number;
  votes?: number;
  isFallback: boolean;
  tooltip: string;
}

/**
 * Collects all available ratings for a media item (synthesizing legacy communityRating & userRating).
 */
export function getAllSourceRatings(
  item: MediaItem,
  entry?: WatchlistEntry,
): Partial<Record<ConcreteRatingSource, SourceRating>> {
  const map: Partial<Record<ConcreteRatingSource, SourceRating>> = {
    ...(item.ratings ?? {}),
  };

  if (entry?.userRating) {
    map.user = {
      source: 'user',
      value: entry.userRating,
      displayValue: `${entry.userRating.toFixed(1)}★`,
      normalized10: entry.userRating * 2,
    };
  }

  // Synthesize a labelled fallback source from legacy communityRating if ratings map is empty
  if (item.communityRating && Object.keys(map).filter((k) => k !== 'user').length === 0) {
    if (item.mediaType === 'anime' || item.source === 'anilist') {
      const pct = Math.round(item.communityRating * 10);
      map.anilist = {
        source: 'anilist',
        value: pct,
        displayValue: `${pct}%`,
        normalized10: item.communityRating,
      };
    } else if (item.source === 'letterboxd' || item.letterboxdUrl) {
      const lbVal = Number((item.communityRating / 2).toFixed(1));
      map.letterboxd = {
        source: 'letterboxd',
        value: lbVal,
        displayValue: `${lbVal.toFixed(1)}`,
        normalized10: item.communityRating,
        url: item.letterboxdUrl,
      };
    } else {
      map.tmdb = {
        source: 'tmdb',
        value: item.communityRating,
        displayValue: item.communityRating.toFixed(1),
        normalized10: item.communityRating,
      };
    }
  }

  return map;
}

/**
 * Picks the exact rating badge to show on a MediaCard based on the user's preferred source.
 */
export function resolveCardRating(
  item: MediaItem,
  entry: WatchlistEntry | undefined,
  preferred: RatingSource,
): ResolvedCardRating | null {
  const all = getAllSourceRatings(item, entry);

  const formatResult = (r: SourceRating, isFallback: boolean): ResolvedCardRating => {
    const meta = RATING_SOURCE_META[r.source];
    const votesPart = r.votes ? ` (${formatVotesCompact(r.votes)} Bewertungen)` : '';
    const fallbackNote = isFallback && preferred !== 'auto' ? ' · Fallback' : '';
    return {
      source: r.source,
      shortLabel: meta.shortLabel,
      name: meta.name,
      displayValue: r.displayValue,
      normalized10: r.normalized10,
      votes: r.votes,
      isFallback,
      tooltip: `${meta.name}: ${r.displayValue}${votesPart}${fallbackNote}`,
    };
  };

  if (preferred !== 'auto' && all[preferred]) {
    return formatResult(all[preferred]!, false);
  }

  // Priority order when `auto` or when selected source isn't available for this item
  const fallbackOrder: ConcreteRatingSource[] =
    item.mediaType === 'anime'
      ? ['user', 'anilist', 'imdb', 'tmdb', 'letterboxd', 'rotten_tomatoes', 'metacritic']
      : item.mediaType === 'tv'
        ? ['user', 'imdb', 'rotten_tomatoes', 'tmdb', 'metacritic', 'letterboxd', 'anilist']
        : ['user', 'letterboxd', 'imdb', 'rotten_tomatoes', 'metacritic', 'tmdb', 'anilist'];

  for (const src of fallbackOrder) {
    if (all[src]) {
      return formatResult(all[src]!, preferred !== 'auto');
    }
  }

  return null;
}

export function getSortScore(
  item: MediaItem,
  entry: WatchlistEntry | undefined,
  preferred: RatingSource,
): number {
  const resolved = resolveCardRating(item, entry, preferred);
  return resolved?.normalized10 ?? 0;
}

export function formatVotesCompact(votes?: number): string {
  if (!votes || votes <= 0) return '';
  if (votes >= 1_000_000) return `${(votes / 1_000_000).toFixed(1).replace('.', ',')} Mio.`;
  if (votes >= 1_000) return `${Math.round(votes / 1_000)} Tsd.`;
  return String(votes);
}

export function formatCurrencyCompact(usd?: number): string {
  if (!usd || usd <= 0) return '–';
  if (usd >= 1_000_000_000) {
    return `$${(usd / 1_000_000_000).toFixed(2).replace('.', ',')} Mrd.`;
  }
  if (usd >= 1_000_000) {
    return `$${(usd / 1_000_000).toFixed(1).replace('.', ',')} Mio.`;
  }
  if (usd >= 1_000) {
    return `$${Math.round(usd / 1_000)} Tsd.`;
  }
  return `$${usd.toLocaleString('de-DE')}`;
}

export function computeBoxOfficeBalance(budgetUsd?: number, boxOfficeUsd?: number): {
  profitUsd: number;
  ratio: number;
  label: string;
  isProfitable: boolean;
} | null {
  if (!budgetUsd || !boxOfficeUsd || budgetUsd <= 0 || boxOfficeUsd <= 0) return null;
  const profitUsd = boxOfficeUsd - budgetUsd;
  const ratio = boxOfficeUsd / budgetUsd;
  const ratioStr = `${ratio.toFixed(1).replace('.', ',')}× Budget`;
  return {
    profitUsd,
    ratio,
    label:
      ratio >= 4
        ? `Riesenerfolg · ${ratioStr}`
        : ratio >= 2
          ? `Profitabel · ${ratioStr}`
          : ratio >= 1
            ? `Knapp im Plus · ${ratioStr}`
            : `Unter Budget · ${ratioStr}`,
    isProfitable: ratio >= 1.5,
  };
}

export function deriveHighlights(item: MediaItem): string[] {
  const chips: string[] = [];
  const facts = item.facts;

  if (facts?.highlights?.length) {
    chips.push(...facts.highlights);
  }

  const oscarCount =
    facts?.awards?.filter((a) => /oscar|academy award/i.test(a)).length ?? 0;
  if (oscarCount > 0 && !chips.some((c) => /oscar/i.test(c))) {
    chips.push(oscarCount === 1 ? '🏆 Oscar-prämiert' : `🏆 ${oscarCount}× Oscar`);
  } else if ((facts?.awards?.length ?? 0) > 0 && !chips.some((c) => /auszeichnung|award/i.test(c))) {
    chips.push(`🏆 ${facts!.awards!.length} Auszeichnungen`);
  } else if (facts?.awardsSummary && /won \d+ oscar/i.test(facts.awardsSummary) && !chips.some((c) => /oscar/i.test(c))) {
    const m = facts.awardsSummary.match(/won (\d+) oscar/i);
    chips.push(`🏆 ${m?.[1]}× Oscar`);
  }

  if (facts?.boxOfficeUsd && facts.boxOfficeUsd >= 500_000_000) {
    chips.push('💰 Milliarden-/Mega-Hit');
  } else if (facts?.budgetUsd && facts?.boxOfficeUsd && facts.boxOfficeUsd / facts.budgetUsd >= 5) {
    chips.push(`📈 ${(facts.boxOfficeUsd / facts.budgetUsd).toFixed(1).replace('.', ',')}× Einspiel-Hit`);
  }

  if (facts?.rankings?.length) {
    chips.push(`⭐ ${facts.rankings[0]}`);
  }

  if (facts?.sourceMaterial) {
    chips.push(`📖 Vorlage: ${facts.sourceMaterial}`);
  }

  if (item.runtimeMinutes && item.mediaType === 'movie' && item.runtimeMinutes >= 150) {
    chips.push(`🎬 Epos (${item.runtimeMinutes} Min.)`);
  }

  if (facts?.ageRating) {
    chips.push(`🔞 ${facts.ageRating}`);
  }

  if (facts?.studios?.[0] && item.mediaType === 'anime') {
    chips.push(`✨ Studio ${facts.studios[0]}`);
  }

  // Deduplicate cleanly
  return Array.from(new Set(chips)).slice(0, 6);
}
