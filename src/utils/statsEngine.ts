import type { MediaType, WatchlistEntry } from '../types/media';
import { resolveMinutesPerEpisode, resolveTotalEpisodes } from './watchTime';
import { resolveApiUrl } from './platform';
import { getUiLanguage, tr } from './i18n';

export interface HistogramBucket {
  stars: number;
  label: string;
  count: number;
  percentOfMax: number;
}

export interface DecadeBucket {
  decade: string;
  count: number;
  percentOfMax: number;
}

export interface MonthBucket {
  monthIndex: number;
  label: string;
  count: number;
  percentOfMax: number;
}

export interface LeaderboardEntry {
  name: string;
  count: number;
  avgRating: number;
}

export interface TypeBreakdownItem {
  type: MediaType;
  label: string;
  count: number;
  hours: number;
  percentHours: number;
}

export interface LibraryStats {
  yearFilter: 'all' | number;
  availableYears: number[];
  watchedCount: number;
  watchingCount: number;
  watchlistCount: number;
  watchedHours: number;
  watchedDays: number;
  backlogHours: number;
  averageRating: number;
  ratedCount: number;
  rewatchCount: number;
  favoritesCount: number;
  ratingHistogram: HistogramBucket[];
  decadeDistribution: DecadeBucket[];
  monthlyActivity: MonthBucket[];
  typeBreakdown: TypeBreakdownItem[];
  topGenres: LeaderboardEntry[];
  topDirectors: LeaderboardEntry[];
  topStudios: LeaderboardEntry[];
  topCountries: LeaderboardEntry[];
}

const MONTH_NAMES_DE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const RATING_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function extractWatchedYear(entry: WatchlistEntry): number | null {
  if (!entry.watchedAt) return null;
  const yr = Number.parseInt(entry.watchedAt.slice(0, 4), 10);
  return Number.isFinite(yr) && yr > 1900 ? yr : null;
}

function estimateWatchedMinutes(entry: WatchlistEntry): number {
  const { minutes } = resolveMinutesPerEpisode(entry);
  if (entry.mediaType === 'movie') return minutes;
  const totalEps = resolveTotalEpisodes(entry);
  const eps =
    entry.watchStatus === 'watched'
      ? Math.max(entry.watchedEpisodes || totalEps || 10, 1)
      : Math.max(entry.watchedEpisodes || 0, 0);
  return eps * minutes;
}

function estimateBacklogMinutes(entry: WatchlistEntry): number {
  const { minutes } = resolveMinutesPerEpisode(entry);
  if (entry.mediaType === 'movie') return minutes;
  const totalEps = resolveTotalEpisodes(entry) ?? 12;
  const remaining = Math.max(0, totalEps - (entry.watchedEpisodes ?? 0));
  return remaining * minutes;
}

export function computeLibraryStats(
  entries: WatchlistEntry[],
  yearFilter: 'all' | number = 'all',
): LibraryStats {
  const yearsSet = new Set<number>();
  let watchlistCount = 0;
  let watchingCount = 0;
  let backlogMinutes = 0;
  let favoritesCount = 0;

  for (const e of entries) {
    const wy = extractWatchedYear(e);
    if (wy) yearsSet.add(wy);
    if (e.watchStatus === 'watchlist') {
      watchlistCount++;
      backlogMinutes += estimateBacklogMinutes(e);
    } else if (e.watchStatus === 'watching') {
      watchingCount++;
      backlogMinutes += estimateBacklogMinutes(e);
    }
    if (e.favorite) favoritesCount++;
  }

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  const scoped = entries.filter((e) => {
    if (yearFilter === 'all') {
      return e.watchStatus === 'watched' || e.watchStatus === 'watching' || Boolean(e.userRating);
    }
    const wy = extractWatchedYear(e);
    return wy === yearFilter;
  });

  let watchedCount = 0;
  let watchedMinutes = 0;
  let ratingSum = 0;
  let ratedCount = 0;
  let rewatchCount = 0;

  const ratingCounts = new Map<number, number>(RATING_STEPS.map((s) => [s, 0]));
  const decadeCounts = new Map<string, number>();
  const monthCounts = new Array<number>(12).fill(0);

  const typeCounts: Record<MediaType, number> = { movie: 0, tv: 0, anime: 0 };
  const typeMinutes: Record<MediaType, number> = { movie: 0, tv: 0, anime: 0 };

  const bumpLeaderboard = (
    map: Map<string, { count: number; ratingSum: number; ratingCount: number }>,
    key: string,
    rating?: number,
  ) => {
    const prev = map.get(key) ?? { count: 0, ratingSum: 0, ratingCount: 0 };
    prev.count += 1;
    if (rating) {
      prev.ratingSum += rating;
      prev.ratingCount += 1;
    }
    map.set(key, prev);
  };

  const genreMap = new Map<string, { count: number; ratingSum: number; ratingCount: number }>();
  const directorMap = new Map<string, { count: number; ratingSum: number; ratingCount: number }>();
  const studioMap = new Map<string, { count: number; ratingSum: number; ratingCount: number }>();
  const countryMap = new Map<string, { count: number; ratingSum: number; ratingCount: number }>();

  for (const e of scoped) {
    const isWatched = e.watchStatus === 'watched' || (yearFilter !== 'all' && extractWatchedYear(e) === yearFilter);
    if (isWatched) {
      watchedCount++;
      if (e.letterboxdRewatch) rewatchCount++;
    }

    const mins = estimateWatchedMinutes(e);
    watchedMinutes += mins;
    typeCounts[e.mediaType] += 1;
    typeMinutes[e.mediaType] += mins;

    if (e.userRating && e.userRating >= 0.5) {
      const snapped = Math.round(e.userRating * 2) / 2;
      ratingSum += e.userRating;
      ratedCount++;
      ratingCounts.set(snapped, (ratingCounts.get(snapped) ?? 0) + 1);
    }

    if (e.year) {
      const decLabel = e.year < 1970 ? '< 1970' : `${Math.floor(e.year / 10) * 10}er`;
      decadeCounts.set(decLabel, (decadeCounts.get(decLabel) ?? 0) + 1);
    }

    if (e.watchedAt && e.watchedAt.length >= 7) {
      const m = Number.parseInt(e.watchedAt.slice(5, 7), 10);
      if (m >= 1 && m <= 12) {
        monthCounts[m - 1] += 1;
      }
    }

    for (const g of e.genres) bumpLeaderboard(genreMap, g, e.userRating);
    for (const d of e.facts?.directors ?? []) bumpLeaderboard(directorMap, d, e.userRating);
    for (const s of e.facts?.studios ?? []) bumpLeaderboard(studioMap, s, e.userRating);
    for (const c of e.facts?.countries ?? []) bumpLeaderboard(countryMap, c, e.userRating);
  }

  const maxRatingBucket = Math.max(1, ...Array.from(ratingCounts.values()));
  const ratingHistogram: HistogramBucket[] = RATING_STEPS.map((stars) => {
    const count = ratingCounts.get(stars) ?? 0;
    return {
      stars,
      label: `${stars.toFixed(1)}★`,
      count,
      percentOfMax: Math.round((count / maxRatingBucket) * 100),
    };
  });

  const decadeOrder = ['< 1970', '1970er', '1980er', '1990er', '2000er', '2010er', '2020er'];
  const maxDecade = Math.max(1, ...Array.from(decadeCounts.values()));
  const decadeDistribution: DecadeBucket[] = decadeOrder
    .filter((d) => (decadeCounts.get(d) ?? 0) > 0)
    .map((decade) => {
      const count = decadeCounts.get(decade) ?? 0;
      return {
        decade: getUiLanguage() === 'en' ? decade.replace(/er$/, 's') : decade,
        count,
        percentOfMax: Math.round((count / maxDecade) * 100),
      };
    });

  const maxMonth = Math.max(1, ...monthCounts);
  const monthlyActivity: MonthBucket[] = (getUiLanguage() === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_DE).map((label, monthIndex) => ({
    monthIndex,
    label,
    count: monthCounts[monthIndex],
    percentOfMax: Math.round((monthCounts[monthIndex] / maxMonth) * 100),
  }));

  const totalTypeMins = Math.max(1, typeMinutes.movie + typeMinutes.tv + typeMinutes.anime);
  const typeBreakdown: TypeBreakdownItem[] = [
    {
      type: 'movie',
      label: tr('Filme', 'Movies'),
      count: typeCounts.movie,
      hours: Math.round(typeMinutes.movie / 60),
      percentHours: Math.round((typeMinutes.movie / totalTypeMins) * 100),
    },
    {
      type: 'tv',
      label: tr('Serien', 'Series'),
      count: typeCounts.tv,
      hours: Math.round(typeMinutes.tv / 60),
      percentHours: Math.round((typeMinutes.tv / totalTypeMins) * 100),
    },
    {
      type: 'anime',
      label: 'Anime',
      count: typeCounts.anime,
      hours: Math.round(typeMinutes.anime / 60),
      percentHours: Math.round((typeMinutes.anime / totalTypeMins) * 100),
    },
  ];

  const toLeaderboard = (
    map: Map<string, { count: number; ratingSum: number; ratingCount: number }>,
  ): LeaderboardEntry[] =>
    Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        count: info.count,
        avgRating: info.ratingCount > 0 ? Number((info.ratingSum / info.ratingCount).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.count - a.count || b.avgRating - a.avgRating)
      .slice(0, 8);

  const watchedHours = Math.round(watchedMinutes / 60);

  return {
    yearFilter,
    availableYears,
    watchedCount,
    watchingCount,
    watchlistCount,
    watchedHours,
    watchedDays: Number((watchedHours / 24).toFixed(1)),
    backlogHours: Math.round(backlogMinutes / 60),
    averageRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : 0,
    ratedCount,
    rewatchCount,
    favoritesCount,
    ratingHistogram,
    decadeDistribution,
    monthlyActivity,
    typeBreakdown,
    topGenres: toLeaderboard(genreMap),
    topDirectors: toLeaderboard(directorMap),
    topStudios: toLeaderboard(studioMap),
    topCountries: toLeaderboard(countryMap),
  };
}

async function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const proxyUrl = resolveApiUrl(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    const res = await fetch(proxyUrl);
    const contentType = res.headers.get('content-type') ?? '';
    if (res.status !== 200 || !contentType.startsWith('image/')) {
      return null;
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    return await new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => {
        URL.revokeObjectURL(objUrl);
        resolve(null);
      }, 2500);
      img.onload = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(objUrl);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(objUrl);
        resolve(null);
      };
      img.src = objUrl;
    });
  } catch {
    return null;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export async function exportWrappedPng(
  stats: LibraryStats,
  entries: WatchlistEntry[],
  topFourIds: string[],
  username?: string,
): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#090b10');
  bg.addColorStop(0.5, '#111927');
  bg.addColorStop(1, '#081a13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle emerald studio glow
  const glow = ctx.createRadialGradient(540, 140, 40, 540, 140, 560);
  glow.addColorStop(0, 'rgba(0, 224, 84, 0.22)');
  glow.addColorStop(1, 'rgba(0, 224, 84, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 3 KinoVault Cinema Dots
  const dots = ['#ff8000', '#00e054', '#40bcf4'];
  dots.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(84 + i * 28, 86, 9, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  ctx.fillStyle = '#f2f5fa';
  ctx.font = '700 32px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('KinoVault Wrapped', 178, 96);

  const yearLabel = stats.yearFilter === 'all' ? 'All-Time' : String(stats.yearFilter);
  ctx.fillStyle = '#00e054';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(
    `${yearLabel}${username ? ` · @${username}` : ''}`,
    80,
    152,
  );

  // 4 Hero Stat Cards
  const kpis = [
    { label: tr('GESEHEN', 'WATCHED'), value: String(stats.watchedCount), sub: `${stats.rewatchCount} Rewatches` },
    { label: 'WATCHTIME', value: `${stats.watchedHours} ${tr('Std.', 'hrs')}`, sub: `≈ ${stats.watchedDays} ${tr('Tage', 'days')}` },
    {
      label: tr('Ø BEWERTUNG', 'Ø RATING'),
      value: stats.averageRating > 0 ? `${stats.averageRating.toFixed(1)}★` : '–',
      sub: `${stats.ratedCount} ${tr('bewertet', 'rated')}`,
    },
    {
      label: tr('TOP-GENRE', 'TOP GENRE'),
      value: stats.topGenres[0]?.name || '–',
      sub: stats.topGenres[0] ? `${stats.topGenres[0].count} ${tr('Titel', 'titles')}` : '',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 80 + col * 476;
    const y = 196 + row * 172;
    drawRoundedRect(ctx, x, y, 444, 148, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#9aa7bd';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(kpi.label, x + 28, y + 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 48px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(kpi.value.slice(0, 14), x + 28, y + 98);

    ctx.fillStyle = '#00e054';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(kpi.sub, x + 28, y + 130);
  });

  // Rating Histogram Box
  drawRoundedRect(ctx, 80, 560, 920, 260, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 24px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(tr('Bewertungs-Verteilung (0.5★ – 5.0★)', 'Rating distribution (0.5★ – 5.0★)'), 112, 608);

  stats.ratingHistogram.forEach((b, i) => {
    const bx = 118 + i * 86;
    const maxH = 128;
    const barH = Math.max(8, Math.round((b.percentOfMax / 100) * maxH));
    const by = 768 - barH;
    drawRoundedRect(ctx, bx, by, 58, barH, 8);
    ctx.fillStyle = b.stars >= 4 ? '#00e054' : b.stars >= 3 ? '#40bcf4' : '#64748b';
    ctx.fill();

    ctx.fillStyle = '#9aa7bd';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(b.stars.toFixed(1), bx + 11, 795);
  });

  // Top 4 Favorites / Top Rated Strip
  const topIdsSet = new Set(topFourIds);
  const topEntries = [
    ...topFourIds
      .map((id) => entries.find((e) => e.id === id))
      .filter((e): e is WatchlistEntry => Boolean(e)),
    ...entries
      .filter((e) => !topIdsSet.has(e.id) && e.watchStatus === 'watched')
      .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0)),
  ].slice(0, 4);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 24px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(topFourIds.length > 0 ? tr('Meine Top 4 Favoriten', 'My Top 4 favorites') : tr('Top-Highlights', 'Top highlights'), 80, 876);

  const loadedPosters = await Promise.all(
    topEntries.map((item) => (item.posterUrl ? loadCorsImage(item.posterUrl) : Promise.resolve(null))),
  );

  topEntries.forEach((item, i) => {
    const px = 80 + i * 236;
    const py = 904;
    const pw = 212;
    const ph = 318;
    drawRoundedRect(ctx, px, py, pw, ph, 16);
    ctx.save();
    ctx.clip();

    const img = loadedPosters[i];
    if (img) {
      ctx.drawImage(img, px, py, pw, ph);
    } else {
      ctx.fillStyle = '#19202d';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(item.title.slice(0, 16), px + 18, py + 160);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, px, py, pw, ph, 16);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(item.title.slice(0, 20), px, py + ph + 32);
  });

  ctx.fillStyle = '#6b7890';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(tr('Erstellt mit KinoVault', 'Made with KinoVault'), 80, 1312);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `kinovault-wrapped-${yearLabel.toLowerCase()}.png`;
  link.click();
}
