import { GoogleGenAI } from '@google/genai';

interface ParsedRssItem {
  title: string;
  year?: number;
  rating?: number;
  watchedDate?: string;
  rewatch?: boolean;
  tmdbId?: number;
  mediaType: 'movie' | 'tv';
  letterboxdUrl: string;
  posterUrl?: string;
  review?: string;
  pubDate?: string;
  isList?: boolean;
}

interface ParsedWatchlistItem {
  title: string;
  year?: number;
  slug: string;
  letterboxdUrl: string;
  posterUrl?: string;
}

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function extractTag(xml: string, tagName: string): string | undefined {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
  return match ? decodeHtmlEntities(match[1]) : undefined;
}

function parseLetterboxdRss(xml: string): {
  profileTitle?: string;
  profileLink?: string;
  items: ParsedRssItem[];
} {
  const channelTitle = extractTag(xml, 'title');
  const channelLink = extractTag(xml, 'link');
  const items: ParsedRssItem[] = [];

  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const link = extractTag(block, 'link') ?? '';
    const rawTitle = extractTag(block, 'title') ?? '';
    const filmTitle = extractTag(block, 'letterboxd:filmTitle');

    // Skip non-film list items if there's no filmTitle
    if (!filmTitle) {
      continue;
    }

    const filmYearStr = extractTag(block, 'letterboxd:filmYear');
    const ratingStr = extractTag(block, 'letterboxd:memberRating');
    const watchedDate = extractTag(block, 'letterboxd:watchedDate');
    const rewatchStr = extractTag(block, 'letterboxd:rewatch');
    const tmdbMovieIdStr = extractTag(block, 'tmdb:movieId');
    const tmdbTvIdStr = extractTag(block, 'tmdb:tvId');
    const pubDate = extractTag(block, 'pubDate');
    const description = extractTag(block, 'description') ?? '';

    const imgMatch = description.match(/<img[^>]+src=["']([^"']+)["']/i);
    let posterUrl = imgMatch ? imgMatch[1] : undefined;
    if (posterUrl) {
      // Upgrade thumbnail resolution where possible
      posterUrl = posterUrl.replace(/-0-\d+-0-\d+-crop/, '-0-500-0-750-crop');
    }

    // Strip poster paragraph & HTML tags to get user's review text
    const strippedReview = description
      .replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const review =
      strippedReview && !/^Watched on /i.test(strippedReview) ? strippedReview : undefined;

    const tmdbId = tmdbMovieIdStr
      ? Number.parseInt(tmdbMovieIdStr, 10)
      : tmdbTvIdStr
        ? Number.parseInt(tmdbTvIdStr, 10)
        : undefined;

    items.push({
      title: filmTitle || rawTitle,
      year: filmYearStr ? Number.parseInt(filmYearStr, 10) : undefined,
      rating: ratingStr ? Number.parseFloat(ratingStr) : undefined,
      watchedDate,
      rewatch: rewatchStr?.toLowerCase() === 'yes',
      tmdbId: Number.isFinite(tmdbId) ? tmdbId : undefined,
      mediaType: tmdbTvIdStr && !tmdbMovieIdStr ? 'tv' : 'movie',
      letterboxdUrl: link,
      posterUrl,
      review,
      pubDate,
    });
  }

  return {
    profileTitle: channelTitle,
    profileLink: channelLink,
    items,
  };
}

function parseWatchlistHtml(html: string): { items: ParsedWatchlistItem[]; hasNextPage: boolean } {
  const items: ParsedWatchlistItem[] = [];
  const seen = new Set<string>();

  // Strategy 1: Match poster containers with data-item-slug or data-film-slug
  const containerRegex =
    /<div[^>]+class="[^"]*(?:film-poster|react-component)[^"]*"[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = containerRegex.exec(html)) !== null) {
    const tag = match[0];
    const slugMatch = tag.match(/data-(?:item|film)-slug="([^"]+)"/i);
    if (!slugMatch) continue;

    const slug = slugMatch[1].trim();
    if (!slug || seen.has(slug)) continue;

    const fullNameMatch =
      tag.match(/data-item-full-display-name="([^"]+)"/i) ||
      tag.match(/data-item-name="([^"]+)"/i) ||
      tag.match(/data-film-name="([^"]+)"/i);

    let title = fullNameMatch ? decodeHtmlEntities(fullNameMatch[1]) : '';
    let year: number | undefined;

    const yearMatch = title.match(/\s*\((\d{4})\)\s*$/);
    if (yearMatch) {
      year = Number.parseInt(yearMatch[1], 10);
      title = title.replace(/\s*\(\d{4}\)\s*$/, '').trim();
    }

    // Look ahead slightly for an <img> alt/src if title or poster wasn't in attributes
    const slice = html.slice(match.index, match.index + 900);
    if (!title) {
      const altMatch = slice.match(/<img[^>]+alt="([^"]+)"/i);
      if (altMatch) {
        title = decodeHtmlEntities(altMatch[1]).replace(/^Poster for\s+/i, '').trim();
      }
    }

    if (!title) {
      title = slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }

    const imgSrcMatch = slice.match(/<img[^>]+src="(https:\/\/a\.ltrbxd\.com\/resized\/[^"]+)"/i);
    let posterUrl = imgSrcMatch ? imgSrcMatch[1] : undefined;
    if (posterUrl) {
      posterUrl = posterUrl.replace(/-0-\d+-0-\d+-crop/, '-0-500-0-750-crop');
    }

    seen.add(slug);
    items.push({
      title,
      year,
      slug,
      letterboxdUrl: `https://letterboxd.com/film/${slug}/`,
      posterUrl,
    });
  }

  // Fallback Strategy 2: anchor tags pointing to /film/<slug>/ inside poster-list
  if (items.length === 0) {
    const linkRegex = /href="\/film\/([a-z0-9-]+)\/"/gi;
    while ((match = linkRegex.exec(html)) !== null) {
      const slug = match[1];
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const title = slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      items.push({
        title,
        slug,
        letterboxdUrl: `https://letterboxd.com/film/${slug}/`,
      });
    }
  }

  const hasNextPage = /class="next"\s+href="/i.test(html) || /rel="next"/i.test(html);
  return { items, hasNextPage };
}

interface ServerSourceRating {
  source: 'letterboxd' | 'imdb' | 'rotten_tomatoes' | 'metacritic' | 'tmdb' | 'anilist';
  value: number;
  displayValue: string;
  normalized10: number;
  votes?: number;
  url?: string;
}

interface ServerProductionFacts {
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
}

interface ServerWatchOffer {
  providerName: string;
  accessType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' | 'cinema';
  url?: string;
  logoUrl?: string;
  presentationType?: string;
}

interface ResolvedPosterMeta {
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
  ratings?: Partial<Record<ServerSourceRating['source'], ServerSourceRating>>;
  facts?: ServerProductionFacts;
  offers?: ServerWatchOffer[];
  justwatchUrl?: string;
  tmdbId?: number;
  imdbId?: string;
  anilistId?: number;
  tvmazeId?: number;
  trailerUrl?: string;
  letterboxdUrl?: string;
  resolved: boolean;
}

const posterCache = new Map<string, ResolvedPosterMeta>();
const detailsCache = new Map<string, ResolvedPosterMeta>();

function parseIsoDurationMinutes(iso?: string): number | undefined {
  if (!iso) return undefined;
  const h = iso.match(/(\d+)H/i);
  const m = iso.match(/(\d+)M/i);
  const total = (h ? Number.parseInt(h[1], 10) * 60 : 0) + (m ? Number.parseInt(m[1], 10) : 0);
  return total > 0 ? total : undefined;
}

function parseDollarAmount(raw?: string): number | undefined {
  if (!raw || raw === 'N/A') return undefined;
  const digits = raw.replace(/[^0-9.]/g, '');
  const val = Number.parseFloat(digits);
  return Number.isFinite(val) && val > 0 ? Math.round(val) : undefined;
}

function parseIntegerCount(raw?: string): number | undefined {
  if (!raw || raw === 'N/A') return undefined;
  const digits = raw.replace(/[^0-9]/g, '');
  const val = Number.parseInt(digits, 10);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

function isAllowedLetterboxdFilmUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'boxd.it') return parsed.pathname.length > 1;
    if (host === 'letterboxd.com' || host === 'www.letterboxd.com') {
      return parsed.pathname.startsWith('/film/') || parsed.pathname.includes('/film/');
    }
    return false;
  } catch {
    return false;
  }
}

async function resolveFromLetterboxdPage(filmUrl: string): Promise<ResolvedPosterMeta | null> {
  try {
    const res = await fetch(filmUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return null;

    const html = await res.text();
    const canonicalUrl = res.url.includes('letterboxd.com/film/') ? res.url : filmUrl;
    const result: ResolvedPosterMeta = {
      resolved: false,
      letterboxdUrl: canonicalUrl,
      ratings: {},
      facts: {},
    };

    const taglineMatch = html.match(/<h4\s+class=["']tagline["'][^>]*>([\s\S]*?)<\/h4>/i);
    if (taglineMatch?.[1]) {
      const cleanedTagline = decodeHtmlEntities(taglineMatch[1].replace(/<[^>]+>/g, '')).trim();
      if (cleanedTagline) result.facts!.tagline = cleanedTagline;
    }

    const imdbMatch = html.match(/imdb\.com\/title\/(tt\d+)/i);
    if (imdbMatch?.[1]) {
      result.imdbId = imdbMatch[1];
    }

    // Parse JSON-LD structured data (official poster, rating + votes, director, cast, country, studio, duration)
    const ldMatch = html.match(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
    if (ldMatch) {
      const cleaned = ldMatch[1]
        .replace(/\/\*\s*<!\[CDATA\[\s*\*\//g, '')
        .replace(/\/\*\s*\]\]>\s*\*\//g, '')
        .trim();
      try {
        const ld = JSON.parse(cleaned) as {
          image?: string | string[];
          description?: string;
          genre?: string | string[];
          duration?: string;
          url?: string;
          director?: { name?: string }[];
          actor?: { name?: string }[];
          countryOfOrigin?: { name?: string }[];
          productionCompany?: { name?: string }[];
          inLanguage?: string[];
          aggregateRating?: { ratingValue?: number; ratingCount?: number };
        };
        const img = Array.isArray(ld.image) ? ld.image[0] : ld.image;
        if (typeof img === 'string' && img.startsWith('http')) {
          result.posterUrl = img;
          result.resolved = true;
        }
        if (typeof ld.description === 'string' && ld.description.trim()) {
          result.overview = decodeHtmlEntities(ld.description);
        }
        if (Array.isArray(ld.genre)) {
          result.genres = ld.genre.slice(0, 4);
        } else if (typeof ld.genre === 'string') {
          result.genres = [ld.genre];
        }
        if (ld.duration) {
          result.runtimeMinutes = parseIsoDurationMinutes(ld.duration);
        }
        if (ld.aggregateRating?.ratingValue) {
          const lbVal = Number(ld.aggregateRating.ratingValue.toFixed(2));
          result.communityRating = Number((lbVal * 2).toFixed(1));
          result.ratings!.letterboxd = {
            source: 'letterboxd',
            value: lbVal,
            displayValue: lbVal.toFixed(1),
            normalized10: Number((lbVal * 2).toFixed(2)),
            votes: ld.aggregateRating.ratingCount,
            url: typeof ld.url === 'string' ? ld.url : canonicalUrl,
          };
        }
        if (Array.isArray(ld.director) && ld.director.length > 0) {
          result.facts!.directors = ld.director
            .map((d) => d.name)
            .filter((n): n is string => Boolean(n))
            .slice(0, 4);
        }
        if (Array.isArray(ld.actor) && ld.actor.length > 0) {
          result.facts!.cast = ld.actor
            .map((a) => a.name)
            .filter((n): n is string => Boolean(n))
            .slice(0, 8);
        }
        if (Array.isArray(ld.countryOfOrigin) && ld.countryOfOrigin.length > 0) {
          result.facts!.countries = ld.countryOfOrigin
            .map((c) => c.name)
            .filter((n): n is string => Boolean(n))
            .slice(0, 4);
        }
        if (Array.isArray(ld.productionCompany) && ld.productionCompany.length > 0) {
          result.facts!.studios = ld.productionCompany
            .map((c) => c.name)
            .filter((n): n is string => Boolean(n))
            .slice(0, 4);
        }
        if (Array.isArray(ld.inLanguage) && ld.inLanguage.length > 0) {
          result.facts!.languages = ld.inLanguage.slice(0, 4);
        }
        if (typeof ld.url === 'string') {
          result.letterboxdUrl = ld.url;
        }
      } catch {
        // Ignore malformed JSON-LD and fall through to meta tags
      }
    }

    const backdropAttrMatch =
      html.match(/data-backdrop2x=["']([^"']+)["']/i) ||
      html.match(/data-backdrop=["']([^"']+)["']/i);
    if (backdropAttrMatch?.[1]?.startsWith('http')) {
      result.backdropUrl = backdropAttrMatch[1];
    }

    // Fallback backdrop from og:image (Letterboxd uses film backdrop or poster for og:image)
    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (ogMatch?.[1]) {
      const ogImg = ogMatch[1];
      if (!result.backdropUrl && (ogImg.includes('backdrop') || ogImg.includes('sm-backdrop') || ogImg.includes('w1280'))) {
        result.backdropUrl = ogImg;
      } else if (!result.posterUrl) {
        result.posterUrl = ogImg;
        result.resolved = true;
      }
    }

    const tmdbMatch = html.match(/data-tmdb-id=["'](\d+)["']/i);
    if (tmdbMatch?.[1]) {
      const parsedId = Number.parseInt(tmdbMatch[1], 10);
      if (Number.isFinite(parsedId)) result.tmdbId = parsedId;
    }

    return result.resolved || result.imdbId || result.ratings?.letterboxd ? result : null;
  } catch {
    return null;
  }
}

interface WikidataEnrichment {
  imdbId?: string;
  budgetUsd?: number;
  boxOfficeUsd?: number;
  awards: string[];
  ratings: Partial<Record<ServerSourceRating['source'], ServerSourceRating>>;
  deWikiTitle?: string;
  enWikiTitle?: string;
}

async function searchWikidataQid(title: string, year?: number, mediaType?: string): Promise<string | null> {
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      title,
    )}&language=en&format=json&limit=6`;
    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'KinoVault/1.0 (local-watchlist-app)' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      search?: { id: string; label?: string; description?: string }[];
    };
    const items = json.search ?? [];
    const typeHint =
      mediaType === 'anime'
        ? /anime|manga|television|series|film/i
        : mediaType === 'tv'
          ? /television|tv series|miniseries|series/i
          : /film|movie/i;

    const best =
      items.find(
        (it) =>
          it.description &&
          typeHint.test(it.description) &&
          (!year || it.description.includes(String(year))),
      ) ||
      items.find((it) => it.description && typeHint.test(it.description));

    return best?.id ?? null;
  } catch {
    return null;
  }
}

async function fetchWikidataDetails(params: {
  imdbId?: string;
  title?: string;
  year?: number;
  mediaType?: string;
}): Promise<WikidataEnrichment | null> {
  try {
    let subjectClause = '';
    if (params.imdbId && /^tt\d+$/.test(params.imdbId)) {
      subjectClause = `?item wdt:P345 "${params.imdbId}".`;
    } else if (params.title) {
      const qid = await searchWikidataQid(params.title, params.year, params.mediaType);
      if (!qid || !/^Q\d+$/.test(qid)) return null;
      subjectClause = `BIND(wd:${qid} AS ?item)`;
    } else {
      return null;
    }

    const sparql = `
      SELECT ?imdb ?budget ?boxOffice ?deTitle ?enTitle ?score ?sourceLabel ?awardDe ?awardEn WHERE {
        ${subjectClause}
        OPTIONAL { ?item wdt:P345 ?imdb. }
        OPTIONAL { ?item wdt:P2130 ?budget. }
        OPTIONAL { ?item wdt:P2142 ?boxOffice. }
        OPTIONAL {
          ?item p:P444 ?stmt.
          ?stmt ps:P444 ?score.
          OPTIONAL { ?stmt pq:P447 ?source. ?source rdfs:label ?sourceLabel. FILTER(LANG(?sourceLabel)="en") }
        }
        OPTIONAL {
          ?item wdt:P166 ?award.
          OPTIONAL { ?award rdfs:label ?awardDe. FILTER(LANG(?awardDe)="de") }
          OPTIONAL { ?award rdfs:label ?awardEn. FILTER(LANG(?awardEn)="en") }
        }
        OPTIONAL { ?deArt schema:about ?item; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?deTitle. }
        OPTIONAL { ?enArt schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?enTitle. }
      }
      LIMIT 60
    `;

    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        headers: {
          'User-Agent': 'KinoVault/1.0 (local-watchlist-app)',
          Accept: 'application/sparql-results+json',
        },
      },
    );
    if (!res.ok) return null;

    const json = (await res.json()) as {
      results?: { bindings?: Record<string, { value: string }>[] };
    };
    const rows = json.results?.bindings ?? [];
    if (rows.length === 0) return null;

    let imdbId = params.imdbId;
    let budgetUsd: number | undefined;
    let boxOfficeUsd: number | undefined;
    let deWikiTitle: string | undefined;
    let enWikiTitle: string | undefined;
    const awardSet = new Set<string>();
    const ratings: Partial<Record<ServerSourceRating['source'], ServerSourceRating>> = {};

    for (const row of rows) {
      if (!imdbId && row.imdb?.value) imdbId = row.imdb.value;
      if (!deWikiTitle && row.deTitle?.value) deWikiTitle = row.deTitle.value;
      if (!enWikiTitle && row.enTitle?.value) enWikiTitle = row.enTitle.value;

      if (row.budget?.value) {
        const b = Number.parseFloat(row.budget.value);
        if (Number.isFinite(b) && b > 1000 && (!budgetUsd || b > budgetUsd)) {
          budgetUsd = Math.round(b);
        }
      }

      if (row.boxOffice?.value) {
        const bo = Number.parseFloat(row.boxOffice.value);
        if (Number.isFinite(bo) && bo > 1000 && (!boxOfficeUsd || bo > boxOfficeUsd)) {
          boxOfficeUsd = Math.round(bo);
        }
      }

      const awardLabel = row.awardDe?.value || row.awardEn?.value;
      if (awardLabel && !awardLabel.startsWith('Q')) {
        awardSet.add(awardLabel);
      }

      const scoreStr = row.score?.value?.trim();
      const srcLabel = (row.sourceLabel?.value ?? '').toLowerCase();
      if (scoreStr && srcLabel) {
        if (srcLabel.includes('rotten tomatoes') && scoreStr.endsWith('%')) {
          const pct = Number.parseFloat(scoreStr.replace('%', ''));
          if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
            ratings.rotten_tomatoes = {
              source: 'rotten_tomatoes',
              value: Math.round(pct),
              displayValue: `${Math.round(pct)}%`,
              normalized10: Number((pct / 10).toFixed(2)),
            };
          }
        } else if (srcLabel.includes('metacritic')) {
          const mcMatch = scoreStr.match(/(\d+(?:\.\d+)?)/);
          if (mcMatch) {
            const mc = Number.parseFloat(mcMatch[1]);
            if (Number.isFinite(mc) && mc > 0 && mc <= 100) {
              ratings.metacritic = {
                source: 'metacritic',
                value: Math.round(mc),
                displayValue: `${Math.round(mc)}`,
                normalized10: Number((mc / 10).toFixed(2)),
              };
            }
          }
        } else if (srcLabel.includes('imdb')) {
          const imdbMatch = scoreStr.match(/(\d+(?:\.\d+)?)/);
          if (imdbMatch) {
            const val = Number.parseFloat(imdbMatch[1]);
            if (Number.isFinite(val) && val > 0 && val <= 10) {
              ratings.imdb = {
                source: 'imdb',
                value: Number(val.toFixed(1)),
                displayValue: val.toFixed(1),
                normalized10: Number(val.toFixed(1)),
                url: imdbId ? `https://www.imdb.com/title/${imdbId}/` : undefined,
              };
            }
          }
        }
      }
    }

    return {
      imdbId,
      budgetUsd,
      boxOfficeUsd,
      awards: Array.from(awardSet).slice(0, 10),
      ratings,
      deWikiTitle,
      enWikiTitle,
    };
  } catch {
    return null;
  }
}

async function fetchWikipediaSummary(
  deTitle?: string,
  enTitle?: string,
): Promise<{ summaryDe?: string; overviewEn?: string }> {
  const fetchLang = async (lang: 'de' | 'en', pageTitle?: string): Promise<string | undefined> => {
    if (!pageTitle) return undefined;
    try {
      const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        pageTitle.replace(/ /g, '_'),
      )}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'KinoVault/1.0 (local-watchlist-app)' },
      });
      if (!res.ok) return undefined;
      const json = (await res.json()) as { extract?: string; type?: string };
      if (json.type === 'disambiguation' || !json.extract) return undefined;
      return json.extract.trim();
    } catch {
      return undefined;
    }
  };

  const [summaryDe, overviewEn] = await Promise.all([
    fetchLang('de', deTitle),
    deTitle ? Promise.resolve(undefined) : fetchLang('en', enTitle),
  ]);
  return { summaryDe, overviewEn };
}

async function fetchOmdbDetails(params: {
  imdbId?: string;
  title?: string;
  year?: number;
  mediaType?: string;
  omdbKey: string;
}): Promise<{
  imdbId?: string;
  overview?: string;
  ratings: Partial<Record<ServerSourceRating['source'], ServerSourceRating>>;
  facts: ServerProductionFacts;
} | null> {
  const key = params.omdbKey.trim();
  if (!key) return null;
  try {
    const q = new URL('https://www.omdbapi.com/');
    q.searchParams.set('apikey', key);
    q.searchParams.set('plot', 'full');
    if (params.imdbId && /^tt\d+$/.test(params.imdbId)) {
      q.searchParams.set('i', params.imdbId);
    } else if (params.title) {
      q.searchParams.set('t', params.title);
      if (params.year) q.searchParams.set('y', String(params.year));
      if (params.mediaType === 'tv') q.searchParams.set('type', 'series');
      else if (params.mediaType === 'movie') q.searchParams.set('type', 'movie');
    } else {
      return null;
    }

    const res = await fetch(q.toString());
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Response?: string;
      imdbID?: string;
      imdbRating?: string;
      imdbVotes?: string;
      Metascore?: string;
      Rated?: string;
      Director?: string;
      Actors?: string;
      Country?: string;
      Language?: string;
      Awards?: string;
      BoxOffice?: string;
      Plot?: string;
      Ratings?: { Source: string; Value: string }[];
    };
    if (data.Response !== 'True') return null;

    const ratings: Partial<Record<ServerSourceRating['source'], ServerSourceRating>> = {};
    const imdbId = data.imdbID && data.imdbID !== 'N/A' ? data.imdbID : params.imdbId;

    if (data.imdbRating && data.imdbRating !== 'N/A') {
      const val = Number.parseFloat(data.imdbRating);
      if (Number.isFinite(val)) {
        ratings.imdb = {
          source: 'imdb',
          value: Number(val.toFixed(1)),
          displayValue: val.toFixed(1),
          normalized10: Number(val.toFixed(1)),
          votes: parseIntegerCount(data.imdbVotes),
          url: imdbId ? `https://www.imdb.com/title/${imdbId}/` : undefined,
        };
      }
    }

    for (const r of data.Ratings ?? []) {
      if (r.Source === 'Rotten Tomatoes' && r.Value.endsWith('%')) {
        const pct = Number.parseInt(r.Value.replace('%', ''), 10);
        if (Number.isFinite(pct)) {
          ratings.rotten_tomatoes = {
            source: 'rotten_tomatoes',
            value: pct,
            displayValue: `${pct}%`,
            normalized10: Number((pct / 10).toFixed(2)),
          };
        }
      } else if (r.Source === 'Metacritic') {
        const mc = Number.parseInt(r.Value.split('/')[0], 10);
        if (Number.isFinite(mc)) {
          ratings.metacritic = {
            source: 'metacritic',
            value: mc,
            displayValue: `${mc}`,
            normalized10: Number((mc / 10).toFixed(2)),
          };
        }
      }
    }

    if (!ratings.metacritic && data.Metascore && data.Metascore !== 'N/A') {
      const mc = Number.parseInt(data.Metascore, 10);
      if (Number.isFinite(mc)) {
        ratings.metacritic = {
          source: 'metacritic',
          value: mc,
          displayValue: `${mc}`,
          normalized10: Number((mc / 10).toFixed(2)),
        };
      }
    }

    const splitList = (val?: string) =>
      val && val !== 'N/A'
        ? val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const facts: ServerProductionFacts = {
      boxOfficeUsd: parseDollarAmount(data.BoxOffice),
      ageRating: data.Rated && data.Rated !== 'N/A' ? data.Rated : undefined,
      directors: splitList(data.Director),
      cast: splitList(data.Actors),
      countries: splitList(data.Country),
      languages: splitList(data.Language),
      awardsSummary: data.Awards && data.Awards !== 'N/A' ? data.Awards : undefined,
    };

    return {
      imdbId,
      overview: data.Plot && data.Plot !== 'N/A' ? data.Plot : undefined,
      ratings,
      facts,
    };
  } catch {
    return null;
  }
}

async function resolveFromItunes(
  title: string,
  year: number | undefined,
  country: string,
): Promise<ResolvedPosterMeta | null> {
  const tryStore = async (store: string) => {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      title,
    )}&media=movie&entity=movie&country=${encodeURIComponent(store)}&limit=8`;
    const r = await fetch(itunesUrl, { headers: { 'User-Agent': USER_AGENT } });
    if (!r.ok) return [];
    const data = (await r.json()) as {
      results?: {
        trackName?: string;
        releaseDate?: string;
        artworkUrl100?: string;
        longDescription?: string;
        shortDescription?: string;
        primaryGenreName?: string;
        trackTimeMillis?: number;
        previewUrl?: string;
      }[];
    };
    return data.results ?? [];
  };

  let results = await tryStore(country);
  if (results.length === 0 && country !== 'US') {
    results = await tryStore('US');
  }
  if (results.length === 0) return null;

  const normTarget = title.toLowerCase().replace(/[^a-z0-9]/g, '');
  // Pick best match by title + year
  const best =
    results.find((item) => {
      const itemYear = item.releaseDate ? Number.parseInt(item.releaseDate.slice(0, 4), 10) : undefined;
      const itemNorm = (item.trackName ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const yearClose = !year || !itemYear || Math.abs(itemYear - year) <= 1;
      return yearClose && (itemNorm === normTarget || itemNorm.includes(normTarget) || normTarget.includes(itemNorm));
    }) ||
    results.find((item) => {
      const itemYear = item.releaseDate ? Number.parseInt(item.releaseDate.slice(0, 4), 10) : undefined;
      return !year || !itemYear || Math.abs(itemYear - year) <= 1;
    }) ||
    results[0];

  if (!best?.artworkUrl100) return null;

  return {
    posterUrl: best.artworkUrl100.replace(/100x100bb/, '600x900bb'),
    overview: best.longDescription || best.shortDescription,
    genres: best.primaryGenreName ? [best.primaryGenreName] : undefined,
    runtimeMinutes: best.trackTimeMillis ? Math.round(best.trackTimeMillis / 60000) : undefined,
    trailerUrl: best.previewUrl,
    resolved: true,
  };
}

const similarCache = new Map<
  string,
  {
    referenceTitle: string;
    referenceSlug: string;
    items: (ResolvedPosterMeta & { title: string; year?: number; slug: string })[];
  }
>();

async function resolveLetterboxdSlugForTitle(
  queryTitle: string,
): Promise<{ slug: string; canonicalTitle: string } | null> {
  // 1. Query Wikidata in both DE & EN and gather all film candidates, then rank by sitelinks (global fame!)
  const fetchEntities = async (lang: 'de' | 'en') => {
    try {
      const res = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
          queryTitle,
        )}&language=${lang}&format=json&limit=8`,
        { headers: { 'User-Agent': 'KinoVault/1.0 (local-watchlist-app)' } },
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        search?: { id: string; label?: string; description?: string }[];
      };
      return (json.search ?? []).filter(
        (it) =>
          /^Q\d+$/.test(it.id) &&
          it.description &&
          /\b(film|movie|spielfilm|komödie|thriller|horrorfilm|animationsfilm|actionfilm|drama)\b/i.test(
            it.description,
          ),
      );
    } catch {
      return [];
    }
  };

  const [deEntities, enEntities] = await Promise.all([fetchEntities('de'), fetchEntities('en')]);
  const qids = Array.from(new Set([...deEntities, ...enEntities].map((e) => e.id))).slice(0, 8);

  if (qids.length > 0) {
    try {
      const valuesClause = qids.map((id) => `wd:${id}`).join(' ');
      const sparql = `
        SELECT ?item ?slug ?enLabel ?deLabel ?sitelinks WHERE {
          VALUES ?item { ${valuesClause} }
          ?item wdt:P6127 ?slug.
          OPTIONAL { ?item wikibase:sitelinks ?sitelinks. }
          OPTIONAL { ?item rdfs:label ?enLabel. FILTER(LANG(?enLabel)="en") }
          OPTIONAL { ?item rdfs:label ?deLabel. FILTER(LANG(?deLabel)="de") }
        }
        ORDER BY DESC(?sitelinks)
        LIMIT 1
      `;
      const wdRes = await fetch(
        `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
        {
          headers: {
            'User-Agent': 'KinoVault/1.0 (local-watchlist-app)',
            Accept: 'application/sparql-results+json',
          },
        },
      );
      if (wdRes.ok) {
        const wdJson = (await wdRes.json()) as {
          results?: { bindings?: Record<string, { value: string }>[] };
        };
        const row = wdJson.results?.bindings?.[0];
        if (row?.slug?.value) {
          return {
            slug: row.slug.value,
            canonicalTitle: row.deLabel?.value || row.enLabel?.value || queryTitle,
          };
        }
      }
    } catch {
      // Fall through to direct slugification
    }
  }

  // 2. Direct slug fallback
  const directSlug = queryTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return directSlug ? { slug: directSlug, canonicalTitle: queryTitle } : null;
}

function cleanWikiTitleForSearch(rawTitle: string): { title: string; year?: number } {
  const yearMatch = rawTitle.match(/\((\d{4})\s+(?:film|TV series|television series|miniseries)\)$/i);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : undefined;
  const title = rawTitle
    .replace(/\s*\((?:\d{4}\s+)?(?:film|TV series|television series|miniseries|American TV series|British TV series)\)\s*$/i, '')
    .trim();
  return { title, year };
}

function scoreWikiCategory(catName: string, mediaType: 'movie' | 'tv'): number {
  const lower = catName.toLowerCase();
  // Exclude maintenance, technical, generic nationality/decade/studio/award categories
  if (
    /^(articles|all |commons|short description|use |pages |cs1|webarchive|wikipedia|wikidata|imdb|album|soundtrack|films shot in|films scored by|films edited by|films with screenplays|films produced by|english-language|american films|british films|german films|french films|japanese films|american television|british television|\d{4}s? films|\d{4}s? television|\d{4}s? american|\d{4}s? english|columbia pictures|warner bros|universal pictures|paramount pictures|20th century|walt disney|netflix original|lists of)/i.test(
      lower,
    )
  ) {
    return 0;
  }
  if (/(missing|lacking|needing|stub|disambiguation|redirects)/i.test(lower)) return 0;

  // High-value thematic / subgenre / plot categories
  if (
    mediaType === 'movie' &&
    /^(films about|american .*comedy films|buddy comedy|slapstick comedy|road comedy|romantic comedy|teen comedy|black comedy|satirical|heist|psychological thriller|time travel|coming-of-age|survival|monster|superhero|sci-fi|science fiction|cyberpunk|mystery|slasher|martial arts|sports|musical|biographical|war|fantasy|animation|animated)/i.test(
      lower,
    )
  ) {
    return 3;
  }
  if (
    mediaType === 'tv' &&
    /^(television series about|american .*comedy television|sitcoms|crime television|science fiction television|thriller television|mystery television|animated television|teen drama|medical drama|legal drama|workplace comedy)/i.test(
      lower,
    )
  ) {
    return 3;
  }
  if (/^(films directed by|television series created by|happy madison|blumhouse|a24|pixar|studio ghibli)/i.test(lower)) {
    return 2.5;
  }
  if (/(comedy films|thriller films|horror films|drama films|action films|adventure films|television series)/i.test(lower)) {
    // Broad single-genre categories are lower priority
    return 1;
  }
  return 0;
}

function formatCategoryLabelDe(catName: string): string {
  return catName
    .replace(/^Category:/i, '')
    .replace(/\bAmerican\b/gi, '')
    .replace(/\bEnglish-language\b/gi, '')
    .replace(/\b\d{4}s?\b/g, '')
    .replace(/\b(films|television series)\b/gi, '')
    .replace(/^Films directed by\s+/i, 'Regie: ')
    .replace(/^Films about\s+/i, 'Thema: ')
    .replace(/^Television series about\s+/i, 'Thema: ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DARK_GENRE_KEYWORDS = ['thriller', 'horror', 'crime', 'krimi', 'war', 'krieg'];

function hasDarkToneGenre(genres: string[]): boolean {
  return genres.some((g) => DARK_GENRE_KEYWORDS.some((kw) => g.toLowerCase().includes(kw)));
}

async function fetchResearchedSimilarTitles(params: {
  title: string;
  slug?: string;
  mediaType?: 'movie' | 'tv';
  country?: string;
  language?: 'de' | 'en';
  tmdbKey?: string;
  limit?: number;
}): Promise<{
  referenceTitle: string;
  referenceSlug: string;
  referenceOverview?: string;
  referenceGenres?: string[];
  items: (ServerDiscoverItem & { slug: string; matchReason?: string })[];
}> {
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 12);
  const country = (params.country || 'DE').toUpperCase();
  const language = params.language === 'en' ? 'en' : params.language === 'de' ? 'de' : country === 'DE' ? 'de' : 'en';
  const cacheKey = `research:${params.mediaType ?? 'any'}:${country}:${language}:${params.tmdbKey?.trim() ? 'tmdb1' : 'tmdb0'}:${params.title.toLowerCase()}:${params.slug ?? ''}:${limit}`;
  const cached = similarCache.get(cacheKey);
  if (cached) return cached as unknown as ReturnType<typeof fetchResearchedSimilarTitles>;

  // 1. Research the reference title via JustWatch GraphQL (plot, genres, year, tmdbId)
  const objectTypes: ('MOVIE' | 'SHOW')[] =
    params.mediaType === 'tv' ? ['SHOW'] : params.mediaType === 'movie' ? ['MOVIE'] : ['MOVIE', 'SHOW'];
  const refJw = await runJustWatchDiscoverGraphql({
    country,
    language,
    objectTypes,
    searchQuery: params.title,
    first: 5,
  });

  const targetNorm = normalizeSimpleTitle(params.title);
  const refItem =
    refJw.items.find(
      (it) =>
        normalizeSimpleTitle(it.title) === targetNorm ||
        normalizeSimpleTitle(it.originalTitle) === targetNorm,
    ) || refJw.items[0];

  const refTitle = refItem?.originalTitle || refItem?.title || params.title;
  const refDisplayTitle = refItem?.title || params.title;
  const refYear = refItem?.year;
  const refMediaType: 'movie' | 'tv' = refItem?.mediaType || params.mediaType || 'movie';
  const refGenres = refItem?.genres ?? [];
  const refIsLightComedy =
    refGenres.some((g) => /komödie|comedy/i.test(g)) && !hasDarkToneGenre(refGenres);

  const candidateScores = new Map<
    string,
    { title: string; year?: number; score: number; reasons: Set<string>; tmdbId?: number }
  >();

  const addCandidate = (title: string, score: number, reason: string, year?: number, tmdbId?: number) => {
    const norm = normalizeSimpleTitle(title);
    if (!norm || norm === targetNorm || norm === normalizeSimpleTitle(refDisplayTitle)) return;
    if (/^(list of|category:|file:|portal:)/i.test(title)) return;
    if (/\(soundtrack\)/i.test(title)) return;
    const existing = candidateScores.get(norm);
    if (existing) {
      existing.score += score;
      if (reason) existing.reasons.add(reason);
      if (!existing.year && year) existing.year = year;
      if (!existing.tmdbId && tmdbId) existing.tmdbId = tmdbId;
    } else {
      candidateScores.set(norm, {
        title,
        year,
        score,
        reasons: new Set(reason ? [reason] : []),
        tmdbId,
      });
    }
  };

  // 2. Optional TMDB /recommendations if user has a TMDB API key
  if (params.tmdbKey?.trim() && refItem?.tmdbId) {
    try {
      const tmdbPath = refMediaType === 'tv' ? 'tv' : 'movie';
      const tmdbUrl = `https://api.themoviedb.org/3/${tmdbPath}/${refItem.tmdbId}/recommendations?api_key=${encodeURIComponent(
        params.tmdbKey.trim(),
      )}&language=${country === 'DE' ? 'de-DE' : 'en-US'}&page=1`;
      const tmdbRes = await fetch(tmdbUrl, { signal: AbortSignal.timeout(5000) });
      if (tmdbRes.ok) {
        const tmdbJson = (await tmdbRes.json()) as {
          results?: { id: number; title?: string; name?: string; release_date?: string; first_air_date?: string }[];
        };
        for (const [idx, r] of (tmdbJson.results ?? []).slice(0, 10).entries()) {
          const t = (r.title || r.name || '').trim();
          const yr = Number.parseInt((r.release_date || r.first_air_date || '').slice(0, 4), 10);
          if (t) {
            addCandidate(t, 10 - idx * 0.4, 'TMDB-Empfehlung', Number.isFinite(yr) ? yr : undefined, r.id);
          }
        }
      }
    } catch {
      // Ignore TMDB failure and continue with Wikipedia research
    }
  }

  // 3. Research on Wikipedia: fetch article categories (subgenres, themes, director) & cross-match
  try {
    const searchQuery = `${refTitle} ${refYear ? refYear : ''} ${refMediaType === 'tv' ? 'television series' : 'film'}`.trim();
    const wikiSearchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      searchQuery,
    )}&format=json&srlimit=5`;
    const wikiSearchRes = await fetch(wikiSearchUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });

    if (wikiSearchRes.ok) {
      const wikiSearchJson = (await wikiSearchRes.json()) as {
        query?: { search?: { title: string; snippet?: string }[] };
      };
      const pages = wikiSearchJson.query?.search ?? [];
      const bestPage =
        pages.find((p) => {
          const clean = cleanWikiTitleForSearch(p.title);
          return normalizeSimpleTitle(clean.title) === normalizeSimpleTitle(refTitle);
        }) || pages[0];

      if (bestPage?.title) {
        const catRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
            bestPage.title,
          )}&prop=categories&cllimit=60&format=json`,
          { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(5000) },
        );
        if (catRes.ok) {
          const catJson = (await catRes.json()) as {
            query?: { pages?: Record<string, { categories?: { title: string }[] }> };
          };
          const pageObj = Object.values(catJson.query?.pages ?? {})[0];
          const rawCats = (pageObj?.categories ?? []).map((c) => c.title.replace(/^Category:/i, ''));

          const rankedCats = rawCats
            .map((name) => ({ name, weight: scoreWikiCategory(name, refMediaType) }))
            .filter((c) => c.weight > 0)
            .sort((a, b) => b.weight - a.weight)
            .slice(0, 5);

          await Promise.all(
            rankedCats.map(async (cat) => {
              try {
                const memRes = await fetch(
                  `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(
                    `Category:${cat.name}`,
                  )}&cmlimit=100&cmtype=page&format=json`,
                  { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(5000) },
                );
                if (!memRes.ok) return;
                const memJson = (await memRes.json()) as {
                  query?: { categorymembers?: { title: string }[] };
                };
                const label = formatCategoryLabelDe(cat.name);
                for (const m of memJson.query?.categorymembers ?? []) {
                  const cleaned = cleanWikiTitleForSearch(m.title);
                  if (!cleaned.title) continue;
                  addCandidate(cleaned.title, cat.weight, label, cleaned.year);
                }
              } catch {
                // Ignore individual category fetch failure
              }
            }),
          );
        }
      }
    }
  } catch {
    // Ignore Wikipedia network failure
  }

  // 4. Hydrate top scored candidates via JustWatch GraphQL, apply tone-clash filter, then rank by relevance + popularity
  const topCandidates = Array.from(candidateScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  const hydrated: (ServerDiscoverItem & { slug: string; matchReason?: string; _rankScore: number })[] = [];
  const seenJwIds = new Set<string>();

  for (let i = 0; i < topCandidates.length && hydrated.length < Math.max(limit * 2, 16); i += 5) {
    const batch = topCandidates.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (cand) => {
        const res = await runJustWatchDiscoverGraphql({
          country,
          language,
          objectTypes: [refMediaType === 'tv' ? 'SHOW' : 'MOVIE'],
          searchQuery: cand.title,
          first: 3,
        });
        const candNorm = normalizeSimpleTitle(cand.title);
        const match =
          res.items.find(
            (it) =>
              (normalizeSimpleTitle(it.originalTitle) === candNorm ||
                normalizeSimpleTitle(it.title) === candNorm) &&
              (!cand.year || !it.year || Math.abs(it.year - cand.year) <= 1),
          ) ||
          res.items.find(
            (it) =>
              normalizeSimpleTitle(it.originalTitle) === candNorm ||
              normalizeSimpleTitle(it.title) === candNorm,
          ) ||
          res.items[0];

        if (!match) return null;
        if (normalizeSimpleTitle(match.title) === targetNorm || normalizeSimpleTitle(match.originalTitle) === targetNorm) {
          return null;
        }
        // Tone-clash guard: never suggest dark thriller/horror/crime/war for a light comedy!
        if (refIsLightComedy && hasDarkToneGenre(match.genres)) {
          return null;
        }
        // Genre-sanity guard: if reference has genres, require at least 1 meaningful genre overlap
        const meaningfulRefGenres = refGenres
          .map((g) => g.toLowerCase())
          .filter((g) => !g.includes('produziert in'));
        let genreOverlapCount = 0;
        if (meaningfulRefGenres.length > 0 && match.genres.length > 0) {
          const matchGenresLower = match.genres.map((g) => g.toLowerCase());
          genreOverlapCount = meaningfulRefGenres.filter((rg) =>
            matchGenresLower.some((mg) => mg === rg || mg.includes(rg) || rg.includes(mg)),
          ).length;
          if (genreOverlapCount === 0) return null;
        }
        // Format-sanity guard: don't recommend documentaries or anime/animation for live-action scripted titles unless ref has them
        if (
          !refGenres.some((g) => /doku|documentary/i.test(g)) &&
          match.genres.some((g) => /doku|documentary/i.test(g))
        ) {
          return null;
        }
        const votesBoost = match.imdbVotes ? Math.log10(Math.max(match.imdbVotes, 10)) * 3 : 0;
        const ratingBoost = match.imdbScore || match.tmdbScore || 6.2;
        const rankScore = cand.score * 6 + genreOverlapCount * 5 + votesBoost + ratingBoost;
        const reasonParts = Array.from(cand.reasons).filter(Boolean).slice(0, 3);
        return {
          ...match,
          slug: params.slug || '',
          matchReason: reasonParts.length > 0 ? reasonParts.join(' · ') : `Ähnlich wie ${refDisplayTitle}`,
          _rankScore: rankScore,
        };
      }),
    );

    for (const item of results) {
      if (!item || seenJwIds.has(item.id)) continue;
      seenJwIds.add(item.id);
      hydrated.push(item);
    }
  }

  const rankedItems = hydrated
    .sort((a, b) => b._rankScore - a._rankScore)
    .slice(0, limit)
    .map(({ _rankScore: _omit, ...rest }) => rest);

  const output = {
    referenceTitle: refDisplayTitle,
    referenceSlug: params.slug || '',
    referenceOverview: refItem?.overview,
    referenceGenres: refGenres,
    items: rankedItems,
  };

  if (output.items.length > 0) {
    similarCache.set(cacheKey, output as unknown as typeof similarCache extends Map<string, infer V> ? V : never);
  }
  return output;
}

async function fetchLetterboxdSimilarFilms(
  slug: string,
  referenceTitle: string,
  limit = 10,
): Promise<{
  referenceTitle: string;
  referenceSlug: string;
  items: (ResolvedPosterMeta & { title: string; year?: number; slug: string })[];
}> {
  const cleanSlug = slug.trim().replace(/^\/+|\/+$/g, '');
  const cacheKey = `${cleanSlug}|${limit}`;
  const cached = similarCache.get(cacheKey);
  if (cached) return cached;

  const simRes = await fetch(`https://letterboxd.com/film/${encodeURIComponent(cleanSlug)}/similar/`, {
    redirect: 'follow',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  if (!simRes.ok) {
    return { referenceTitle, referenceSlug: cleanSlug, items: [] };
  }

  const html = await simRes.text();
  const parsed = parseWatchlistHtml(html);

  // Exclude the reference film itself and take top N candidates
  const candidates = parsed.items
    .filter((it) => it.slug !== cleanSlug)
    .slice(0, Math.min(limit, 12));

  // Hydrate posters, ratings, genres, directors, runtimes in parallel batches of 5!
  const hydrated: (ResolvedPosterMeta & { title: string; year?: number; slug: string })[] = [];
  for (let i = 0; i < candidates.length; i += 5) {
    const batch = candidates.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (c) => {
        const meta = await resolveFromLetterboxdPage(c.letterboxdUrl);
        return {
          ...(meta ?? { resolved: false }),
          title: c.title,
          year: c.year,
          slug: c.slug,
          posterUrl: meta?.posterUrl || c.posterUrl,
          letterboxdUrl: meta?.letterboxdUrl || c.letterboxdUrl,
        };
      }),
    );
    hydrated.push(...results);
  }

  const output = {
    referenceTitle,
    referenceSlug: cleanSlug,
    items: hydrated,
  };
  if (hydrated.length > 0) {
    similarCache.set(cacheKey, output);
  }
  return output;
}

async function resolveFromTvMaze(title: string, year?: number, preferAnime = false): Promise<ResolvedPosterMeta | null> {
  return fetchTvMazeSeriesStructure({ title, year, preferAnime });
}

function normalizeSimpleTitle(raw?: string | null): string {
  return (raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

async function fetchTvMazeSeriesStructure(params: {
  tvmazeId?: number;
  title?: string;
  year?: number;
  preferAnime?: boolean;
}): Promise<ResolvedPosterMeta | null> {
  try {
    let showId = params.tvmazeId && Number.isFinite(params.tvmazeId) ? params.tvmazeId : undefined;

    if (!showId && params.title) {
      const searchRes = await fetch(
        `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(params.title)}`,
        { headers: { 'User-Agent': USER_AGENT } },
      );
      if (!searchRes.ok) return null;
      const rows = (await searchRes.json()) as {
        score?: number;
        show: {
          id: number;
          name: string;
          type?: string;
          language?: string;
          premiered?: string;
          genres?: string[];
        };
      }[];
      if (rows.length === 0) return null;

      const targetNorm = normalizeSimpleTitle(params.title);
      const todayStr = new Date().toISOString().slice(0, 10);

      let bestId: number | undefined;
      let bestScore = -Infinity;

      for (const row of rows.slice(0, 10)) {
        const s = row.show;
        const sNorm = normalizeSimpleTitle(s.name);
        const isAnim =
          s.type === 'Animation' || (s.genres ?? []).some((g) => g.toLowerCase() === 'anime');
        const sYear = s.premiered ? Number.parseInt(s.premiered.slice(0, 4), 10) : undefined;
        const isUnreleasedFuture = Boolean(s.premiered && s.premiered > todayStr);

        let score = (row.score ?? 0) * 10;
        if (sNorm === targetNorm) score += 40;
        else if (sNorm.startsWith(targetNorm) || targetNorm.startsWith(sNorm)) score += 16;

        if (params.preferAnime) {
          score += isAnim ? 35 : -35;
          if (s.language === 'Japanese') score += 12;
        } else {
          // For standard TV, avoid picking an anime remake/original when a live-action matches
          if (isAnim && params.year && sYear && Math.abs(sYear - params.year) > 3) score -= 25;
        }

        if (params.year && sYear) {
          const diff = Math.abs(sYear - params.year);
          if (diff === 0) score += 35;
          else if (diff <= 1) score += 20;
          else if (diff <= 3) score += 5;
          else score -= Math.min(40, diff * 2);
        }

        if (isUnreleasedFuture && !params.year) score -= 20;

        if (score > bestScore) {
          bestScore = score;
          bestId = s.id;
        }
      }
      showId = bestId;
    }

    if (!showId) return null;

    const res = await fetch(`https://api.tvmaze.com/shows/${showId}?embed=episodes`, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) return null;

    const show = (await res.json()) as {
      id?: number;
      image?: { original?: string; medium?: string };
      summary?: string;
      genres?: string[];
      averageRuntime?: number;
      runtime?: number;
      rating?: { average?: number };
      externals?: { imdb?: string | null };
      _embedded?: {
        episodes?: {
          season?: number;
          number?: number | null;
          airdate?: string | null;
          runtime?: number | null;
          type?: string;
        }[];
      };
    };

    const todayStr = new Date().toISOString().slice(0, 10);
    const allNumbered = (show._embedded?.episodes ?? []).filter(
      (ep) =>
        typeof ep.season === 'number' &&
        ep.season > 0 &&
        ep.number !== null &&
        ep.type !== 'insignificant_special',
    );

    // Prefer already-aired episodes so TBA / unreleased future seasons don't skew counts
    const airedOnly = allNumbered.filter((ep) => Boolean(ep.airdate && ep.airdate <= todayStr));
    const rawEpisodes = airedOnly.length > 0 ? airedOnly : allNumbered;

    const seasonMap = new Map<number, number>();
    const runtimes: number[] = [];
    for (const ep of rawEpisodes) {
      const s = ep.season!;
      seasonMap.set(s, (seasonMap.get(s) ?? 0) + 1);
      if (typeof ep.runtime === 'number' && ep.runtime > 0) {
        runtimes.push(ep.runtime);
      }
    }

    const sortedEntries = Array.from(seasonMap.entries()).sort((a, b) => a[0] - b[0]);
    const isYearIndexed = sortedEntries.length > 0 && sortedEntries[0][0] >= 1950;
    const sortedSeasons = sortedEntries.map(([, count]) => count);

    const totalEpisodes = sortedSeasons.reduce((sum, n) => sum + n, 0);
    const avgEpRuntime =
      runtimes.length > 0
        ? Math.round(runtimes.reduce((sum, n) => sum + n, 0) / runtimes.length)
        : show.averageRuntime ?? show.runtime ?? undefined;

    const img = show.image?.original || show.image?.medium;
    return {
      posterUrl: img,
      backdropUrl: show.image?.original,
      overview: show.summary ? show.summary.replace(/<[^>]+>/g, '').trim() : undefined,
      genres: show.genres?.slice(0, 4),
      runtimeMinutes: avgEpRuntime,
      episodes: totalEpisodes > 0 ? totalEpisodes : undefined,
      // For year-indexed continuous anime on TVMaze (e.g. One Piece 1999..2026), keep episodes cumulative instead of fake year-seasons
      seasons: isYearIndexed ? 1 : sortedSeasons.length > 0 ? sortedSeasons.length : undefined,
      seasonEpisodes: isYearIndexed ? undefined : sortedSeasons.length > 0 ? sortedSeasons : undefined,
      communityRating: show.rating?.average ?? undefined,
      imdbId: show.externals?.imdb || undefined,
      tvmazeId: show.id,
      resolved: Boolean(img || totalEpisodes > 0),
    };
  } catch {
    return null;
  }
}

interface AniListNodeCore {
  id: number;
  type?: string;
  format?: string;
  status?: string;
  episodes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  genres?: string[];
  title?: { english?: string | null; romaji?: string | null };
  coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string;
  startDate?: { year?: number; month?: number; day?: number };
  nextAiringEpisode?: { episode?: number; airingAt?: number } | null;
  relations?: {
    edges?: {
      relationType?: string;
      node?: AniListNodeCore;
    }[];
  };
}

const ANILIST_CORE_FIELDS = `
  id type format status episodes duration
  title { english romaji }
  startDate { year month day }
  nextAiringEpisode { episode airingAt }
`;

function resolveAniListEpisodeCount(node: AniListNodeCore): number | null {
  if (typeof node.episodes === 'number' && node.episodes > 0) return node.episodes;
  if (node.nextAiringEpisode?.episode && node.nextAiringEpisode.episode > 1) {
    return node.nextAiringEpisode.episode - 1;
  }
  return null;
}

function getTitlePrefixTokens(node: AniListNodeCore): string[] {
  const tokens: string[] = [];
  for (const raw of [node.title?.english, node.title?.romaji]) {
    if (!raw) continue;
    const stripped = raw
      .replace(/[\s:\-–—]*(?:the\s+)?final\s+season.*$/i, '')
      .replace(/[\s:\-–—]*(?:season|staffel|series)\s*\d+.*$/i, '')
      .replace(/[\s:\-–—]*\d+(?:st|nd|rd|th)\s+(?:season|cour|part).*$/i, '')
      .replace(/[\s:\-–—]*(?:part|cour)\s*(?:\d+|i{1,3}|iv|v)\b.*$/i, '')
      .replace(/[\s:\-–—]+(?:ii|iii|iv|v|\d+)$/i, '')
      .trim();
    const norm = normalizeSimpleTitle(stripped);
    if (norm.length >= 3) tokens.push(norm);
    // Also keep main title before colon (e.g. "Demon Slayer", "Bleach", "Naruto")
    const beforeColon = stripped.split(/[:\-–—]/)[0]?.trim();
    const colonNorm = normalizeSimpleTitle(beforeColon);
    if (colonNorm.length >= 4 && colonNorm !== norm) tokens.push(colonNorm);
  }
  return Array.from(new Set(tokens));
}

function isSameAnimeFranchiseChain(anchorTokens: string[], candidate: AniListNodeCore): boolean {
  if (anchorTokens.length === 0) return true;
  const candTitles = [candidate.title?.english, candidate.title?.romaji]
    .map(normalizeSimpleTitle)
    .filter((t) => t.length >= 3);
  if (candTitles.length === 0) return false;

  for (const anchor of anchorTokens) {
    for (const cand of candTitles) {
      if (cand === anchor || cand.startsWith(anchor) || anchor.startsWith(cand)) {
        return true;
      }
    }
  }
  return false;
}

async function queryAniListNodeDeep(variables: {
  id?: number;
  search?: string;
  year?: number;
}): Promise<AniListNodeCore | null> {
  try {
    // Fetch 2 levels of PREQUEL/SEQUEL relations in ONE single HTTP request (avoids AniList 429 rate limits!)
    const fieldsBlock = `
      ${ANILIST_CORE_FIELDS}
      averageScore genres popularity
      coverImage { extraLarge large } bannerImage
      relations {
        edges {
          relationType
          node {
            ${ANILIST_CORE_FIELDS}
            relations {
              edges {
                relationType
                node {
                  ${ANILIST_CORE_FIELDS}
                }
              }
            }
          }
        }
      }
    `;

    if (variables.id) {
      const query = `query ($id: Int) {
        Media(id: $id, type: ANIME, isAdult: false) {
          ${fieldsBlock}
        }
      }`;
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { id: variables.id } }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: { Media?: AniListNodeCore } };
      return json.data?.Media ?? null;
    }

    if (!variables.search) return null;

    // For title search: fetch top 6 by POPULARITY_DESC and pick best TV series (avoids 1-min ONA shorts like Frieren mini-anime and prefers HxH 2011 unless year=1999 is passed!)
    const query = `query ($search: String) {
      Page(page: 1, perPage: 6) {
        media(search: $search, type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
          ${fieldsBlock}
        }
      }
    }`;

    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: variables.search } }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { Page?: { media?: (AniListNodeCore & { popularity?: number })[] } };
    };
    const candidates = json.data?.Page?.media ?? [];
    if (candidates.length === 0) return null;

    const targetNorm = normalizeSimpleTitle(variables.search);
    const wantsMovie = /\b(movie|film)\b/i.test(variables.search);

    let best: AniListNodeCore = candidates[0];
    let bestScore = -Infinity;

    for (let idx = 0; idx < candidates.length; idx++) {
      const c = candidates[idx];
      let score = (6 - idx) * 10; // Base popularity rank

      if (wantsMovie) {
        if (c.format === 'MOVIE') score += 45;
      } else {
        if (c.format === 'TV') score += 50;
        else if (c.format === 'ONA' && (c.duration ?? 0) >= 15) score += 20;
        else if (c.format === 'ONA' || c.format === 'TV_SHORT' || c.format === 'SPECIAL') score -= 45;
        else if (c.format === 'MOVIE') score -= 25;
      }

      if ((c.duration ?? 24) < 8 && !wantsMovie) score -= 40; // Penalize 1-min mini-shorts

      const titles = [c.title?.english, c.title?.romaji]
        .map((raw) => normalizeSimpleTitle((raw ?? '').replace(/\s*\(\d{4}\)\s*$/, '')))
        .filter(Boolean);
      if (titles.some((t) => t === targetNorm)) score += 25;
      else if (titles.some((t) => t.startsWith(targetNorm) || targetNorm.startsWith(t))) score += 12;

      if (variables.year && c.startDate?.year) {
        const diff = Math.abs(c.startDate.year - variables.year);
        if (diff === 0) score += 35;
        else if (diff <= 1) score += 20;
        else score -= Math.min(30, diff * 2);
      }

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return best;
  } catch {
    return null;
  }
}

async function fetchAniListSeriesStructure(params: {
  anilistId?: number;
  title?: string;
  year?: number;
}): Promise<ResolvedPosterMeta | null> {
  const start =
    params.anilistId && Number.isFinite(params.anilistId)
      ? await queryAniListNodeDeep({ id: params.anilistId })
      : params.title
        ? await queryAniListNodeDeep({ search: params.title, year: params.year })
        : null;

  if (!start) {
    // Graceful fallback to TVMaze Animation if AniList is unavailable or rate-limited
    return params.title
      ? fetchTvMazeSeriesStructure({ title: params.title, year: params.year, preferAnime: true })
      : null;
  }

  const isValidSeasonNode = (node: AniListNodeCore): boolean => {
    if (node.type && node.type !== 'ANIME') return false;
    if (node.status === 'NOT_YET_RELEASED') return false;
    const epCount = resolveAniListEpisodeCount(node);
    if (node.format === 'TV') return true;
    // Allow full ONA seasons (e.g. Netflix 10+ ep seasons), NEVER 1-episode ONA specials/prequels!
    if (node.format === 'ONA' && epCount !== null && epCount >= 6) return true;
    if (node.format === 'TV_SHORT' && start.format === 'TV_SHORT') return true;
    return false;
  };

  const anchorTokens = getTitlePrefixTokens(start);
  const visited = new Map<number, { episodes: number; duration?: number; sortKey: number }>();
  const dateKey = (d?: { year?: number; month?: number; day?: number }) =>
    (d?.year ?? 9999) * 10000 + (d?.month ?? 1) * 100 + (d?.day ?? 1);

  const registerNode = (node: AniListNodeCore) => {
    const epCount = resolveAniListEpisodeCount(node);
    if (epCount !== null && epCount > 0 && !visited.has(node.id)) {
      visited.set(node.id, {
        episodes: epCount,
        duration: node.duration ?? undefined,
        sortKey: dateKey(node.startDate),
      });
    }
  };

  if (isValidSeasonNode(start)) {
    registerNode(start);
  }

  // Traverse inline 2-level relations first; only make up to 2 extra deep calls for 5+ season franchises
  const expandedIds = new Set<number>([start.id]);
  const frontierIds: number[] = [];

  const walkInline = (node: AniListNodeCore, depth: number) => {
    for (const edge of node.relations?.edges ?? []) {
      const rel = edge.relationType;
      const target = edge.node;
      if (!target || (rel !== 'PREQUEL' && rel !== 'SEQUEL')) continue;
      if (!isValidSeasonNode(target)) continue;
      if (!isSameAnimeFranchiseChain(anchorTokens, target)) continue;

      registerNode(target);
      if (target.relations?.edges && depth < 2) {
        expandedIds.add(target.id);
        walkInline(target, depth + 1);
      } else if (!expandedIds.has(target.id)) {
        frontierIds.push(target.id);
      }
    }
  };

  if (isValidSeasonNode(start)) {
    walkInline(start, 0);
  }

  let extraFetches = 0;
  const MAX_EXTRA_FETCHES = 4;
  while (frontierIds.length > 0 && extraFetches < MAX_EXTRA_FETCHES) {
    const nextId = frontierIds.shift()!;
    if (expandedIds.has(nextId)) continue;
    expandedIds.add(nextId);
    extraFetches++;
    const deep = await queryAniListNodeDeep({ id: nextId });
    if (deep) {
      walkInline(deep, 0);
    }
  }

  const orderedSeasons = Array.from(visited.values()).sort((a, b) => a.sortKey - b.sortKey);
  let seasonEpisodes: number[] | undefined =
    orderedSeasons.length > 0 ? orderedSeasons.map((s) => s.episodes) : undefined;
  let totalEpisodes: number | undefined =
    seasonEpisodes && seasonEpisodes.length > 0
      ? seasonEpisodes.reduce((sum, n) => sum + n, 0)
      : resolveAniListEpisodeCount(start) ?? undefined;
  let seasonsCount: number | undefined =
    seasonEpisodes && seasonEpisodes.length > 0 ? seasonEpisodes.length : undefined;

  // Fallback to TVMaze Animation for ongoing anime with null episodes & null nextAiringEpisode (e.g. Detective Conan, hiatus One Piece)
  if (!totalEpisodes && start.format === 'TV') {
    const fallbackTitle = start.title?.english || start.title?.romaji || params.title;
    if (fallbackTitle) {
      const tvFallback = await fetchTvMazeSeriesStructure({
        title: fallbackTitle,
        year: start.startDate?.year ?? params.year,
        preferAnime: true,
      });
      if (tvFallback?.episodes && tvFallback.episodes > 0) {
        totalEpisodes = tvFallback.episodes;
        seasonsCount = tvFallback.seasons ?? 1;
        seasonEpisodes = tvFallback.seasonEpisodes;
      }
    }
  }

  const durations = orderedSeasons
    .map((s) => s.duration)
    .filter((d): d is number => typeof d === 'number' && d > 0);
  const avgDuration =
    durations.length > 0
      ? Math.round(durations.reduce((sum, n) => sum + n, 0) / durations.length)
      : start.duration ?? 24;

  const img = start.coverImage?.extraLarge || start.coverImage?.large;
  return {
    posterUrl: img,
    backdropUrl: start.bannerImage || img,
    genres: start.genres?.slice(0, 4),
    runtimeMinutes: avgDuration,
    episodes: totalEpisodes,
    seasons: seasonsCount,
    seasonEpisodes: seasonEpisodes && seasonEpisodes.length > 1 ? seasonEpisodes : seasonEpisodes,
    communityRating: start.averageScore ? Number((start.averageScore / 10).toFixed(1)) : undefined,
    ratings: start.averageScore
      ? {
          anilist: {
            source: 'anilist',
            value: start.averageScore,
            displayValue: `${start.averageScore}%`,
            normalized10: Number((start.averageScore / 10).toFixed(1)),
            url: `https://anilist.co/anime/${start.id}`,
          },
        }
      : undefined,
    anilistId: start.id,
    resolved: Boolean(img || totalEpisodes),
  };
}

async function resolveFromAniList(title: string): Promise<ResolvedPosterMeta | null> {
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query ($search: String) {
          Media(search: $search, type: ANIME, isAdult: false) {
            id
            coverImage { extraLarge large }
            bannerImage
            averageScore
            genres
            duration
          }
        }`,
        variables: { search: title },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        Media?: {
          id: number;
          coverImage?: { extraLarge?: string; large?: string };
          bannerImage?: string;
          averageScore?: number;
          genres?: string[];
          duration?: number;
        };
      };
    };
    const m = json.data?.Media;
    const img = m?.coverImage?.extraLarge || m?.coverImage?.large;
    if (!m || !img) return null;
    return {
      posterUrl: img,
      backdropUrl: m.bannerImage || img,
      genres: m.genres?.slice(0, 4),
      runtimeMinutes: m.duration ?? 24,
      communityRating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : undefined,
      ratings: m.averageScore
        ? {
            anilist: {
              source: 'anilist',
              value: m.averageScore,
              displayValue: `${m.averageScore}%`,
              normalized10: Number((m.averageScore / 10).toFixed(1)),
              url: `https://anilist.co/anime/${m.id}`,
            },
          }
        : undefined,
      resolved: true,
    };
  } catch {
    return null;
  }
}

const PHYSICAL_RETAILER_RE = /\b(dvd|blu-?ray|thalia|hugendubel|jpc|buecher|zoxs|videobuster|mediamarkt|saturn)\b/i;

const JUSTWATCH_MONETIZATION_MAP: Record<string, ServerWatchOffer['accessType']> = {
  FREE: 'free',
  ADS: 'ads',
  FAST: 'ads',
  FLATRATE: 'flatrate',
  CINEMA: 'cinema',
  RENT: 'rent',
  BUY: 'buy',
};

interface RawJustWatchOffer {
  monetizationType?: string;
  presentationType?: string;
  standardWebURL?: string;
  package?: { clearName?: string; icon?: string };
}

function normalizeJustWatchOffers(rawOffers?: RawJustWatchOffer[]): ServerWatchOffer[] {
  const seen = new Set<string>();
  const offers: ServerWatchOffer[] = [];
  for (const o of rawOffers ?? []) {
    const clearName = o.package?.clearName?.trim();
    if (!clearName || PHYSICAL_RETAILER_RE.test(clearName)) continue;
    const accessType = o.monetizationType ? JUSTWATCH_MONETIZATION_MAP[o.monetizationType] : undefined;
    if (!accessType) continue;

    const dedupeKey = `${clearName.toLowerCase().replace(/\s+standard with ads$/i, '')}::${accessType}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const iconPath = o.package?.icon;
    const logoUrl = iconPath
      ? `https://images.justwatch.com${iconPath.replace('{profile}', 's100').replace('{format}', 'webp')}`
      : undefined;

    offers.push({
      providerName: clearName,
      accessType,
      url: o.standardWebURL,
      logoUrl,
      presentationType: o.presentationType,
    });
  }
  return offers;
}

interface ServerDiscoverItem {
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
  genres: string[];
  imdbScore?: number;
  imdbVotes?: number;
  tmdbScore?: number;
  imdbId?: string;
  tmdbId?: number;
  trailerYoutubeId?: string;
  justwatchUrl?: string;
  offers: ServerWatchOffer[];
}

interface ServerDiscoverResult {
  items: ServerDiscoverItem[];
  nextCursor: string | null;
  hasNextPage: boolean;
  source: 'justwatch' | 'tvmaze';
}

interface ServerSearchResult {
  items: ServerDiscoverItem[];
  source: 'justwatch' | 'imdb';
}

const DISCOVER_CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const discoverCache = new Map<string, { payload: ServerDiscoverResult; expiresAt: number }>();
const searchCache = new Map<string, { payload: ServerSearchResult; expiresAt: number }>();

const JUSTWATCH_GENRE_SHORTCODES: Record<string, string> = {
  action: 'act',
  'action & abenteuer': 'act',
  'action & adventure': 'act',
  abenteuer: 'act',
  adventure: 'act',
  animation: 'ani',
  anime: 'ani',
  komödie: 'cmy',
  comedy: 'cmy',
  krimi: 'crm',
  crime: 'crm',
  doku: 'doc',
  dokumentarfilm: 'doc',
  documentary: 'doc',
  drama: 'drm',
  familie: 'fml',
  family: 'fml',
  fantasy: 'fnt',
  'sci-fi & fantasy': 'fnt',
  geschichte: 'hst',
  history: 'hst',
  horror: 'hrr',
  musik: 'msc',
  music: 'msc',
  romantik: 'rma',
  romance: 'rma',
  liebesfilm: 'rma',
  'sci-fi': 'scf',
  'science fiction': 'scf',
  'science-fiction': 'scf',
  thriller: 'trl',
  mystery: 'trl',
  krieg: 'war',
  war: 'war',
  kriegsfilm: 'war',
  western: 'wsn',
};

function formatJustWatchMediaUrl(raw: string | null | undefined, profile: 's592' | 's1440'): string | undefined {
  if (!raw) return undefined;
  let path = raw.trim();
  if (!path) return undefined;
  if (path.includes('{profile}')) {
    const hasFormat = path.includes('{format}');
    path = path.replace('{profile}', profile).replace('{format}', 'webp');
    if (!hasFormat && !/\.(webp|jpg|jpeg|png)$/i.test(path)) {
      path = `${path}.webp`;
    }
  }
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  if (path.startsWith('/')) {
    return `https://images.justwatch.com${path}`;
  }
  return `https://images.justwatch.com/${path}`;
}

function formatJustWatchPosterUrl(raw?: string | null): string | undefined {
  return formatJustWatchMediaUrl(raw, 's592');
}

function formatJustWatchBackdropUrl(raw?: string | null): string | undefined {
  return formatJustWatchMediaUrl(raw, 's1440');
}

interface RawJustWatchDiscoverEdge {
  node?: {
    id?: string;
    objectId?: number;
    objectType?: string;
    content?: {
      title?: string;
      originalTitle?: string;
      originalReleaseDate?: string;
      originalReleaseYear?: number;
      shortDescription?: string;
      posterUrl?: string;
      backdrops?: { backdropUrl?: string }[];
      runtime?: number;
      fullPath?: string;
      genres?: { translation?: string }[];
      scoring?: {
        imdbScore?: number;
        imdbVotes?: number;
        tmdbScore?: number;
      };
      externalIds?: {
        imdbId?: string;
        tmdbId?: number;
      };
      clips?: {
        externalId?: string;
        provider?: string;
      }[];
    };
    offers?: RawJustWatchOffer[];
  };
}

async function runJustWatchDiscoverGraphql(opts: {
  country: string;
  language: string;
  after?: string | null;
  objectTypes: ('MOVIE' | 'SHOW')[];
  genres?: string[];
  searchQuery?: string;
  first?: number;
  minimal?: boolean;
}): Promise<{
  ok: boolean;
  items: ServerDiscoverItem[];
  nextCursor: string | null;
  hasNextPage: boolean;
}> {
  const filter: Record<string, unknown> = { objectTypes: opts.objectTypes };
  if (opts.genres && opts.genres.length > 0) {
    filter.genres = opts.genres;
  }
  if (opts.searchQuery?.trim()) {
    filter.searchQuery = opts.searchQuery.trim();
  }

  const contentSelection = opts.minimal
    ? `
        title
        originalReleaseDate
        originalReleaseYear
        shortDescription
        posterUrl
        fullPath
      `
    : `
        title
        originalTitle
        originalReleaseDate
        originalReleaseYear
        shortDescription
        posterUrl
        backdrops { backdropUrl }
        runtime
        fullPath
        genres { translation(language: $language) }
        scoring { imdbScore imdbVotes tmdbScore }
        externalIds { imdbId tmdbId }
        clips { externalId provider }
      `;

  const query = `
    query GetPopularDiscover(
      $country: Country!
      $language: Language!
      $first: Int!
      $after: String
      $filter: TitleFilter
    ) {
      popularTitles(country: $country, first: $first, after: $after, filter: $filter) {
        pageInfo {
          endCursor
          hasNextPage
        }
        edges {
          node {
            id
            objectId
            objectType
            content(country: $country, language: $language) {
              ${contentSelection}
            }
            offers(country: $country, platform: WEB) {
              monetizationType
              presentationType
              standardWebURL
              package {
                clearName
                icon
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetch('https://apis.justwatch.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify({
        operationName: 'GetPopularDiscover',
        query,
        variables: {
          country: opts.country,
          language: opts.language,
          first: opts.first ?? 20,
          after: opts.after || null,
          filter,
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { ok: false, items: [], nextCursor: null, hasNextPage: false };
    }

    const json = (await res.json()) as {
      errors?: unknown[];
      data?: {
        popularTitles?: {
          pageInfo?: { endCursor?: string | null; hasNextPage?: boolean };
          edges?: RawJustWatchDiscoverEdge[];
        };
      };
    };

    const pop = json.data?.popularTitles;
    if ((json.errors?.length && !pop?.edges?.length) || !pop) {
      return { ok: false, items: [], nextCursor: null, hasNextPage: false };
    }

    const items: ServerDiscoverItem[] = [];
    for (const edge of pop.edges ?? []) {
      const node = edge.node;
      if (!node || (node.objectType !== 'MOVIE' && node.objectType !== 'SHOW')) continue;
      const content = node.content;
      const title = content?.title?.trim();
      if (!title) continue;

      const mediaType: 'movie' | 'tv' = node.objectType === 'MOVIE' ? 'movie' : 'tv';
      const ytClip = (content?.clips ?? []).find(
        (c) => c.externalId && (!c.provider || c.provider.toUpperCase() === 'YOUTUBE'),
      );
      const tmdbId =
        typeof content?.externalIds?.tmdbId === 'number' && content.externalIds.tmdbId > 0
          ? content.externalIds.tmdbId
          : undefined;
      const objectId = node.objectId ?? 0;

      items.push({
        id: node.id || `jw-${mediaType}-${objectId || title.toLowerCase()}`,
        objectId,
        mediaType,
        title,
        originalTitle: content?.originalTitle?.trim() || undefined,
        year: content?.originalReleaseYear || undefined,
        releaseDate: content?.originalReleaseDate || undefined,
        overview: content?.shortDescription?.trim() || undefined,
        posterUrl: formatJustWatchPosterUrl(content?.posterUrl),
        backdropUrl: formatJustWatchBackdropUrl(content?.backdrops?.[0]?.backdropUrl),
        runtimeMinutes: content?.runtime && content.runtime > 0 ? content.runtime : undefined,
        genres: (content?.genres ?? [])
          .map((g) => g.translation?.trim())
          .filter((g): g is string => Boolean(g))
          .slice(0, 4),
        imdbScore:
          typeof content?.scoring?.imdbScore === 'number' && content.scoring.imdbScore > 0
            ? Number(content.scoring.imdbScore.toFixed(1))
            : undefined,
        imdbVotes:
          typeof content?.scoring?.imdbVotes === 'number' && content.scoring.imdbVotes > 0
            ? content.scoring.imdbVotes
            : undefined,
        tmdbScore:
          typeof content?.scoring?.tmdbScore === 'number' && content.scoring.tmdbScore > 0
            ? Number(content.scoring.tmdbScore.toFixed(1))
            : undefined,
        imdbId: content?.externalIds?.imdbId || undefined,
        tmdbId,
        trailerYoutubeId: ytClip?.externalId || undefined,
        justwatchUrl: content?.fullPath ? `https://www.justwatch.com${content.fullPath}` : undefined,
        offers: normalizeJustWatchOffers(node.offers),
      });
    }

    return {
      ok: true,
      items,
      nextCursor: pop.pageInfo?.endCursor ?? null,
      hasNextPage: Boolean(pop.pageInfo?.hasNextPage && pop.pageInfo?.endCursor),
    };
  } catch {
    return { ok: false, items: [], nextCursor: null, hasNextPage: false };
  }
}

async function fetchTvMazeDiscoverPage(page: number): Promise<ServerDiscoverResult> {
  const safePage = Math.max(1, page);
  const tvPage = Math.floor((safePage - 1) / 10);
  const offset = ((safePage - 1) % 10) * 20;

  try {
    const res = await fetch(`https://api.tvmaze.com/shows?page=${tvPage}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      return { items: [], nextCursor: null, hasNextPage: false, source: 'tvmaze' };
    }
    const shows = (await res.json()) as {
      id: number;
      name: string;
      premiered?: string;
      averageRuntime?: number;
      runtime?: number;
      genres?: string[];
      rating?: { average?: number };
      summary?: string;
      image?: { original?: string; medium?: string };
      network?: { name?: string } | null;
      webChannel?: { name?: string } | null;
      officialSite?: string;
    }[];

    const slice = shows.slice(offset, offset + 20);
    const items: ServerDiscoverItem[] = slice.map((s) => {
      const providerName = s.webChannel?.name || s.network?.name;
      return {
        id: `tvmaze-${s.id}`,
        objectId: s.id,
        mediaType: 'tv',
        title: s.name,
        year: s.premiered ? Number.parseInt(s.premiered.slice(0, 4), 10) : undefined,
        overview: s.summary ? s.summary.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : undefined,
        posterUrl: s.image?.original || s.image?.medium,
        runtimeMinutes: s.averageRuntime ?? s.runtime ?? 45,
        genres: (s.genres ?? []).slice(0, 4),
        tmdbScore: s.rating?.average ?? undefined,
        offers: providerName
          ? [
              {
                providerName,
                accessType: 'flatrate',
                url: s.officialSite,
              },
            ]
          : [],
      };
    });

    return {
      items,
      nextCursor: null,
      hasNextPage: shows.length > offset + 20 || shows.length >= 200,
      source: 'tvmaze',
    };
  } catch {
    return { items: [], nextCursor: null, hasNextPage: false, source: 'tvmaze' };
  }
}

async function fetchJustWatchDiscoverFeed(params: {
  kind: 'for_you' | 'movies_tv' | 'movies' | 'tv';
  country: string;
  after?: string | null;
  genres: string[];
  page: number;
}): Promise<ServerDiscoverResult> {
  const country = /^[A-Z]{2}$/.test(params.country) ? params.country : 'DE';
  const language = country === 'US' || country === 'GB' ? 'en' : 'de';
  const genreCodes = Array.from(
    new Set(
      params.genres
        .map((g) => JUSTWATCH_GENRE_SHORTCODES[g.trim().toLowerCase()])
        .filter((code): code is string => Boolean(code)),
    ),
  ).slice(0, 4);

  const objectTypes: ('MOVIE' | 'SHOW')[] =
    params.kind === 'movies'
      ? ['MOVIE']
      : params.kind === 'tv'
        ? ['SHOW']
        : ['MOVIE', 'SHOW'];

  const cacheKey = `${params.kind}|${country}|${genreCodes.join(',')}|${params.after || params.page}`;
  const cached = discoverCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  let res = await runJustWatchDiscoverGraphql({
    country,
    language,
    after: params.after,
    objectTypes,
    genres: genreCodes,
    minimal: false,
  });

  // Fallback 1: retry without genre filter if genre filtering returned error or empty
  if ((!res.ok || res.items.length === 0) && genreCodes.length > 0) {
    res = await runJustWatchDiscoverGraphql({
      country,
      language,
      after: params.after,
      objectTypes,
      minimal: false,
    });
  }

  // Fallback 2: minimal GraphQL selection set if rich schema fields fail
  if (!res.ok) {
    res = await runJustWatchDiscoverGraphql({
      country,
      language,
      after: params.after,
      objectTypes,
      minimal: true,
    });
  }

  // Fallback 3: paginated TVMaze shows if JustWatch is unreachable/blocked
  if (!res.ok || res.items.length === 0) {
    if (params.kind !== 'movies') {
      const tvFallback = await fetchTvMazeDiscoverPage(params.page);
      if (tvFallback.items.length > 0) {
        discoverCache.set(cacheKey, {
          payload: tvFallback,
          expiresAt: Date.now() + DISCOVER_CACHE_TTL_MS,
        });
      }
      return tvFallback;
    }
    return { items: [], nextCursor: null, hasNextPage: false, source: 'justwatch' };
  }

  const payload: ServerDiscoverResult = {
    items: res.items,
    nextCursor: res.nextCursor,
    hasNextPage: res.hasNextPage,
    source: 'justwatch',
  };
  discoverCache.set(cacheKey, {
    payload,
    expiresAt: Date.now() + DISCOVER_CACHE_TTL_MS,
  });
  return payload;
}

async function searchJustWatchTitles(opts: {
  query: string;
  country: string;
  language: string;
  objectTypes: ('MOVIE' | 'SHOW')[];
  limit: number;
}): Promise<ServerDiscoverItem[]> {
  let res = await runJustWatchDiscoverGraphql({
    country: opts.country,
    language: opts.language,
    objectTypes: opts.objectTypes,
    searchQuery: opts.query,
    first: opts.limit,
    minimal: false,
  });

  if (!res.ok) {
    res = await runJustWatchDiscoverGraphql({
      country: opts.country,
      language: opts.language,
      objectTypes: opts.objectTypes,
      searchQuery: opts.query,
      first: opts.limit,
      minimal: true,
    });
  }

  return res.items;
}

async function searchImdbSuggestions(
  query: string,
  objectTypes: ('MOVIE' | 'SHOW')[],
): Promise<ServerDiscoverItem[]> {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];

  try {
    const res = await fetch(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(clean)}.json`,
      {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return [];

    const json = (await res.json()) as {
      d?: {
        id?: string;
        l?: string;
        q?: string;
        qid?: string;
        s?: string;
        y?: number;
        i?: { imageUrl?: string };
      }[];
    };

    const items: ServerDiscoverItem[] = [];
    for (const entry of json.d ?? []) {
      const title = entry.l?.trim();
      if (!title || !entry.id?.startsWith('tt')) continue;

      const qid = (entry.qid ?? '').toLowerCase();
      let mediaType: 'movie' | 'tv' | null = null;
      if (qid === 'movie' || qid === 'tvmovie') {
        mediaType = 'movie';
      } else if (qid === 'tvseries' || qid === 'tvminiseries') {
        mediaType = 'tv';
      }
      if (!mediaType) continue;
      if (mediaType === 'movie' && !objectTypes.includes('MOVIE')) continue;
      if (mediaType === 'tv' && !objectTypes.includes('SHOW')) continue;

      const posterUrl = entry.i?.imageUrl
        ? entry.i.imageUrl.replace(/\._V1_\.(jpg|jpeg|png)$/i, '._V1_UX600_.$1')
        : undefined;

      items.push({
        id: `imdb-${entry.id}`,
        objectId: 0,
        mediaType,
        title,
        year: typeof entry.y === 'number' && entry.y > 1880 ? entry.y : undefined,
        overview: entry.s ? `Besetzung: ${entry.s}` : undefined,
        posterUrl,
        genres: [],
        imdbId: entry.id,
        offers: [],
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function searchCatalogTitles(params: {
  query: string;
  type: 'all' | 'movie' | 'tv';
  country: string;
  limit: number;
}): Promise<ServerSearchResult> {
  const cleanQuery = params.query.trim();
  if (!cleanQuery) return { items: [], source: 'justwatch' };

  const country = /^[A-Z]{2}$/.test(params.country) ? params.country : 'DE';
  const language = country === 'US' || country === 'GB' ? 'en' : 'de';
  const limit = Math.max(1, Math.min(params.limit, 30));
  const objectTypes: ('MOVIE' | 'SHOW')[] =
    params.type === 'movie' ? ['MOVIE'] : params.type === 'tv' ? ['SHOW'] : ['MOVIE', 'SHOW'];

  const cacheKey = `${params.type}|${country}|${limit}|${cleanQuery.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const [jwItems, imdbItems] = await Promise.all([
    searchJustWatchTitles({ query: cleanQuery, country, language, objectTypes, limit }),
    searchImdbSuggestions(cleanQuery, objectTypes),
  ]);

  const seenImdb = new Set<string>();
  const seenKeys = new Set<string>();
  const merged: ServerDiscoverItem[] = [];

  const pushUnique = (item: ServerDiscoverItem) => {
    if (item.imdbId) {
      if (seenImdb.has(item.imdbId)) return;
      seenImdb.add(item.imdbId);
    }
    const normTitle = normalizeSimpleTitle(item.title);
    const key = `${item.mediaType}|${normTitle}|${item.year ?? ''}`;
    if (normTitle && seenKeys.has(key)) return;
    if (normTitle) seenKeys.add(key);
    merged.push(item);
  };

  for (const item of jwItems) pushUnique(item);
  for (const item of imdbItems) pushUnique(item);

  const payload: ServerSearchResult = {
    items: merged.slice(0, limit),
    source: jwItems.length > 0 ? 'justwatch' : 'imdb',
  };

  if (payload.items.length > 0) {
    searchCache.set(cacheKey, {
      payload,
      expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    });
  }

  return payload;
}

async function fetchJustWatchOffers(params: {
  title: string;
  mediaType: string;
  year?: number;
  country: string;
}): Promise<{ offers: ServerWatchOffer[]; justwatchUrl?: string } | null> {
  if (!params.title.trim()) return null;
  const country = /^[A-Z]{2}$/.test(params.country) ? params.country : 'DE';
  const language = country === 'US' || country === 'GB' ? 'en' : 'de';
  const wantedObjectType = params.mediaType === 'movie' ? 'MOVIE' : 'SHOW';

  try {
    const query = `
      query GetSearchTitles($country: Country!, $language: Language!, $searchQuery: String!, $first: Int!) {
        popularTitles(
          country: $country
          first: $first
          filter: { searchQuery: $searchQuery }
        ) {
          edges {
            node {
              objectType
              content(country: $country, language: $language) {
                title
                originalReleaseYear
                fullPath
              }
              offers(country: $country, platform: WEB) {
                monetizationType
                presentationType
                standardWebURL
                package {
                  clearName
                  icon
                }
              }
            }
          }
        }
      }
    `;

    const res = await fetch('https://apis.justwatch.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify({
        operationName: 'GetSearchTitles',
        query,
        variables: { country, language, searchQuery: params.title, first: 6 },
      }),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      data?: {
        popularTitles?: {
          edges?: {
            node: {
              objectType?: string;
              content?: {
                title?: string;
                originalReleaseYear?: number;
                fullPath?: string;
              };
              offers?: {
                monetizationType?: string;
                presentationType?: string;
                standardWebURL?: string;
                package?: { clearName?: string; icon?: string };
              }[];
            };
          }[];
        };
      };
    };

    const edges = json.data?.popularTitles?.edges ?? [];
    if (edges.length === 0) return null;

    const targetNorm = normalizeSimpleTitle(params.title);
    let bestNode = edges[0].node;
    let bestScore = -Infinity;

    for (let idx = 0; idx < edges.length; idx++) {
      const n = edges[idx].node;
      let score = (6 - idx) * 8;
      if (n.objectType === wantedObjectType) score += 45;
      else score -= 30;

      const cNorm = normalizeSimpleTitle(n.content?.title);
      if (cNorm === targetNorm) score += 35;
      else if (cNorm && (cNorm.startsWith(targetNorm) || targetNorm.startsWith(cNorm))) score += 16;

      if (params.year && n.content?.originalReleaseYear) {
        const diff = Math.abs(n.content.originalReleaseYear - params.year);
        if (diff === 0) score += 40;
        else if (diff <= 1) score += 22;
        else if (diff <= 2) score += 8;
        else score -= Math.min(45, diff * 3);
      }

      if ((n.offers?.length ?? 0) > 0) score += 6;

      if (score > bestScore) {
        bestScore = score;
        bestNode = n;
      }
    }

    // Reject a wildly wrong match (wrong objectType AND year mismatch > 4 yrs)
    if (
      bestNode.objectType !== wantedObjectType &&
      params.year &&
      bestNode.content?.originalReleaseYear &&
      Math.abs(bestNode.content.originalReleaseYear - params.year) > 4
    ) {
      return null;
    }

    const offers = normalizeJustWatchOffers(bestNode.offers);

    const justwatchUrl = bestNode.content?.fullPath
      ? `https://www.justwatch.com${bestNode.content.fullPath}`
      : undefined;

    return { offers, justwatchUrl };
  } catch {
    return null;
  }
}

interface FillerApiResult {
  found: boolean;
  malId?: number;
  title?: string;
  totalEpisodes?: number;
  fillerEpisodes?: number[];
  recapEpisodes?: number[];
  source?: 'jikan';
}

interface DynamicWatchOrderEntry {
  anilistId: number;
  title: string;
  mediaType: 'anime';
  format: string;
  year?: number;
  episodes?: number;
  posterUrl?: string;
  relationType: string;
  importance: 'essential' | 'recommended' | 'optional' | 'skipable' | 'alternative';
  note: string;
}

interface WatchOrderApiResult {
  found: boolean;
  anchorTitle?: string;
  entries?: DynamicWatchOrderEntry[];
}

const fillerCache = new Map<string, FillerApiResult>();
const watchOrderCache = new Map<string, WatchOrderApiResult>();

async function fetchJikanFillerGuide(title: string, malIdParam?: number): Promise<FillerApiResult> {
  const cacheKey = `${malIdParam ?? ''}|${title.toLowerCase()}`;
  const cached = fillerCache.get(cacheKey);
  if (cached) return cached;

  try {
    let malId = malIdParam && Number.isFinite(malIdParam) ? malIdParam : undefined;
    let resolvedTitle = title;

    if (!malId && title) {
      const searchRes = await fetch(
        `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(title)}&limit=1`,
        {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (searchRes.ok) {
        const searchJson = (await searchRes.json()) as {
          data?: Array<{ mal_id?: number; title?: string; episodes?: number }>;
        };
        const hit = searchJson.data?.[0];
        if (hit?.mal_id) {
          malId = hit.mal_id;
          resolvedTitle = hit.title || resolvedTitle;
        }
      }
    }

    if (!malId) {
      const miss: FillerApiResult = { found: false };
      fillerCache.set(cacheKey, miss);
      return miss;
    }

    const fillerEpisodes: number[] = [];
    const recapEpisodes: number[] = [];
    let maxEp = 0;

    for (let page = 1; page <= 4; page++) {
      if (page > 1) {
        await new Promise((r) => setTimeout(r, 180));
      }
      const epRes = await fetch(
        `https://api.jikan.moe/v4/anime/${malId}/episodes?page=${page}`,
        {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!epRes.ok) break;
      const epJson = (await epRes.json()) as {
        pagination?: { has_next_page?: boolean };
        data?: Array<{ mal_id?: number; filler?: boolean; recap?: boolean }>;
      };
      const rows = epJson.data ?? [];
      for (const row of rows) {
        const num = row.mal_id;
        if (!num) continue;
        if (num > maxEp) maxEp = num;
        if (row.filler) fillerEpisodes.push(num);
        if (row.recap) recapEpisodes.push(num);
      }
      if (!epJson.pagination?.has_next_page) break;
    }

    const result: FillerApiResult =
      maxEp > 0
        ? {
            found: true,
            malId,
            title: resolvedTitle,
            totalEpisodes: maxEp,
            fillerEpisodes: Array.from(new Set(fillerEpisodes)).sort((a, b) => a - b),
            recapEpisodes: Array.from(new Set(recapEpisodes)).sort((a, b) => a - b),
            source: 'jikan',
          }
        : { found: false };

    fillerCache.set(cacheKey, result);
    return result;
  } catch {
    return { found: false };
  }
}

async function fetchAniListWatchOrder(
  title: string,
  anilistIdParam?: number,
): Promise<WatchOrderApiResult> {
  const cacheKey = `${anilistIdParam ?? ''}|${title.toLowerCase()}`;
  const cached = watchOrderCache.get(cacheKey);
  if (cached) return cached;

  try {
    const query = `
      query ($id: Int, $search: String) {
        Media(id: $id, search: $search, type: ANIME) {
          id
          format
          episodes
          seasonYear
          title { english romaji native }
          coverImage { extraLarge large }
          relations {
            edges {
              relationType
              node {
                id
                type
                format
                episodes
                seasonYear
                title { english romaji native }
                coverImage { extraLarge large }
              }
            }
          }
        }
      }
    `;
    const variables =
      anilistIdParam && Number.isFinite(anilistIdParam)
        ? { id: anilistIdParam }
        : { search: title };

    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return { found: false };

    interface RelNode {
      id: number;
      type?: string;
      format?: string;
      episodes?: number;
      seasonYear?: number;
      title?: { english?: string; romaji?: string; native?: string };
      coverImage?: { extraLarge?: string; large?: string };
    }

    const json = (await res.json()) as {
      data?: {
        Media?: RelNode & {
          relations?: { edges?: Array<{ relationType?: string; node?: RelNode }> };
        };
      };
    };

    const media = json.data?.Media;
    if (!media?.id) return { found: false };

    const pickTitle = (t?: RelNode['title']) => t?.english || t?.romaji || t?.native || 'Unbekannt';
    const seen = new Set<number>([media.id]);
    const list: DynamicWatchOrderEntry[] = [
      {
        anilistId: media.id,
        title: pickTitle(media.title),
        mediaType: 'anime',
        format: media.format || 'TV',
        year: media.seasonYear,
        episodes: media.episodes,
        posterUrl: media.coverImage?.extraLarge || media.coverImage?.large,
        relationType: 'ANCHOR',
        importance: 'essential',
        note: 'Aktueller Titel',
      },
    ];

    const relationMeta: Record<
      string,
      { importance: DynamicWatchOrderEntry['importance']; note: string; rank: number }
    > = {
      PREQUEL: { importance: 'essential', note: 'Vorgeschichte (Prequel)', rank: -10 },
      PARENT: { importance: 'essential', note: 'Hauptserie', rank: -5 },
      ANCHOR: { importance: 'essential', note: 'Aktueller Titel', rank: 0 },
      SEQUEL: { importance: 'essential', note: 'Direkte Fortsetzung (Sequel)', rank: 10 },
      SIDE_STORY: { importance: 'optional', note: 'Nebengeschichte / Special', rank: 20 },
      SPIN_OFF: { importance: 'optional', note: 'Spin-Off', rank: 25 },
      ALTERNATIVE: { importance: 'alternative', note: 'Alternative Version', rank: 30 },
      SUMMARY: { importance: 'skipable', note: 'Recap / Zusammenfassung (skipbar)', rank: 40 },
    };

    for (const edge of media.relations?.edges ?? []) {
      const rel = edge.relationType ?? '';
      const node = edge.node;
      if (!node?.id || node.type !== 'ANIME' || seen.has(node.id)) continue;
      const meta = relationMeta[rel];
      if (!meta) continue;
      seen.add(node.id);
      list.push({
        anilistId: node.id,
        title: pickTitle(node.title),
        mediaType: 'anime',
        format: node.format || 'TV',
        year: node.seasonYear,
        episodes: node.episodes,
        posterUrl: node.coverImage?.extraLarge || node.coverImage?.large,
        relationType: rel,
        importance: meta.importance,
        note: meta.note,
      });
    }

    if (list.length < 2) {
      const singleMiss: WatchOrderApiResult = { found: false };
      watchOrderCache.set(cacheKey, singleMiss);
      return singleMiss;
    }

    list.sort((a, b) => {
      const ra = relationMeta[a.relationType]?.rank ?? 99;
      const rb = relationMeta[b.relationType]?.rank ?? 99;
      if (ra !== rb) return ra - rb;
      return (a.year ?? 9999) - (b.year ?? 9999);
    });

    const result: WatchOrderApiResult = {
      found: true,
      anchorTitle: pickTitle(media.title),
      entries: list,
    };
    watchOrderCache.set(cacheKey, result);
    return result;
  } catch {
    return { found: false };
  }
}

const DEFAULT_GITHUB_REPO = 'xyzleonn/kinovault';
const VERSION_CACHE_TTL_MS = 10 * 60 * 1000;

interface ServerVersionReleaseAsset {
  name: string;
  url: string;
  size: number;
}

interface ServerVersionResult {
  found: boolean;
  repo: string;
  latestVersion: string | null;
  tagName?: string;
  title?: string;
  publishedAt?: string;
  body?: string;
  releaseUrl?: string;
  macArm64Zip?: ServerVersionReleaseAsset;
  macArm64Dmg?: ServerVersionReleaseAsset;
  winX64Setup?: ServerVersionReleaseAsset;
  winX64Zip?: ServerVersionReleaseAsset;
  androidApk?: ServerVersionReleaseAsset;
  sha256SumsUrl?: string;
}

const versionCache = new Map<string, { payload: ServerVersionResult; expiresAt: number }>();

async function fetchLatestGitHubRelease(repoInput?: string): Promise<ServerVersionResult> {
  const repo =
    repoInput && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoInput)
      ? repoInput
      : DEFAULT_GITHUB_REPO;

  const cached = versionCache.get(repo);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'KinoVault-Updater',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return { found: false, repo, latestVersion: null };
    }

    const release = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      draft?: boolean;
      prerelease?: boolean;
      assets?: { name?: string; browser_download_url?: string; size?: number }[];
    };

    if (!release.tag_name || release.draft) {
      return { found: false, repo, latestVersion: null };
    }

    const latestVersion = release.tag_name.trim().replace(/^v/i, '');
    const assets = release.assets ?? [];
    const pickAsset = (re: RegExp): ServerVersionReleaseAsset | undefined => {
      const match = assets.find((a) => a.name && a.browser_download_url && re.test(a.name));
      return match?.name && match?.browser_download_url
        ? {
            name: match.name,
            url: match.browser_download_url,
            size: typeof match.size === 'number' ? match.size : 0,
          }
        : undefined;
    };

    const shaAsset = assets.find(
      (a) => a.name && a.browser_download_url && /^SHA256SUMS\.txt$/i.test(a.name),
    );

    const payload: ServerVersionResult = {
      found: true,
      repo,
      latestVersion,
      tagName: release.tag_name,
      title: release.name || `KinoVault ${release.tag_name}`,
      publishedAt: release.published_at,
      body: release.body ?? '',
      releaseUrl: release.html_url || `https://github.com/${repo}/releases/tag/${release.tag_name}`,
      macArm64Zip: pickAsset(/arm64.*\.zip$/i) ?? pickAsset(/-mac\.zip$/i),
      macArm64Dmg: pickAsset(/arm64.*\.dmg$/i) ?? pickAsset(/\.dmg$/i),
      winX64Setup: pickAsset(/Setup.*x64.*\.exe$/i) ?? pickAsset(/\.exe$/i),
      winX64Zip: pickAsset(/win.*x64.*\.zip$/i),
      androidApk: pickAsset(/android.*\.apk$/i) ?? pickAsset(/\.apk$/i),
      sha256SumsUrl: shaAsset?.browser_download_url,
    };

    versionCache.set(repo, {
      payload,
      expiresAt: Date.now() + VERSION_CACHE_TTL_MS,
    });
    return payload;
  } catch {
    return { found: false, repo, latestVersion: null };
  }
}

/** API-Key aus dem Header; der Query-Parameter gilt nur noch für ältere Clients. */
function apiKeyFrom(req: Request, url: URL, header: string, legacyParam: string): string {
  return (req.headers.get(header) ?? url.searchParams.get(legacyParam) ?? '').trim();
}

export async function handleApiRequest(req: Request): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) {
    return null;
  }

  try {
    // 0. Same-origin Image Proxy for Wrapped Canvas export (streamed directly)
    if (url.pathname === '/api/image-proxy' && req.method === 'GET') {
      const rawTarget = (url.searchParams.get('url') ?? '').trim();
      let target: URL | null = null;
      try {
        target = new URL(rawTarget);
      } catch {
        target = null;
      }
      const host = target?.hostname.toLowerCase() ?? '';
      const allowedHost =
        host === 'image.tmdb.org' ||
        host === 's4.anilist.co' ||
        host === 'a.ltrbxd.com' ||
        host === 'images.justwatch.com' ||
        host === 'm.media-amazon.com' ||
        host === 'static.tvmaze.com' ||
        host === 'upload.wikimedia.org' ||
        /^is\d+-ssl\.mzstatic\.com$/i.test(host);

      if (!target || target.protocol !== 'https:' || !allowedHost) {
        return new Response(null, { status: 204 });
      }

      try {
        const imgRes = await fetch(target.toString(), {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'image/*',
          },
          signal: AbortSignal.timeout(5000),
        });
        const contentType = imgRes.headers.get('content-type') ?? '';
        if (!imgRes.ok || !contentType.startsWith('image/')) {
          return new Response(null, { status: 204 });
        }
        return new Response(imgRes.body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400',
            // SVG darf nie als Dokument mit Skripten laufen (Worker und Electron)
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        });
      } catch {
        return new Response(null, { status: 204 });
      }
    }

    // 1. Letterboxd RSS (Watched / Diary / Ratings / Reviews + TMDB IDs)
    if (url.pathname === '/api/letterboxd/rss') {
      const username = (url.searchParams.get('username') ?? '').trim().replace(/^@/, '');
      if (!username || !/^[a-zA-Z0-9_-]{1,40}$/.test(username)) {
        return jsonResponse({ error: 'Ungültiger Letterboxd-Benutzername.' }, 400);
      }

      const rssRes = await fetch(`https://letterboxd.com/${encodeURIComponent(username)}/rss/`, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      });

      if (rssRes.status === 404) {
        return jsonResponse(
          { error: `Letterboxd-Profil "${username}" wurde nicht gefunden.` },
          404,
        );
      }
      if (!rssRes.ok) {
        return jsonResponse(
          { error: `Letterboxd antwortete mit Status ${rssRes.status}.` },
          rssRes.status,
        );
      }

      const xml = await rssRes.text();
      const parsed = parseLetterboxdRss(xml);
      return jsonResponse({
        username,
        ...parsed,
        syncedAt: new Date().toISOString(),
      });
    }

    // 2. Letterboxd Public Watchlist
    if (url.pathname === '/api/letterboxd/watchlist') {
      const username = (url.searchParams.get('username') ?? '').trim().replace(/^@/, '');
      const maxPages = Math.min(
        Math.max(Number.parseInt(url.searchParams.get('pages') ?? '3', 10) || 3, 1),
        6,
      );

      if (!username || !/^[a-zA-Z0-9_-]{1,40}$/.test(username)) {
        return jsonResponse({ error: 'Ungültiger Letterboxd-Benutzername.' }, 400);
      }

      const allItems: ParsedWatchlistItem[] = [];
      const seenSlugs = new Set<string>();
      let privateWatchlist = false;

      for (let page = 1; page <= maxPages; page++) {
        const pageUrl =
          page === 1
            ? `https://letterboxd.com/${encodeURIComponent(username)}/watchlist/`
            : `https://letterboxd.com/${encodeURIComponent(username)}/watchlist/page/${page}/`;

        const pageRes = await fetch(pageUrl, {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9,de;q=0.8',
          },
        });

        if (pageRes.status === 404) {
          if (page === 1) {
            return jsonResponse({ error: `Watchlist für "${username}" nicht gefunden.` }, 404);
          }
          break;
        }
        if (pageRes.status === 403) {
          privateWatchlist = true;
          break;
        }
        if (!pageRes.ok) {
          break;
        }

        const html = await pageRes.text();
        if (/watchlist is private/i.test(html)) {
          privateWatchlist = true;
          break;
        }

        const { items, hasNextPage } = parseWatchlistHtml(html);
        for (const item of items) {
          if (!seenSlugs.has(item.slug)) {
            seenSlugs.add(item.slug);
            allItems.push(item);
          }
        }

        if (!hasNextPage || items.length === 0) {
          break;
        }
      }

      return jsonResponse({
        username,
        privateWatchlist,
        items: allItems,
        syncedAt: new Date().toISOString(),
      });
    }

    // 3. Unified Free Catalog Search (JustWatch GraphQL + IMDb Suggestions)
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') ?? url.searchParams.get('term') ?? '').trim();
      const rawType = (url.searchParams.get('type') ?? 'all').trim().toLowerCase();
      const type: 'all' | 'movie' | 'tv' =
        rawType === 'movie' ? 'movie' : rawType === 'tv' ? 'tv' : 'all';
      const country = (url.searchParams.get('country') ?? 'DE').trim().toUpperCase();
      const limit = Math.min(Number.parseInt(url.searchParams.get('limit') ?? '20', 10) || 20, 30);

      if (!q) {
        return jsonResponse({ items: [], source: 'justwatch' });
      }

      const result = await searchCatalogTitles({ query: q, type, country, limit });
      return jsonResponse(result);
    }

    // 3b. iTunes Search Proxy (Free live movie search with JustWatch + IMDb fallback)
    if (url.pathname === '/api/itunes/search') {
      const term = (url.searchParams.get('term') ?? '').trim();
      const country = (url.searchParams.get('country') ?? 'DE').toUpperCase();
      const limit = Math.min(Number.parseInt(url.searchParams.get('limit') ?? '12', 10) || 12, 25);

      if (!term) {
        return jsonResponse({ resultCount: 0, results: [] });
      }

      const fetchItunes = async (storeCountry: string) => {
        try {
          const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
            term,
          )}&media=movie&entity=movie&country=${encodeURIComponent(storeCountry)}&limit=${limit}`;
          const r = await fetch(itunesUrl, { headers: { 'User-Agent': USER_AGENT } });
          if (!r.ok) return null;
          return (await r.json()) as { resultCount?: number; results?: unknown[] };
        } catch {
          return null;
        }
      };

      let data = await fetchItunes(country);
      if (!data || !data.resultCount) {
        if (country !== 'US') {
          data = await fetchItunes('US');
        }
      }

      if (data && data.resultCount && data.resultCount > 0) {
        return jsonResponse(data);
      }

      const fallback = await searchCatalogTitles({
        query: term,
        type: 'movie',
        country,
        limit,
      });
      const fallbackResults = fallback.items.map((item, idx) => ({
        trackId: item.tmdbId || item.objectId || 900000000 + idx,
        trackName: item.title,
        releaseDate: item.year ? `${item.year}-01-01T08:00:00Z` : undefined,
        artworkUrl100: item.posterUrl,
        longDescription: item.overview,
        primaryGenreName: item.genres[0],
        trackTimeMillis: item.runtimeMinutes ? item.runtimeMinutes * 60_000 : undefined,
        trackViewUrl: item.justwatchUrl,
      }));
      return jsonResponse({
        resultCount: fallbackResults.length,
        results: fallbackResults,
      });
    }

    // 4. Poster & Metadata Resolver
    if (url.pathname === '/api/poster') {
      const uri = (url.searchParams.get('uri') ?? '').trim();
      const title = (url.searchParams.get('title') ?? '').trim();
      const mediaType = (url.searchParams.get('mediaType') ?? 'movie').trim().toLowerCase();
      const yearParam = url.searchParams.get('year');
      const year = yearParam ? Number.parseInt(yearParam, 10) : undefined;
      const country = (url.searchParams.get('country') ?? 'DE').toUpperCase();

      if (!title && !uri) {
        return jsonResponse({ resolved: false, error: 'Missing title or uri' }, 400);
      }

      const cacheKey = `${mediaType}|${uri ?? ''}|${title.toLowerCase()}|${year ?? ''}|${country}`;
      const cached = posterCache.get(cacheKey);
      if (cached) {
        return jsonResponse(cached);
      }

      let resolved: ResolvedPosterMeta | null = null;

      if (mediaType === 'anime' && title) {
        resolved = await resolveFromAniList(title);
      } else if (mediaType === 'tv' && title) {
        resolved = await resolveFromTvMaze(title);
        if (!resolved && uri && isAllowedLetterboxdFilmUrl(uri)) {
          resolved = await resolveFromLetterboxdPage(uri);
        }
      } else {
        if (uri && isAllowedLetterboxdFilmUrl(uri)) {
          resolved = await resolveFromLetterboxdPage(uri);
        }
        if (!resolved && title) {
          const lbSlug = await resolveLetterboxdSlugForTitle(title);
          if (lbSlug?.slug) {
            resolved = await resolveFromLetterboxdPage(`https://letterboxd.com/film/${lbSlug.slug}/`);
          }
        }
        if (!resolved && title) {
          resolved = await resolveFromItunes(title, Number.isFinite(year) ? year : undefined, country);
        }
        if (!resolved && title) {
          const jwCountry = /^[A-Z]{2}$/.test(country) ? country : 'DE';
          const jwLang = jwCountry === 'US' || jwCountry === 'GB' ? 'en' : 'de';
          const jwHits = await searchJustWatchTitles({
            query: title,
            country: jwCountry,
            language: jwLang,
            objectTypes: ['MOVIE'],
            limit: 5,
          });
          const normTarget = normalizeSimpleTitle(title);
          const bestHit =
            jwHits.find((hit) => {
              const yearClose = !year || !hit.year || Math.abs(hit.year - year) <= 1;
              return yearClose && normalizeSimpleTitle(hit.title) === normTarget;
            }) ??
            jwHits.find((hit) => !year || !hit.year || Math.abs(hit.year - year) <= 1) ??
            jwHits[0];

          if (bestHit && (bestHit.posterUrl || bestHit.overview)) {
            resolved = {
              posterUrl: bestHit.posterUrl,
              backdropUrl: bestHit.backdropUrl,
              overview: bestHit.overview,
              genres: bestHit.genres,
              runtimeMinutes: bestHit.runtimeMinutes,
              imdbId: bestHit.imdbId,
              tmdbId: bestHit.tmdbId,
              justwatchUrl: bestHit.justwatchUrl,
              offers: bestHit.offers,
              resolved: Boolean(bestHit.posterUrl),
            };
          }
        }
        if (!resolved && title) {
          resolved = await resolveFromTvMaze(title);
        }
      }

      const payload: ResolvedPosterMeta = resolved ?? { resolved: false };
      if (posterCache.size >= 2000) posterCache.clear();
      posterCache.set(cacheKey, payload);
      return jsonResponse(payload);
    }

    // 5. Rich Details Resolver
    if (url.pathname === '/api/details') {
      const uri = (url.searchParams.get('uri') ?? '').trim();
      const imdbParam = (url.searchParams.get('imdbId') ?? '').trim();
      const title = (url.searchParams.get('title') ?? '').trim();
      const yearParam = url.searchParams.get('year');
      const year = yearParam ? Number.parseInt(yearParam, 10) : undefined;
      const mediaType = (url.searchParams.get('mediaType') ?? 'movie').trim();
      const country = (url.searchParams.get('country') ?? 'DE').trim().toUpperCase();
      const omdbKey = apiKeyFrom(req, url, 'X-KinoVault-OMDb-Key', 'omdbKey');
      const tvmazeParam = url.searchParams.get('tvmazeId');
      const tvmazeId = tvmazeParam ? Number.parseInt(tvmazeParam, 10) : undefined;
      const anilistParam = url.searchParams.get('anilistId');
      const anilistId = anilistParam ? Number.parseInt(anilistParam, 10) : undefined;

      // Alle ergebnisrelevanten Parameter, sonst lassen sich fremde Titel unterschieben
      const cacheKey = JSON.stringify([imdbParam, uri, anilistId, tvmazeId, title.toLowerCase(), year, mediaType, country, omdbKey]);
      const cached = detailsCache.get(cacheKey);
      if (cached) {
        return jsonResponse(cached);
      }

      const lbMeta =
        uri && isAllowedLetterboxdFilmUrl(uri) ? await resolveFromLetterboxdPage(uri) : null;
      const imdbId = imdbParam || lbMeta?.imdbId;

      const [wdMeta, omdbMeta, seriesMeta, jwMeta] = await Promise.all([
        fetchWikidataDetails({
          imdbId,
          title,
          year: Number.isFinite(year) ? year : undefined,
          mediaType,
        }),
        omdbKey
          ? fetchOmdbDetails({
              imdbId,
              title,
              year: Number.isFinite(year) ? year : undefined,
              mediaType,
              omdbKey,
            })
          : Promise.resolve(null),
        mediaType === 'tv'
          ? fetchTvMazeSeriesStructure({
              tvmazeId: Number.isFinite(tvmazeId) ? tvmazeId : undefined,
              title: title || undefined,
              year: Number.isFinite(year) ? year : undefined,
              preferAnime: false,
            })
          : mediaType === 'anime'
            ? fetchAniListSeriesStructure({
                anilistId: Number.isFinite(anilistId) ? anilistId : undefined,
                title: title || undefined,
                year: Number.isFinite(year) ? year : undefined,
              })
            : Promise.resolve(null),
        title
          ? fetchJustWatchOffers({
              title,
              mediaType,
              year: Number.isFinite(year) ? year : undefined,
              country,
            })
          : Promise.resolve(null),
      ]);

      const wikiSummary = wdMeta
        ? await fetchWikipediaSummary(wdMeta.deWikiTitle, wdMeta.enWikiTitle)
        : {};

      const mergedRatings: Partial<Record<ServerSourceRating['source'], ServerSourceRating>> = {
        ...(seriesMeta?.ratings ?? {}),
        ...(wdMeta?.ratings ?? {}),
        ...(lbMeta?.ratings ?? {}),
        ...(omdbMeta?.ratings ?? {}),
      };

      const mergedFacts: ServerProductionFacts = {
        budgetUsd: wdMeta?.budgetUsd,
        boxOfficeUsd:
          wdMeta?.boxOfficeUsd && omdbMeta?.facts.boxOfficeUsd
            ? Math.max(wdMeta.boxOfficeUsd, omdbMeta.facts.boxOfficeUsd)
            : wdMeta?.boxOfficeUsd || omdbMeta?.facts.boxOfficeUsd,
        tagline: lbMeta?.facts?.tagline,
        directors: lbMeta?.facts?.directors || omdbMeta?.facts.directors,
        studios: lbMeta?.facts?.studios,
        cast: lbMeta?.facts?.cast || omdbMeta?.facts.cast,
        countries: lbMeta?.facts?.countries || omdbMeta?.facts.countries,
        languages: lbMeta?.facts?.languages || omdbMeta?.facts.languages,
        ageRating: omdbMeta?.facts.ageRating,
        awards: wdMeta?.awards && wdMeta.awards.length > 0 ? wdMeta.awards : undefined,
        awardsSummary: omdbMeta?.facts.awardsSummary,
      };

      const finalImdbId = omdbMeta?.imdbId || wdMeta?.imdbId || seriesMeta?.imdbId || imdbId;
      if (finalImdbId && mergedRatings.imdb && !mergedRatings.imdb.url) {
        mergedRatings.imdb.url = `https://www.imdb.com/title/${finalImdbId}/`;
      }

      const payload: ResolvedPosterMeta = {
        posterUrl: lbMeta?.posterUrl || seriesMeta?.posterUrl,
        backdropUrl: lbMeta?.backdropUrl || seriesMeta?.backdropUrl,
        overview: omdbMeta?.overview || lbMeta?.overview || seriesMeta?.overview || wikiSummary.overviewEn,
        summaryDe: wikiSummary.summaryDe,
        genres: lbMeta?.genres || seriesMeta?.genres,
        runtimeMinutes: lbMeta?.runtimeMinutes || seriesMeta?.runtimeMinutes,
        episodes: seriesMeta?.episodes,
        seasons: seriesMeta?.seasons,
        seasonEpisodes: seriesMeta?.seasonEpisodes,
        communityRating: lbMeta?.communityRating || seriesMeta?.communityRating,
        ratings: mergedRatings,
        facts: mergedFacts,
        offers: jwMeta?.offers && jwMeta.offers.length > 0 ? jwMeta.offers : undefined,
        justwatchUrl: jwMeta?.justwatchUrl,
        tmdbId: lbMeta?.tmdbId,
        imdbId: finalImdbId,
        anilistId: seriesMeta?.anilistId,
        tvmazeId: seriesMeta?.tvmazeId,
        letterboxdUrl: lbMeta?.letterboxdUrl,
        resolved: Boolean(
          lbMeta?.resolved ||
            seriesMeta?.resolved ||
            (jwMeta?.offers?.length ?? 0) > 0 ||
            wdMeta ||
            omdbMeta ||
            wikiSummary.summaryDe ||
            Object.keys(mergedRatings).length > 0,
        ),
      };

      if (detailsCache.size >= 1000) detailsCache.clear();
      detailsCache.set(cacheKey, payload);
      return jsonResponse(payload);
    }

    // 6. Test OMDb API Key
    if (url.pathname === '/api/omdb/test') {
      const key = apiKeyFrom(req, url, 'X-KinoVault-OMDb-Key', 'key');
      if (!key) {
        return jsonResponse({ ok: false, message: 'Bitte einen OMDb API-Key eingeben.' });
      }
      const testRes = await fetch(
        `https://www.omdbapi.com/?apikey=${encodeURIComponent(key)}&i=tt6751668`,
      );
      const testJson = (await testRes.json()) as { Response?: string; Error?: string };
      if (testRes.ok && testJson.Response === 'True') {
        return jsonResponse({
          ok: true,
          message: 'OMDb verbunden! Live IMDb-, Rotten-Tomatoes- & Metacritic-Wertungen aktiv.',
        });
      }
      return jsonResponse({
        ok: false,
        message: testJson.Error || `OMDb lehnte den Key ab (HTTP ${testRes.status}).`,
      });
    }

    // 7. Test Gemini API Key
    if (url.pathname === '/api/ai/test' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { apiKey?: string };
      const key = (body.apiKey ?? '').trim();
      if (!key) {
        return jsonResponse({ ok: false, message: 'Bitte einen Gemini API-Key eingeben.' });
      }
      try {
        const client = new GoogleGenAI({ apiKey: key });
        const interaction = await client.interactions.create({
          model: 'gemini-4-hydrogen',
          input: 'Antworte mit genau einem Wort: Bereit',
          store: false,
        });
        if (interaction.output_text) {
          return jsonResponse({
            ok: true,
            message: 'Gemini 4 Hydrogen verbunden! Rolly AI Boost ist aktiv.',
          });
        }
        return jsonResponse({ ok: false, message: 'Gemini lieferte keine Antwort.' });
      } catch (err) {
        return jsonResponse({
          ok: false,
          message: err instanceof Error ? err.message : 'Gemini-Key ungültig.',
        });
      }
    }

    // 8. Rolly AI Recommendations
    if (url.pathname === '/api/ai/recommend' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as {
        apiKey?: string;
        prompt?: string;
        language?: string;
        topGenres?: string[];
        subscriptions?: string[];
        watchlistSample?: {
          title: string;
          type: string;
          year?: number;
          genres?: string[];
          runtime?: number;
          rating?: number;
        }[];
      };

      const key = (body.apiKey ?? '').trim();
      const userPrompt = (body.prompt ?? '').trim();
      if (!key || !userPrompt) {
        return jsonResponse({ error: 'apiKey und prompt erforderlich.' }, 400);
      }

      const client = new GoogleGenAI({ apiKey: key });
      const contextStr = JSON.stringify({
        topGenres: body.topGenres ?? [],
        subscriptions: body.subscriptions ?? [],
        watchlistSample: (body.watchlistSample ?? []).slice(0, 40),
      });

      const interaction = await client.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'Du bist Rolly, ein charmanter Film-Assistent im klassischen Windows-Clippy-Stil in der Watchlist-App KinoVault. Antworte kurz, hilfreich und charmant auf ' +
          (body.language === 'en' ? 'Englisch (reply and reason fields in English)' : 'Deutsch') +
          '. WICHTIG: Achte streng auf den genauen Ton und Vibe der Anfrage! Wenn der Nutzer eine lockere/lustige Komödie (z. B. ähnlich wie Kindsköpfe, Hangover, Superbad) sucht, empfiehl NIEMALS düstere Thriller, Horrorfilme oder Gesellschaftssatiren wie Parasite, nur weil Comedy als Nebengenre drinsteht. Empfiehl 3 bis 5 wirklich ton-passende Filme, Serien oder Anime — bevorzuge passende Titel aus der Watchlist des Nutzers, wenn der Ton wirklich stimmt, und ergänze sonst echte Vibe-Matches. Gib gültiges JSON zurück.',
        input: `Nutzerfrage: ${userPrompt}\n\nKontext des Nutzers:\n${contextStr}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              recommendations: {
                type: 'array',
                minItems: 1,
                maxItems: 5,
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    mediaType: { type: 'string', enum: ['movie', 'tv', 'anime'] },
                    year: { type: 'integer' },
                    reason: { type: 'string' },
                  },
                  required: ['title', 'reason'],
                },
              },
            },
            required: ['reply', 'recommendations'],
          },
        },
      });

      const rawText = interaction.output_text ?? '';
      const parsed = JSON.parse(rawText);
      return jsonResponse(parsed);
    }

    // 9. Live Similar Films Endpoint
    if (url.pathname === '/api/similar') {
      const slugParam = (url.searchParams.get('slug') ?? '').trim();
      const titleParam = (url.searchParams.get('title') ?? '').trim();
      const mediaTypeParam = (url.searchParams.get('mediaType') ?? '').trim();
      const countryParam = (url.searchParams.get('country') ?? 'DE').trim().toUpperCase();
      const langParam = (url.searchParams.get('lang') ?? '').trim().toLowerCase();
      const tmdbKeyParam = apiKeyFrom(req, url, 'X-KinoVault-TMDB-Key', 'tmdbKey');
      const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get('limit') ?? '10', 10) || 10, 1), 12);

      if (!slugParam && !titleParam) {
        return jsonResponse({ error: 'title oder slug erforderlich.', items: [] }, 400);
      }

      const mediaType: 'movie' | 'tv' | undefined =
        mediaTypeParam === 'tv' ? 'tv' : mediaTypeParam === 'movie' ? 'movie' : undefined;

      const researched = await fetchResearchedSimilarTitles({
        title: titleParam || slugParam.replace(/-/g, ' '),
        slug: slugParam || undefined,
        mediaType,
        country: countryParam,
        language: langParam === 'en' ? 'en' : langParam === 'de' ? 'de' : undefined,
        tmdbKey: tmdbKeyParam || undefined,
        limit,
      });

      if (researched.items.length > 0) {
        return jsonResponse(researched);
      }

      // Legacy Letterboxd fallback only if Wikipedia + JustWatch found nothing
      let targetSlug = slugParam;
      let canonicalTitle = titleParam || slugParam;
      if (!targetSlug && titleParam && mediaType !== 'tv') {
        const resolved = await resolveLetterboxdSlugForTitle(titleParam);
        if (resolved) {
          targetSlug = resolved.slug;
          canonicalTitle = resolved.canonicalTitle;
        }
      }
      if (targetSlug && mediaType !== 'tv') {
        const lbFallback = await fetchLetterboxdSimilarFilms(targetSlug, canonicalTitle, limit);
        if (lbFallback.items.length > 0) {
          return jsonResponse(lbFallback);
        }
      }

      return jsonResponse(researched);
    }

    // 10. Live Anime Filler Guide fallback (Jikan / MyAnimeList)
    if (url.pathname === '/api/filler' && req.method === 'GET') {
      const title = (url.searchParams.get('title') ?? '').trim();
      const malParam = url.searchParams.get('malId');
      const malId = malParam ? Number.parseInt(malParam, 10) : undefined;
      if (!title && !malId) {
        return jsonResponse({ found: false });
      }
      const data = await fetchJikanFillerGuide(title, malId);
      return jsonResponse(data);
    }

    // 11. Live Anime Watch Order fallback (AniList Relations)
    if (url.pathname === '/api/watchorder' && req.method === 'GET') {
      const title = (url.searchParams.get('title') ?? '').trim();
      const anilistParam = url.searchParams.get('anilistId');
      const anilistId = anilistParam ? Number.parseInt(anilistParam, 10) : undefined;
      if (!title && !anilistId) {
        return jsonResponse({ found: false });
      }
      const data = await fetchAniListWatchOrder(title, anilistId);
      return jsonResponse(data);
    }

    // 12. Live Paginated Discovery Feed (JustWatch GraphQL + TVMaze fallback)
    if (url.pathname === '/api/discover' && req.method === 'GET') {
      const rawKind = (url.searchParams.get('kind') ?? 'movies_tv').trim();
      const kind: 'for_you' | 'movies_tv' | 'movies' | 'tv' =
        rawKind === 'for_you' || rawKind === 'movies' || rawKind === 'tv' ? rawKind : 'movies_tv';
      const country = (url.searchParams.get('country') ?? 'DE').trim().toUpperCase();
      const after = (url.searchParams.get('after') ?? '').trim() || null;
      const genres = (url.searchParams.get('genres') ?? '')
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);
      const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);

      const data = await fetchJustWatchDiscoverFeed({ kind, country, after, genres, page });
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    // 13. Live Release & Version Check (GitHub Releases with 10-min Cache + no-store response)
    if (url.pathname === '/api/version' && req.method === 'GET') {
      const rawRepo = (url.searchParams.get('repo') ?? 'xyzleonn/kinovault').trim();
      const repo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(rawRepo) ? rawRepo : 'xyzleonn/kinovault';
      const data = await fetchLatestGitHubRelease(repo);
      return jsonResponse(data);
    }

    return null;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter Proxy-Fehler';
    return jsonResponse({ error: message }, 502);
  }
}
