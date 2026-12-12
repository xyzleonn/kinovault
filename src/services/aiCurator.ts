import type { AppSettings, MediaItem, MediaType, TasteProfile, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import {
  REFERENCE_VIBE_MAP,
  ROLLY_VIBE_CATALOG,
  type CuratedVibeItem,
  type VibeClusterId,
} from '../data/rollyVibeCatalog';
import {
  fetchLiveSimilarAnime,
  fetchLiveSimilarMovies,
  fetchRichDetails,
  searchAllMedia,
} from './mediaApi';
import {
  formatCurrencyCompact,
  getSortScore,
  resolveCardRating,
} from '../utils/ratingsHelper';
import { formatCountdown, formatGermanDate } from '../utils/formatters';

export interface AiRecommendationCard {
  item: MediaItem;
  reason: string;
  matchBadge?: string;
}

export interface AiCuratorResponse {
  reply: string;
  picks: AiRecommendationCard[];
  usedGemini: boolean;
  suggestPickForMe?: boolean;
  followUpChips?: string[];
  memory: RollyConversationMemory;
}

export interface RollyConversationMemory {
  lastIntent?: ParsedIntent;
  lastReferenceTitle?: string;
  shownKeys: string[];
  turnCount: number;
}

export const INITIAL_ROLLY_MEMORY: RollyConversationMemory = {
  shownKeys: [],
  turnCount: 0,
};

interface ParsedIntent {
  mediaType?: MediaType;
  maxRuntime?: number;
  minRuntime?: number;
  minRating10?: number;
  minYear?: number;
  maxYear?: number;
  onlyWatchlist?: boolean;
  onlyMySubs?: boolean;
  providerId?: string;
  moodGenres: string[];
  forbiddenGenres: string[];
  wantsDarkComedy: boolean;
  wantsPureLightComedy: boolean;
  vibeCluster?: VibeClusterId;
  moodLabel?: string;
  referenceTitle?: string;
  personQuery?: string;
  infoQueryTitle?: string;
  infoQueryKind?: 'summary' | 'streaming' | 'rating' | 'finance';
  isRandomRequest?: boolean;
  isTopWatchlistRequest?: boolean;
  isStatsRequest?: boolean;
  isUpcomingRequest?: boolean;
  isMoreFollowUp?: boolean;
  isRefinementFollowUp?: boolean;
}

const DARK_OVERVIEW_PATTERNS =
  /\b(murder|serial killer|massacre|torture|suicide|brutal|disturbing|psychopath|corpse|bloodbath|mord|serienkiller|blutbad|suizid|schwarze komödie|black comedy|gesellschaftskritisch|satire|kidnap|rape|terror|assassin|cannibal|genocide)\b/i;

const DARK_CLASH_GENRES = new Set([
  'thriller',
  'horror',
  'crime',
  'krimi',
  'war',
  'krieg',
  'dark fantasy',
  'mystery',
]);

const MOOD_MAP: {
  keywords: string[];
  genres: string[];
  forbiddenGenres?: string[];
  label: string;
  lightComedy?: boolean;
  cluster?: VibeClusterId;
}[] = [
  {
    keywords: [
      'schwarze komödie',
      'dark comedy',
      'satire',
      'makaber',
      'schwarzer humor',
      'horror-komödie',
    ],
    genres: ['Comedy', 'Komödie', 'Thriller', 'Crime'],
    label: 'Schwarze Komödie & Satire',
    cluster: 'dark_comedy',
  },
  {
    keywords: [
      'lustig',
      'comedy',
      'komödie',
      'lachen',
      'witzig',
      'funny',
      'spaß',
      'slapstick',
      'klamauk',
      'locker',
      'albern',
      'buddy',
    ],
    genres: ['Comedy', 'Komödie'],
    forbiddenGenres: ['Thriller', 'Horror', 'Crime', 'Krimi', 'War', 'Krieg', 'Dark Fantasy'],
    label: 'Leichte Komödie & Spaß',
    lightComedy: true,
    cluster: 'buddy_comedy',
  },
  {
    keywords: [
      'gemütlich',
      'cozy',
      'entspannt',
      'leicht',
      'feelgood',
      'feel-good',
      'warm',
      'ruhig',
      'wohlfühl',
      'herzerwärmend',
    ],
    genres: ['Comedy', 'Komödie', 'Romantik', 'Romance', 'Familie', 'Family', 'Animation', 'Slice of Life'],
    forbiddenGenres: ['Horror', 'Thriller', 'War', 'Krieg'],
    label: 'Gemütlich & Feel-Good',
    cluster: 'feelgood_comedy',
  },
  {
    keywords: ['romantisch', 'romantik', 'liebesfilm', 'date night', 'romance', 'romcom'],
    genres: ['Romantik', 'Romance', 'Comedy', 'Komödie'],
    forbiddenGenres: ['Horror', 'War', 'Krieg'],
    label: 'Romantik & Date-Night',
  },
  {
    keywords: ['familie', 'familienfilm', 'kinder', 'family', 'animation', 'zeichentrick', 'pixar', 'ghibli'],
    genres: ['Familie', 'Family', 'Animation', 'Abenteuer', 'Adventure', 'Fantasy'],
    forbiddenGenres: ['Horror', 'Thriller', 'Crime'],
    label: 'Familie & Animation',
  },
  {
    keywords: ['spannend', 'thriller', 'nervenkitzel', 'packend', 'düster', 'dark', 'mystery', 'krimi', 'crime', 'plot twist', 'twist'],
    genres: ['Thriller', 'Mystery', 'Krimi', 'Crime', 'Horror', 'Dark Fantasy'],
    label: 'Spannend & Mystery',
  },
  {
    keywords: ['sci-fi', 'scifi', 'science fiction', 'mindfuck', 'mind-bending', 'weltraum', 'space', 'zukunft', 'cyberpunk', 'zeitreise'],
    genres: ['Sci-Fi', 'Science Fiction', 'Sci-Fi & Fantasy', 'Mystery', 'Thriller'],
    label: 'Sci-Fi & Mind-Bending',
    cluster: 'mindbending_scifi',
  },
  {
    keywords: ['traurig', 'emotional', 'heulen', 'tiefgründig', 'drama', 'berührend', 'herz'],
    genres: ['Drama', 'Romantik', 'Romance'],
    label: 'Emotional & Tiefgründig',
  },
  {
    keywords: ['action', 'adrenalin', 'kampf', 'explosiv', 'episch', 'abenteuer', 'superhelden'],
    genres: ['Action', 'Abenteuer', 'Adventure', 'Action & Abenteuer'],
    label: 'Action & Episch',
  },
  {
    keywords: ['horror', 'grusel', 'scary', 'halloween', 'angst', 'schocker'],
    genres: ['Horror', 'Thriller', 'Mystery', 'Supernatural'],
    label: 'Grusel & Horror',
  },
  {
    keywords: ['doku', 'dokumentation', 'documentary', 'wahre geschichte'],
    genres: ['Doku', 'Documentary', 'History', 'Geschichte'],
    label: 'Dokumentation & Geschichte',
  },
];

function normalizeKey(item: Pick<MediaItem, 'mediaType' | 'title'>): string {
  return `${item.mediaType}:${item.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '')}`;
}

function cleanExtractedTitle(raw: string): string {
  return raw
    .replace(/[?!.,;:„“"']+$/g, '')
    .replace(/^[„“"']+/g, '')
    .replace(/\b(bitte|oder so|halt|einfach|mal|streamen|schauen|sehen|gibt es|auf netflix|auf prime)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUserIntent(rawPrompt: string, memory: RollyConversationMemory): ParsedIntent {
  const q = rawPrompt.toLowerCase().trim();
  const intent: ParsedIntent = {
    moodGenres: [],
    forbiddenGenres: [],
    wantsDarkComedy: false,
    wantsPureLightComedy: false,
  };

  // Detect pure "give me more / other ones" follow-up
  if (
    memory.lastIntent &&
    /^(mehr|noch mehr|noch andere|andere|weitere|noch welche|kenne ich schon|andere bitte|mehr davon|noch ein paar|gib mir andere)/i.test(
      q,
    )
  ) {
    intent.isMoreFollowUp = true;
  }

  // Detect refinement follow-up ("aber kürzer", "nur auf netflix", "nur watchlist", "etwas neueres", "lieber als serie")
  if (
    memory.lastIntent &&
    (/^(aber|und|nur|lieber|eher|etwas|bitte nur|gib mir nur)/i.test(q) || intent.isMoreFollowUp)
  ) {
    intent.isRefinementFollowUp = true;
  }

  if (/\banime\b/.test(q)) intent.mediaType = 'anime';
  else if (/\b(serie|serien|series|show|sitcom|binge)\b/.test(q)) intent.mediaType = 'tv';
  else if (/\b(film|filme|movie|kino)\b/.test(q)) intent.mediaType = 'movie';

  // Runtime constraints
  const minMatch = q.match(/(?:unter|max|bis|<|kürzer als)\s*(\d{2,3})\s*(?:min|minuten)/);
  if (minMatch) intent.maxRuntime = Number.parseInt(minMatch[1], 10);
  else if (/(?:unter|max|bis|kürzer als)\s*2\s*(?:h|std|stunden)/.test(q)) intent.maxRuntime = 120;
  else if (/(?:unter|max|bis|kürzer als)\s*1[.,]5\s*(?:h|std|stunden)/.test(q)) intent.maxRuntime = 95;
  else if (/\b(kurz|kurzer|kurze|kürzer|kürzeres|schnell|short)\b/.test(q)) intent.maxRuntime = 100;
  else if (/\b(epos|lang|langer|längere|überlänge)\b/.test(q)) intent.minRuntime = 140;

  // Era / year constraints
  if (/\b(neu|neuer|neueres|aktuell|aktuelle|modern|2020er|ab 2020)\b/.test(q)) {
    intent.minYear = 2020;
  } else if (/\b(klassiker|alt|älter|ältere|retro|90er|80er)\b/.test(q)) {
    intent.maxYear = 1999;
  }
  const yearMatch = q.match(/(?:ab|nach|seit)\s*(19\d\d|20\d\d)/);
  if (yearMatch) intent.minYear = Number.parseInt(yearMatch[1], 10);

  if (/\b(top|beste|bester|bestbewertet|bestbewertete|bestbewerteter|meisterwerk|hoch bewertet|über 4|über 8|gut bewertet)\b/.test(q)) {
    intent.minRating10 = 8.0;
  }

  if (/\b(watchlist|meine liste|ungesehen|ungesehene|ungesehener|meiner liste)\b/.test(q)) {
    intent.onlyWatchlist = true;
  }
  if (/\b(mein abo|meinen abos|meine abos|sofort streamen)\b/.test(q)) {
    intent.onlyMySubs = true;
  }

  if (q.includes('netflix')) intent.providerId = 'netflix';
  else if (q.includes('crunchyroll')) intent.providerId = 'crunchyroll';
  else if (q.includes('disney')) intent.providerId = 'disney';
  else if (q.includes('prime') || q.includes('amazon')) intent.providerId = 'prime';
  else if (q.includes('apple')) intent.providerId = 'appletv';
  else if (q.includes('wow') || q.includes('sky')) intent.providerId = 'wow';
  else if (q.includes('mubi')) intent.providerId = 'mubi';

  // Direct Q&A modes: Info / Summary / Streaming / Budget
  const summaryQ = rawPrompt.match(/(?:worum geht es in|worum gehts in|handlung von|summary von|erzähl mir über|was ist)\s+(.+)/i);
  const streamQ = rawPrompt.match(/(?:wo kann ich|wo läuft|wo streamt|wo gibt es)\s+(.+)/i);
  const financeQ = rawPrompt.match(/(?:budget von|einnahmen von|box office von|wie viel hat)\s+(.+)/i);
  if (summaryQ?.[1]) {
    intent.infoQueryTitle = cleanExtractedTitle(summaryQ[1]);
    intent.infoQueryKind = 'summary';
  } else if (streamQ?.[1]) {
    intent.infoQueryTitle = cleanExtractedTitle(streamQ[1]);
    intent.infoQueryKind = 'streaming';
  } else if (financeQ?.[1]) {
    intent.infoQueryTitle = cleanExtractedTitle(financeQ[1]);
    intent.infoQueryKind = 'finance';
  }

  // Personal Stats / Taste Profile Q&A
  if (/(mein geschmack|meinen geschmack|meine statistik|statistiken|wie viel habe ich|was schaue ich am liebsten|analyse meiner liste)/i.test(q)) {
    intent.isStatsRequest = true;
  }

  // Upcoming Releases Q&A
  if (/(was kommt bald|neue releases|erscheint bald|bald im kino|kommende filme|kommende anime|release kalender)/i.test(q)) {
    intent.isUpcomingRequest = true;
  }

  // Top Unwatched Watchlist Q&A
  if (
    /(bestbewertet|beste|bester|höchstbewertet|was soll ich als nächstes|welchen film.*watchlist|top.*watchlist)/i.test(q) &&
    !intent.infoQueryTitle
  ) {
    intent.isTopWatchlistRequest = true;
  }

  // Person / Director / Actor / Studio query ("Filme von Christopher Nolan", "mit Ryan Gosling")
  const personMatch = rawPrompt.match(/(?:filme von|serien von|anime von|regie|von regisseur|mit schauspieler|filme mit|mit)\s+([A-ZÄÖÜa-zäöüß0-9\s.-]{3,32})/i);
  if (
    personMatch?.[1] &&
    !/(mir|dir|uns|freunden|familie|guter|hoher|trailer|viel|wenig|komödie|action|horror|thriller)/i.test(
      personMatch[1].trim(),
    )
  ) {
    intent.personQuery = cleanExtractedTitle(personMatch[1]);
  }

  // Dark comedy check first
  if (/(schwarze komödie|dark comedy|satire|makaber|schwarzer humor|horror-komödie)/i.test(q)) {
    intent.wantsDarkComedy = true;
  }

  for (const mood of MOOD_MAP) {
    if (mood.keywords.some((kw) => q.includes(kw))) {
      if (mood.lightComedy && intent.wantsDarkComedy) continue;
      intent.moodGenres.push(...mood.genres);
      if (mood.forbiddenGenres && !intent.wantsDarkComedy) {
        intent.forbiddenGenres.push(...mood.forbiddenGenres);
      }
      if (mood.lightComedy) intent.wantsPureLightComedy = true;
      if (mood.cluster && !intent.vibeCluster) intent.vibeCluster = mood.cluster;
      if (!intent.moodLabel) intent.moodLabel = mood.label;
    }
  }

  // Reference title extraction ("ähnlich wie Drive", "so wie Kindsköpfe", "wie Vinland Saga")
  const simMatch = rawPrompt.match(/(?:ähnlich wie|so ähnlich wie|so wie|wie|similar to|like)\s+([a-zA-Z0-9äöüßÄÖÜ\s:'&.,-]{2,48})/i);
  if (simMatch?.[1] && !intent.isStatsRequest) {
    const cleaned = cleanExtractedTitle(simMatch[1]);
    if (cleaned.length >= 2 && !/^(viel|lange|gut|oft|ist mein)/i.test(cleaned)) {
      intent.referenceTitle = cleaned;
    }
  }

  // Check curated reference alias map for instant tone & anti-clash enrichment
  for (const ref of REFERENCE_VIBE_MAP) {
    const hit = ref.aliases.some(
      (alias) =>
        q.includes(alias) ||
        (intent.referenceTitle && intent.referenceTitle.toLowerCase().includes(alias)),
    );
    if (hit) {
      intent.vibeCluster = ref.cluster;
      intent.moodGenres.push(...ref.genres);
      if (!intent.wantsDarkComedy && ref.forbiddenGenres.length > 0) {
        intent.forbiddenGenres.push(...ref.forbiddenGenres);
      }
      if (ref.cluster === 'buddy_comedy') {
        intent.wantsPureLightComedy = true;
        intent.moodLabel = 'Buddy- & Gute-Laune-Komödie';
      } else if (ref.cluster === 'feelgood_comedy') {
        intent.moodLabel = 'Feel-Good & Herz';
      } else if (ref.cluster === 'dark_comedy') {
        intent.wantsDarkComedy = true;
        intent.wantsPureLightComedy = false;
        intent.forbiddenGenres = [];
      }
      break;
    }
  }

  if (intent.mediaType === 'anime' && intent.wantsPureLightComedy) {
    intent.vibeCluster = 'comedy_anime';
  } else if (intent.mediaType === 'tv' && intent.wantsPureLightComedy) {
    intent.vibeCluster = 'sitcom_comedy';
  }

  if (/\b(zufall|überrasch|egal|pick for me|würfel|roll|irgendwas)\b/.test(q)) {
    intent.isRandomRequest = true;
  }

  // Merge with previous turn intent when this is a follow-up ("noch andere", "aber kürzer", "nur auf Netflix")
  if (intent.isRefinementFollowUp && memory.lastIntent) {
    const prev = memory.lastIntent;
    return {
      ...prev,
      ...Object.fromEntries(
        Object.entries(intent).filter(([, v]) =>
          Array.isArray(v) ? v.length > 0 : v !== undefined && v !== false,
        ),
      ),
      moodGenres: intent.moodGenres.length > 0 ? intent.moodGenres : prev.moodGenres,
      forbiddenGenres: intent.forbiddenGenres.length > 0 ? intent.forbiddenGenres : prev.forbiddenGenres,
      referenceTitle: intent.referenceTitle || prev.referenceTitle,
      vibeCluster: intent.vibeCluster || prev.vibeCluster,
      moodLabel: intent.moodLabel || prev.moodLabel,
      wantsPureLightComedy: intent.wantsDarkComedy
        ? false
        : intent.wantsPureLightComedy || prev.wantsPureLightComedy,
      isMoreFollowUp: intent.isMoreFollowUp,
      isRefinementFollowUp: true,
    };
  }

  intent.moodGenres = Array.from(new Set(intent.moodGenres));
  intent.forbiddenGenres = Array.from(new Set(intent.forbiddenGenres));
  return intent;
}

export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) {
    return { ok: false, message: 'Bitte einen Gemini API-Key eingeben.' };
  }
  try {
    const res = await fetch('/api/ai/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    });
    return (await res.json()) as { ok: boolean; message: string };
  } catch {
    return { ok: false, message: 'Netzwerkfehler beim Testen des Gemini-Keys.' };
  }
}

function isVibeItem(item: MediaItem): item is CuratedVibeItem {
  return 'vibeClusters' in item;
}

function buildFollowUps(intent: ParsedIntent, hasPicks: boolean): string[] {
  if (!hasPicks) {
    return ['Komödie ähnlich wie Kindsköpfe', 'Bester Film auf meiner Watchlist', 'Was kommt bald raus?'];
  }
  const chips: string[] = [];
  if (intent.referenceTitle) {
    chips.push(`Noch andere wie ${intent.referenceTitle}`);
  } else {
    chips.push('Noch andere Vorschläge');
  }
  if (!intent.onlyWatchlist) chips.push('Nur aus meiner Watchlist');
  if (!intent.maxRuntime) chips.push('Aber kürzer als 100 Min.');
  if (!intent.onlyMySubs && !intent.providerId) chips.push('Nur in meinen Abos');
  return chips.slice(0, 3);
}

export async function askRollyAi(
  prompt: string,
  entries: WatchlistEntry[],
  livePool: MediaItem[],
  profile: TasteProfile,
  settings: AppSettings,
  memory: RollyConversationMemory = INITIAL_ROLLY_MEMORY,
): Promise<AiCuratorResponse> {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      reply: 'Frag mich einfach nach einem Vibe, einem Vergleichstitel (z. B. „ähnlich wie Drive“ oder „Anime wie Vinland Saga“) oder deiner Watchlist!',
      picks: [],
      usedGemini: false,
      memory,
    };
  }

  const intent = parseUserIntent(trimmed, memory);
  const lowerQ = trimmed.toLowerCase();
  const shownSet = new Set(intent.isMoreFollowUp || intent.isRefinementFollowUp ? memory.shownKeys : []);

  // Build unified local candidate pool (user entries + curated vibe catalog + curated spotlight + live feeds)
  const combinedMap = new Map<string, MediaItem>();
  const addCandidate = (item: MediaItem) => {
    const key = normalizeKey(item);
    const existing = combinedMap.get(key);
    if (!existing) {
      combinedMap.set(key, item);
    } else if (isVibeItem(item) && !isVibeItem(existing)) {
      combinedMap.set(key, {
        ...existing,
        posterUrl: existing.posterUrl || item.posterUrl,
        summaryDe: existing.summaryDe || item.summaryDe,
        trailerYoutubeId: existing.trailerYoutubeId || item.trailerYoutubeId,
        vibeClusters: item.vibeClusters,
        tone: item.tone,
        similarToAliases: item.similarToAliases,
      } as CuratedVibeItem);
    }
  };

  for (const item of entries) addCandidate(item);
  for (const item of ROLLY_VIBE_CATALOG) addCandidate(item);
  for (const item of CURATED_CATALOG) addCandidate(item);
  for (const item of livePool) addCandidate(item);

  const entryById = new Map(entries.map((e) => [e.id, e]));
  const entryByKey = new Map(entries.map((e) => [normalizeKey(e), e]));

  const commitResponse = (
    reply: string,
    picks: AiRecommendationCard[],
    usedGemini = false,
    suggestPickForMe = false,
    customFollowUps?: string[],
  ): AiCuratorResponse => {
    const newShown = Array.from(
      new Set([...shownSet, ...picks.map((p) => normalizeKey(p.item))]),
    ).slice(-40);
    return {
      reply,
      picks,
      usedGemini,
      suggestPickForMe,
      followUpChips: customFollowUps ?? buildFollowUps(intent, picks.length > 0),
      memory: {
        lastIntent: intent,
        lastReferenceTitle: intent.referenceTitle || memory.lastReferenceTitle,
        shownKeys: newShown,
        turnCount: memory.turnCount + 1,
      },
    };
  };

  /* ==================== MODE 1: PERSONAL STATS & TASTE ANALYSIS ==================== */
  if (intent.isStatsRequest) {
    const topGenres = profile.topGenres.slice(0, 4).map((g) => g.genre);
    const unwatchedGems = entries
      .filter((e) => e.watchStatus === 'watchlist')
      .sort(
        (a, b) =>
          getSortScore(b, b, settings.preferredRatingSource) -
          getSortScore(a, a, settings.preferredRatingSource),
      )
      .slice(0, 3)
      .map((item) => {
        const r = resolveCardRating(item, item, settings.preferredRatingSource);
        return {
          item,
          reason: r
            ? `Top-Highlight auf deiner Watchlist (${r.shortLabel} ${r.displayValue})`
            : 'Starkes Highlight auf deiner Watchlist',
          matchBadge: 'Watchlist',
        };
      });

    const reply = `Du hast bisher ${profile.totalWatched} Titel gesehen (~${profile.totalHoursEstimated} Std.) und ${profile.totalWatchlist} auf deiner Watchlist. Deine Ø-Bewertung liegt bei ${profile.averageRating > 0 ? `${profile.averageRating.toFixed(1)}★` : 'noch offen'}${topGenres.length ? ` — deine Top-Genres sind ${topGenres.join(', ')}` : ''}. Diese 3 ungesehenen Perlen passen perfekt dazu:`;
    return commitResponse(reply, unwatchedGems, false, false, [
      'Noch mehr Top-Watchlist-Tipps',
      'Kurzer Film unter 100 Min.',
      'Komödie ähnlich wie Kindsköpfe',
    ]);
  }

  /* ==================== MODE 2: UPCOMING RELEASES Q&A ==================== */
  if (intent.isUpcomingRequest) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming = Array.from(combinedMap.values())
      .filter(
        (m) =>
          (!intent.mediaType || m.mediaType === intent.mediaType) &&
          (m.statusTag === 'upcoming' ||
            Boolean(m.nextEpisode?.airingAt) ||
            Boolean(m.releaseDate && m.releaseDate > todayIso)),
      )
      .sort((a, b) => {
        const da = a.nextEpisode?.airingAt || a.releaseDate || '9999';
        const db = b.nextEpisode?.airingAt || b.releaseDate || '9999';
        return da.localeCompare(db);
      })
      .slice(0, 5)
      .map((item) => {
        const dateStr = item.nextEpisode?.airingAt || item.releaseDate;
        const cd = formatCountdown(dateStr);
        return {
          item,
          reason: item.nextEpisode
            ? `Folge ${item.nextEpisode.episode} · ${cd?.text ?? formatGermanDate(dateStr)}`
            : `Release ${formatGermanDate(dateStr)}${cd && !cd.isPast ? ` (${cd.text})` : ''}`,
          matchBadge: entryByKey.has(normalizeKey(item)) ? 'Watchlist' : 'Bald neu',
        };
      });

    const reply =
      upcoming.length > 0
        ? `Hier sind die nächsten ${upcoming.length} spannenden Releases & neuen Episoden:`
        : 'Aktuell stehen keine baldigen Releases für diesen Filter an — schau mal in den Release-Kalender!';
    return commitResponse(reply, upcoming, false, false, [
      'Nur kommende Anime',
      'Nur kommende Filme',
      'Bester Film auf meiner Watchlist',
    ]);
  }

  /* ==================== MODE 3: DIRECT INFO / SUMMARY / STREAMING / FINANCE Q&A ==================== */
  if (intent.infoQueryTitle) {
    const targetLower = intent.infoQueryTitle.toLowerCase();
    let target: MediaItem | undefined = Array.from(combinedMap.values()).find(
      (c) =>
        c.title.toLowerCase() === targetLower ||
        c.originalTitle?.toLowerCase() === targetLower ||
        c.title.toLowerCase().includes(targetLower),
    );

    if (!target) {
      const liveHits = await searchAllMedia(intent.infoQueryTitle, intent.mediaType ?? 'all', settings);
      target = liveHits[0];
    }

    if (target) {
      const rich = await fetchRichDetails(target, settings);
      const entry = entryById.get(rich.id) || entryByKey.get(normalizeKey(rich));
      const summary = rich.summaryDe || rich.overview;
      const providersText =
        rich.providers.length > 0
          ? rich.providers.map((p) => p.name).join(', ')
          : 'JustWatch / Details öffnen';
      const financeText =
        rich.facts?.budgetUsd || rich.facts?.boxOfficeUsd
          ? `Budget: ${formatCurrencyCompact(rich.facts.budgetUsd)} · Box Office: ${formatCurrencyCompact(rich.facts.boxOfficeUsd)}`
          : 'Finanzdaten leider nicht hinterlegt';

      let reply = '';
      if (intent.infoQueryKind === 'streaming') {
        reply = `„${rich.title}“ (${rich.year ?? ''}) findest du aktuell über: ${providersText}. Klick auf Details für alle Kauf-/Leih-Links & JustWatch!`;
      } else if (intent.infoQueryKind === 'finance') {
        reply = `Finanzen zu „${rich.title}“: ${financeText}.`;
      } else {
        reply = summary
          ? `Kurz zu „${rich.title}“: ${summary.slice(0, 290)}${summary.length > 290 ? '…' : ''}`
          : `Ich habe „${rich.title}“ gefunden — klick auf Details für alle Bewertungen, Trailer & Infos!`;
      }

      return commitResponse(
        reply,
        [
          {
            item: rich,
            reason:
              intent.infoQueryKind === 'finance'
                ? financeText
                : rich.genres.slice(0, 3).join(' · ') || 'Direkter Treffer',
            matchBadge: entry ? 'In Liste' : 'Info',
          },
        ],
        false,
        false,
        [`Ähnlich wie ${rich.title}`, 'Wo kann ich das streamen?', 'Bester Film auf meiner Watchlist'],
      );
    }
  }

  /* ==================== MODE 4: OPTIONAL GEMINI 4 HYDROGEN MODE ==================== */
  const looksLikeDirectTitleSearch =
    trimmed.split(/\s+/).length <= 3 &&
    !intent.moodLabel &&
    !intent.isRandomRequest &&
    !intent.referenceTitle &&
    !intent.vibeCluster &&
    !intent.isTopWatchlistRequest &&
    !intent.personQuery &&
    !intent.isRefinementFollowUp;

  if (settings.geminiApiKey.trim() && !looksLikeDirectTitleSearch) {
    try {
      const compactLibrary = entries
        .filter((e) => e.watchStatus === 'watchlist' || e.watchStatus === 'watching')
        .slice(0, 45)
        .map((e) => ({
          title: e.title,
          type: e.mediaType,
          year: e.year,
          genres: e.genres.slice(0, 3),
          runtime: e.runtimeMinutes,
          rating: getSortScore(e, e, settings.preferredRatingSource),
        }));

      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: settings.geminiApiKey.trim(),
          prompt:
            intent.isMoreFollowUp && memory.lastReferenceTitle
              ? `Gib mir weitere andere Empfehlungen ähnlich wie ${memory.lastReferenceTitle} (nicht: ${Array.from(shownSet).slice(0, 10).join(', ')})`
              : trimmed,
          topGenres: profile.topGenres.slice(0, 5).map((g) => g.genre),
          subscriptions: settings.mySubscriptions,
          watchlistSample: compactLibrary,
        }),
      });

      if (res.ok) {
        const aiJson = (await res.json()) as {
          reply?: string;
          recommendations?: { title: string; mediaType?: MediaType; reason: string; year?: number }[];
        };

        if (aiJson.reply && Array.isArray(aiJson.recommendations) && aiJson.recommendations.length > 0) {
          const allLocal = Array.from(combinedMap.values());
          const picks: AiRecommendationCard[] = [];
          for (const rec of aiJson.recommendations.slice(0, 5)) {
            const match =
              allLocal.find((c) => c.title.toLowerCase() === rec.title.toLowerCase()) ||
              allLocal.find((c) => c.title.toLowerCase().includes(rec.title.toLowerCase()));

            if (match) {
              picks.push({ item: match, reason: rec.reason, matchBadge: 'Gemini AI' });
            } else {
              picks.push({
                item: {
                  id: `ai-${rec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                  title: rec.title,
                  mediaType: rec.mediaType ?? intent.mediaType ?? 'movie',
                  year: rec.year,
                  genres: [],
                  providers: [],
                  letterboxdUrl: `https://letterboxd.com/search/${encodeURIComponent(rec.title)}/`,
                  source: 'curated',
                },
                reason: rec.reason,
                matchBadge: 'Gemini Tipp',
              });
            }
          }
          return commitResponse(aiJson.reply, picks, true, Boolean(intent.isRandomRequest));
        }
      }
    } catch {
      // Fall through cleanly to our live smart local + Letterboxd/AniList curator!
    }
  }

  /* ==================== MODE 5: LIVE "SIMILAR TO ANY MOVIE OR ANIME" ENGINE ==================== */
  if (intent.referenceTitle && !intent.onlyWatchlist) {
    const refLower = intent.referenceTitle.toLowerCase();
    const allPool = Array.from(combinedMap.values());
    const escapedRef = refLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordBoundaryRe = new RegExp(`\\b${escapedRef}\\b`, 'i');

    // Prioritize EXACT title match first, then whole-word match, never let "Taxi Driver" hijack "Drive"!
    const localRef =
      allPool.find(
        (c) => c.title.toLowerCase() === refLower || c.originalTitle?.toLowerCase() === refLower,
      ) ||
      allPool.find(
        (c) => wordBoundaryRe.test(c.title) || (c.originalTitle ? wordBoundaryRe.test(c.originalTitle) : false),
      );

    const wantsAnimeSim =
      intent.mediaType === 'anime' || localRef?.mediaType === 'anime';

    let liveSimilarItems: (MediaItem & { matchReason?: string })[] = [];
    let resolvedRefTitle = localRef?.title || intent.referenceTitle;
    let resolvedRefOverview: string | undefined = localRef?.overview;
    let resolvedRefGenres: string[] = localRef?.genres ?? [];

    if (wantsAnimeSim) {
      const alSim = await fetchLiveSimilarAnime(resolvedRefTitle, 12);
      if (alSim.items.length > 0) {
        resolvedRefTitle = alSim.referenceTitle || resolvedRefTitle;
        liveSimilarItems = alSim.items;
      }
    } else {
      // Research reference title + find genuinely similar movies or series (Wikipedia + JustWatch + optional TMDB)
      const extractedSlug =
        localRef?.letterboxdSlug ||
        localRef?.letterboxdUrl?.match(/letterboxd\.com\/film\/([^/]+)/i)?.[1];

      const lbSim = await fetchLiveSimilarMovies(
        {
          slug: extractedSlug,
          title: localRef?.originalTitle || resolvedRefTitle,
          mediaType: intent.mediaType === 'tv' ? 'tv' : intent.mediaType === 'movie' ? 'movie' : undefined,
          country: settings.region,
          language: settings.language,
          tmdbKey: settings.tmdbApiKey,
        },
        12,
      );
      if (lbSim.referenceTitle) resolvedRefTitle = lbSim.referenceTitle;
      if (lbSim.referenceOverview) resolvedRefOverview = lbSim.referenceOverview;
      if (lbSim.referenceGenres?.length) resolvedRefGenres = lbSim.referenceGenres;
      if (lbSim.items.length > 0) {
        liveSimilarItems = lbSim.items;
      }
    }

    const refIsLightComedy =
      resolvedRefGenres.some((g) => /komödie|comedy/i.test(g)) &&
      !resolvedRefGenres.some((g) => DARK_CLASH_GENRES.has(g.toLowerCase()));

    // Merge curated vibe matches if we also matched a known vibe cluster (e.g. buddy_comedy for Kindsköpfe!)
    const clusterExtras = intent.vibeCluster
      ? ROLLY_VIBE_CATALOG.filter(
          (v) =>
            v.vibeClusters.includes(intent.vibeCluster!) &&
            (!intent.mediaType || v.mediaType === intent.mediaType),
        )
      : [];

    const mergedSimPool: (MediaItem & { matchReason?: string })[] = [];
    const seenSim = new Set<string>();
    for (const candidate of [...liveSimilarItems, ...clusterExtras]) {
      const key = normalizeKey(candidate);
      if (seenSim.has(key)) continue;
      if (shownSet.has(key)) continue;
      if (candidate.title.toLowerCase() === resolvedRefTitle.toLowerCase()) continue;

      // Merge with user's existing entry if already in library
      const userEntry = entryByKey.get(key);
      const candReason = (candidate as MediaItem & { matchReason?: string }).matchReason;
      const item: MediaItem & { matchReason?: string } = userEntry
        ? {
            ...userEntry,
            posterUrl: userEntry.posterUrl || candidate.posterUrl,
            overview: userEntry.overview || candidate.overview,
            runtimeMinutes: userEntry.runtimeMinutes || candidate.runtimeMinutes,
            genres: userEntry.genres.length > 0 ? userEntry.genres : candidate.genres,
            ratings: { ...(candidate.ratings ?? {}), ...(userEntry.ratings ?? {}) },
            matchReason: candReason,
          }
        : candidate;

      // Apply user's extra constraints (runtime, year, rating, provider, anti-tone-clash)
      if (intent.maxRuntime && item.runtimeMinutes && item.runtimeMinutes > intent.maxRuntime) continue;
      if (intent.minRuntime && item.runtimeMinutes && item.runtimeMinutes < intent.minRuntime) continue;
      if (intent.minYear && item.year && item.year < intent.minYear) continue;
      if (intent.maxYear && item.year && item.year > intent.maxYear) continue;
      if (intent.providerId && !item.providers.some((p) => p.id === intent.providerId)) continue;
      if (
        intent.onlyMySubs &&
        !item.providers.some((p) => p.accessType === 'flatrate' && settings.mySubscriptions.includes(p.id))
      ) {
        continue;
      }
      if ((intent.wantsPureLightComedy || refIsLightComedy) && !intent.wantsDarkComedy) {
        const gLower = item.genres.map((g) => g.toLowerCase());
        if (gLower.some((g) => DARK_CLASH_GENRES.has(g))) continue;
        if (item.overview && DARK_OVERVIEW_PATTERNS.test(item.overview)) continue;
      }

      seenSim.add(key);
      mergedSimPool.push(item);
    }

    if (mergedSimPool.length > 0) {
      // Rank: prioritize unwatched Watchlist hits first, then researched similarity order!
      const ranked = mergedSimPool
        .map((item, idx) => {
          const entry = entryByKey.get(normalizeKey(item));
          const isUnwatchedWatchlist = entry?.watchStatus === 'watchlist';
          const isAlreadyWatched = entry?.watchStatus === 'watched';
          const score =
            (isUnwatchedWatchlist ? 50 : 0) -
            (isAlreadyWatched ? 35 : 0) +
            Math.max(0, 24 - idx * 2) +
            getSortScore(item, entry, settings.preferredRatingSource);
          return { item, entry, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);

      const picks: AiRecommendationCard[] = ranked.map(({ item, entry }) => {
        const parts: string[] = [];
        if (entry?.watchStatus === 'watchlist') parts.push('Schon auf deiner Watchlist!');
        else if (entry?.watchStatus === 'watched') parts.push('Bereits gesehen');
        parts.push(
          item.matchReason ||
            (wantsAnimeSim
              ? `Top AniList-Match zu ${resolvedRefTitle}`
              : `Ähnlich wie ${resolvedRefTitle}`),
        );
        if (item.runtimeMinutes) parts.push(`${item.runtimeMinutes} Min.`);
        return {
          item,
          reason: parts.slice(0, 2).join(' · '),
          matchBadge:
            entry?.watchStatus === 'watchlist'
              ? 'Watchlist'
              : wantsAnimeSim
                ? 'AniList-Match'
                : 'Recherchiert',
        };
      });

      const shortRefBlurb =
        !intent.isMoreFollowUp && resolvedRefOverview
          ? ` („${resolvedRefOverview.slice(0, 110).trim()}${resolvedRefOverview.length > 110 ? '…' : ''}“)`
          : '';

      const reply = intent.isMoreFollowUp
        ? `Hier sind ${picks.length} weitere Treffer ähnlich wie „${resolvedRefTitle}“` +
          `${intent.maxRuntime ? ` (unter ${intent.maxRuntime} Min.)` : ''}:`
        : `Zu „${resolvedRefTitle}“${shortRefBlurb} passen diese ${picks.length} recherchierten Empfehlungen:`;

      return commitResponse(reply, picks, false, false);
    }

    // Never fall back to random genre-only catalog picks when the user explicitly asked for a specific title!
    return commitResponse(
      `Ich konnte für „${resolvedRefTitle}“ gerade keine weiteren verifizierten Matches finden, die zu deinen Filtern passen. ` +
        `Prüfe eventuell die Schreibweise oder hinterlege in den Einstellungen einen kostenlosen TMDB API-Key für noch tiefere Empfehlungen.`,
      [],
      false,
      false,
    );
  }

  /* ==================== MODE 6: DIRECT TITLE SEARCH ==================== */
  if (looksLikeDirectTitleSearch) {
    const liveHits = await searchAllMedia(trimmed, intent.mediaType ?? 'all', settings);
    for (const hit of liveHits.slice(0, 8)) {
      addCandidate(hit);
    }
  }

  /* ==================== MODE 7: SMART TONE-AWARE LOCAL & WATCHLIST SCORING ==================== */
  const allCandidates = Array.from(combinedMap.values());
  const scored: { item: MediaItem; score: number; reason: string; matchBadge?: string }[] = [];
  const forbiddenLower = new Set(intent.forbiddenGenres.map((g) => g.toLowerCase()));

  for (const item of allCandidates) {
    const key = normalizeKey(item);
    if (shownSet.has(key)) continue;

    const entry = entryById.get(item.id) || entryByKey.get(key);
    if (intent.mediaType && item.mediaType !== intent.mediaType) continue;
    if ((intent.onlyWatchlist || intent.isTopWatchlistRequest) && entry?.watchStatus !== 'watchlist') {
      continue;
    }
    if (intent.providerId && !item.providers.some((p) => p.id === intent.providerId)) continue;
    if (
      intent.onlyMySubs &&
      !item.providers.some((p) => p.accessType === 'flatrate' && settings.mySubscriptions.includes(p.id))
    ) {
      continue;
    }
    if (intent.maxRuntime && item.runtimeMinutes && item.runtimeMinutes > intent.maxRuntime) continue;
    if (intent.minRuntime && item.runtimeMinutes && item.runtimeMinutes < intent.minRuntime) continue;
    if (intent.minYear && item.year && item.year < intent.minYear) continue;
    if (intent.maxYear && item.year && item.year > intent.maxYear) continue;

    const rating10 = getSortScore(item, entry, settings.preferredRatingSource);
    if (intent.minRating10 && rating10 > 0 && rating10 < intent.minRating10) continue;

    // Person filter (director / actor / studio)
    if (intent.personQuery) {
      const pq = intent.personQuery.toLowerCase();
      const hitPerson =
        item.facts?.directors?.some((d) => d.toLowerCase().includes(pq)) ||
        item.facts?.cast?.some((c) => c.toLowerCase().includes(pq)) ||
        item.facts?.studios?.some((s) => s.toLowerCase().includes(pq)) ||
        item.facts?.creators?.some((c) => c.toLowerCase().includes(pq));
      if (!hitPerson) continue;
    }

    const itemGenresLower = item.genres.map((g) => g.toLowerCase());
    const primaryGenre = itemGenresLower[0] ?? '';
    const overviewCombined = `${item.overview ?? ''} ${item.summaryDe ?? ''} ${item.facts?.tagline ?? ''}`;

    // Strict anti-tone-clash filter for lighthearted comedies
    if (intent.wantsPureLightComedy && !intent.wantsDarkComedy) {
      const hasDarkGenre = itemGenresLower.some((g) => DARK_CLASH_GENRES.has(g));
      const hasDarkOverview = DARK_OVERVIEW_PATTERNS.test(overviewCombined);
      const isDarkVibeItem = isVibeItem(item) && (item.tone === 'dark_satire' || item.tone === 'intense');
      const primaryIsComedyOrFamily =
        primaryGenre === 'comedy' ||
        primaryGenre === 'komödie' ||
        primaryGenre === 'family' ||
        primaryGenre === 'familie';

      if (hasDarkGenre || isDarkVibeItem) continue;
      if (hasDarkOverview && !primaryIsComedyOrFamily) continue;
      if (primaryGenre === 'drama' && !isVibeItem(item)) continue;
    }

    if (forbiddenLower.size > 0 && !looksLikeDirectTitleSearch) {
      const clashes = itemGenresLower.filter((g) => forbiddenLower.has(g));
      if (clashes.length > 0 && !(isVibeItem(item) && item.vibeClusters.includes(intent.vibeCluster!))) {
        continue;
      }
    }

    let score = 0;
    const reasons: string[] = [];
    let matchBadge: string | undefined = entry?.watchStatus === 'watchlist' ? 'Watchlist' : undefined;

    if (intent.isTopWatchlistRequest) {
      score += rating10 * 14;
      const r = resolveCardRating(item, entry, settings.preferredRatingSource);
      if (r) reasons.push(`Top bewertet (${r.shortLabel} ${r.displayValue})`);
      if (item.runtimeMinutes) reasons.push(`${item.runtimeMinutes} Min.`);
    }

    if (intent.personQuery) {
      score += 80;
      reasons.push(`Treffer für ${intent.personQuery}`);
    }

    const titleLower = item.title.toLowerCase();
    if (titleLower === lowerQ) {
      score += 130;
      reasons.push('Exakter Treffer');
    } else if (titleLower.includes(lowerQ) || item.originalTitle?.toLowerCase().includes(lowerQ)) {
      score += 90;
      reasons.push('Direkter Suchtreffer');
    }

    if (isVibeItem(item) && intent.vibeCluster && item.vibeClusters.includes(intent.vibeCluster)) {
      score += 72;
      reasons.push(intent.moodLabel ?? 'Perfekter Vibe-Match');
      if (!matchBadge) matchBadge = 'Vibe-Match';
    }

    if (intent.moodGenres.length > 0) {
      const wantedLower = intent.moodGenres.map((w) => w.toLowerCase());
      const matched = item.genres.filter((g) => wantedLower.includes(g.toLowerCase()));
      if (matched.length > 0) {
        const primaryMatched = wantedLower.includes(primaryGenre);
        score += primaryMatched ? 38 : 14;
        score += Math.max(0, matched.length - 1) * 12;
        if (reasons.length === 0) reasons.push(intent.moodLabel ?? matched[0]);
      }
    }

    if (!looksLikeDirectTitleSearch && !intent.isTopWatchlistRequest) {
      if (entry?.watchStatus === 'watchlist') {
        score += 14;
        if (!reasons.includes('Auf deiner Watchlist')) reasons.push('Auf deiner Watchlist');
      } else if (entry?.watchStatus === 'watched') {
        score -= 18;
      }
    }

    score += Math.min(rating10, 9.5) * 2.0;

    const ownedSub = item.providers.find(
      (p) => p.accessType === 'flatrate' && settings.mySubscriptions.includes(p.id),
    );
    if (ownedSub) {
      score += 8;
      reasons.push(`Auf ${ownedSub.name}`);
    }

    if (intent.isRandomRequest) {
      score += Math.random() * 28;
    }

    const minThreshold = intent.isTopWatchlistRequest
      ? 10
      : intent.wantsPureLightComedy || intent.vibeCluster
        ? 30
        : 18;

    if (score >= minThreshold || intent.isRandomRequest || intent.personQuery) {
      scored.push({
        item,
        score,
        reason: reasons.slice(0, 2).join(' · ') || 'Top-Empfehlung nach deinem Geschmack',
        matchBadge,
      });
    }
  }

  const topPicks = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ item, reason, matchBadge }) => ({ item, reason, matchBadge }));

  let reply = '';
  if (topPicks.length === 0) {
    reply = `Für „${trimmed}“ habe ich mit diesen engen Filtern keinen neuen Treffer gefunden. Probier ein anderes Stichwort, lockere den Filter oder dreh die Filmrolle im „Pick for Me“-Menü!`;
  } else if (intent.personQuery) {
    reply = `Hier sind passende Titel mit/von ${intent.personQuery} aus deiner Liste & Datenbank:`;
  } else if (intent.isTopWatchlistRequest) {
    reply = `Das sind die ${topPicks.length} am höchsten bewerteten ungesehenen Titel auf deiner Watchlist:`;
  } else if (looksLikeDirectTitleSearch) {
    reply = `Hier sind die besten Treffer für „${trimmed}“ — klick auf Details für Summary, Box Office & Trailer:`;
  } else if (intent.moodLabel) {
    reply = `Für ${intent.moodLabel}${intent.maxRuntime ? ` (unter ${intent.maxRuntime} Min.)` : ''} habe ich diese ${topPicks.length} passenden Tipps:`;
  } else if (intent.isRandomRequest) {
    reply = `Hier sind ${topPicks.length} handverlesene Überraschungs-Tipps für dich:`;
  } else {
    reply = `Hier sind meine ${topPicks.length} besten Empfehlungen für „${trimmed}“:`;
  }

  return commitResponse(
    reply,
    topPicks,
    false,
    Boolean(intent.isRandomRequest || topPicks.length === 0),
  );
}
