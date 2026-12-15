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
import { tr } from '../utils/i18n';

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
      'black comedy',
      'dark humor',
      'dark humour',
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
      'hilarious',
      'laugh',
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
      'relaxed',
      'comforting',
      'calm',
      'lighthearted',
      'light-hearted',
      'heartwarming',
    ],
    genres: ['Comedy', 'Komödie', 'Romantik', 'Romance', 'Familie', 'Family', 'Animation', 'Slice of Life'],
    forbiddenGenres: ['Horror', 'Thriller', 'War', 'Krieg'],
    label: 'Gemütlich & Feel-Good',
    cluster: 'feelgood_comedy',
  },
  {
    keywords: ['romantisch', 'romantik', 'liebesfilm', 'date night', 'romance', 'romcom', 'romantic', 'love story'],
    genres: ['Romantik', 'Romance', 'Comedy', 'Komödie'],
    forbiddenGenres: ['Horror', 'War', 'Krieg'],
    label: 'Romantik & Date-Night',
  },
  {
    keywords: ['familie', 'familienfilm', 'kinder', 'family', 'animation', 'zeichentrick', 'pixar', 'ghibli', 'kids', 'cartoon'],
    genres: ['Familie', 'Family', 'Animation', 'Abenteuer', 'Adventure', 'Fantasy'],
    forbiddenGenres: ['Horror', 'Thriller', 'Crime'],
    label: 'Familie & Animation',
  },
  {
    keywords: ['spannend', 'thriller', 'nervenkitzel', 'packend', 'düster', 'dark', 'mystery', 'krimi', 'crime', 'plot twist', 'twist', 'suspense', 'thrilling', 'gripping'],
    genres: ['Thriller', 'Mystery', 'Krimi', 'Crime', 'Horror', 'Dark Fantasy'],
    label: 'Spannend & Mystery',
  },
  {
    keywords: ['sci-fi', 'scifi', 'science fiction', 'mindfuck', 'mind-bending', 'weltraum', 'space', 'zukunft', 'cyberpunk', 'zeitreise', 'time travel', 'future'],
    genres: ['Sci-Fi', 'Science Fiction', 'Sci-Fi & Fantasy', 'Mystery', 'Thriller'],
    label: 'Sci-Fi & Mind-Bending',
    cluster: 'mindbending_scifi',
  },
  {
    keywords: ['traurig', 'emotional', 'heulen', 'tiefgründig', 'drama', 'berührend', 'herz', 'sad', 'cry', 'deep', 'moving'],
    genres: ['Drama', 'Romantik', 'Romance'],
    label: 'Emotional & Tiefgründig',
  },
  {
    keywords: ['action', 'adrenalin', 'kampf', 'explosiv', 'episch', 'abenteuer', 'superhelden', 'epic', 'fight', 'superhero', 'adventure'],
    genres: ['Action', 'Abenteuer', 'Adventure', 'Action & Abenteuer'],
    label: 'Action & Episch',
  },
  {
    keywords: ['horror', 'grusel', 'scary', 'halloween', 'angst', 'schocker', 'creepy'],
    genres: ['Horror', 'Thriller', 'Mystery', 'Supernatural'],
    label: 'Grusel & Horror',
  },
  {
    keywords: ['doku', 'dokumentation', 'documentary', 'wahre geschichte', 'true story'],
    genres: ['Doku', 'Documentary', 'History', 'Geschichte'],
    label: 'Dokumentation & Geschichte',
  },
];

/** Kurze englische Wörter nur als ganzes Wort („cry“ nicht in „Crystal“). */
const WHOLE_WORD_KEYWORDS = new Set([
  'laugh', 'calm', 'kids', 'cartoon', 'future', 'sad', 'cry', 'deep', 'moving', 'epic', 'fight', 'creepy',
]);

function mentions(query: string, keyword: string): boolean {
  return WHOLE_WORD_KEYWORDS.has(keyword) ? new RegExp(`\\b${keyword}\\b`).test(query) : query.includes(keyword);
}

const MOOD_LABELS_EN: Record<string, string> = {
  'Schwarze Komödie & Satire': 'Dark comedy & satire',
  'Leichte Komödie & Spaß': 'Light comedy & fun',
  'Gemütlich & Feel-Good': 'Cozy & feel-good',
  'Romantik & Date-Night': 'Romance & date night',
  'Familie & Animation': 'Family & animation',
  'Spannend & Mystery': 'Suspense & mystery',
  'Sci-Fi & Mind-Bending': 'Sci-fi & mind-bending',
  'Emotional & Tiefgründig': 'Emotional & profound',
  'Action & Episch': 'Action & epic',
  'Grusel & Horror': 'Spooky & horror',
  'Dokumentation & Geschichte': 'Documentary & history',
  'Buddy- & Gute-Laune-Komödie': 'Buddy & good-mood comedy',
  'Feel-Good & Herz': 'Feel-good & heart',
};

/** Intern bleibt das Label deutsch; übersetzt wird erst bei der Ausgabe. */
function moodText(label: string | undefined): string | undefined {
  return label === undefined ? undefined : tr(label, MOOD_LABELS_EN[label] ?? label);
}

function normalizeKey(item: Pick<MediaItem, 'mediaType' | 'title'>): string {
  return `${item.mediaType}:${item.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, '')}`;
}

function cleanExtractedTitle(raw: string): string {
  return raw
    .replace(/[?!.,;:„“"']+$/g, '')
    .replace(/^[„“"']+/g, '')
    .replace(/\b(bitte|oder so|halt|einfach|mal|streamen|schauen|sehen|gibt es|auf netflix|auf prime|please|stream|watch|online|on netflix|on prime)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseUserIntent(rawPrompt: string, memory: RollyConversationMemory): ParsedIntent {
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
    /^(mehr|noch mehr|noch andere|andere|weitere|noch welche|kenne ich schon|andere bitte|mehr davon|noch ein paar|gib mir andere|more\b|show me more|some more|another\b|others?\b|different ones|give me (more|others))/i.test(
      q,
    )
  ) {
    intent.isMoreFollowUp = true;
  }

  // Detect refinement follow-up ("aber kürzer", "nur auf netflix", "nur watchlist", "etwas neueres", "lieber als serie")
  if (
    memory.lastIntent &&
    (/^(aber|und|nur|lieber|eher|etwas|bitte nur|gib mir nur|(but|and|only|just|rather|instead|something)\b)/i.test(q) || intent.isMoreFollowUp)
  ) {
    intent.isRefinementFollowUp = true;
  }

  if (/\banime\b/.test(q)) intent.mediaType = 'anime';
  else if (/\b(serie|serien|series|show|shows|tv|sitcom|binge)\b/.test(q)) intent.mediaType = 'tv';
  else if (/\b(film|filme|films|movie|movies|kino)\b/.test(q)) intent.mediaType = 'movie';

  // Runtime constraints
  const minMatch = q.match(/(?:unter|max|bis|<|kürzer als|under|below|up to|shorter than|less than)\s*(\d{2,3})\s*(?:min|minuten|minutes)/);
  if (minMatch) intent.maxRuntime = Number.parseInt(minMatch[1], 10);
  else if (/(?:unter|max|bis|kürzer als|under|below|up to|shorter than|less than)\s*2\s*(?:h|std|stunden|hr|hours)/.test(q)) intent.maxRuntime = 120;
  else if (/(?:unter|max|bis|kürzer als|under|below|up to|shorter than|less than)\s*1[.,]5\s*(?:h|std|stunden|hr|hours)/.test(q)) intent.maxRuntime = 95;
  else if (/\b(kurz|kurzer|kurze|kürzer|kürzeres|schnell|short|shorter|quick)\b/.test(q)) intent.maxRuntime = 100;
  else if (/\b(epos|lang|langer|längere|überlänge|long|longer)\b/.test(q)) intent.minRuntime = 140;

  // Era / year constraints
  if (/\b(neu|neuer|neueres|aktuell|aktuelle|modern|2020er|ab 2020|new|newer|recent|latest|since 2020)\b/.test(q)) {
    intent.minYear = 2020;
  } else if (/\b(klassiker|alt|älter|ältere|retro|90er|80er|classic|classics|old|older|90s|80s)\b/.test(q)) {
    intent.maxYear = 1999;
  }
  const yearMatch = q.match(/(?:\bab|nach|seit|after|since|from)\s*(19\d\d|20\d\d)/);
  if (yearMatch) intent.minYear = Number.parseInt(yearMatch[1], 10);

  if (/\b(top|beste|bester|bestbewertet|bestbewertete|bestbewerteter|meisterwerk|hoch bewertet|über 4|über 8|gut bewertet|best|top rated|highly rated|masterpiece|above 4|over 4)\b/.test(q)) {
    intent.minRating10 = 8.0;
  }

  if (/\b(watchlist|meine liste|ungesehen|ungesehene|ungesehener|meiner liste|my list|unwatched)\b/.test(q)) {
    intent.onlyWatchlist = true;
  }
  if (/\b(mein abo|meinen abos|meine abos|sofort streamen|my subscriptions?|my services|stream now)\b/.test(q)) {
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
  const summaryQ = rawPrompt.match(/(?:worum geht es in|worum gehts in|handlung von|summary von|erzähl mir über|was ist|summary of|tell me about|plot of)\s+(.+)/i) ??
    rawPrompt.match(/what(?:'s|’s| is)\s+(.+?)\s+about\b/i);
  const streamQ = rawPrompt.match(/(?:wo kann ich|wo läuft|wo streamt|wo gibt es|where can i (?:watch|stream)|where to (?:watch|stream)|where is)\s+(.+?)(?:\s+streaming\??)?$/i);
  const financeQ = rawPrompt.match(/(?:budget von|einnahmen von|box office von|wie viel hat|budget of|box office of|how much did)\s+(.+?)(?:\s+(?:make|earn|gross)\??)?$/i);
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
  if (/(mein geschmack|meinen geschmack|meine statistik|statistiken|wie viel habe ich|was schaue ich am liebsten|analyse meiner liste|my taste|my stats|statistics|how much have i watched|what do i watch most)/i.test(q)) {
    intent.isStatsRequest = true;
  }

  // Upcoming Releases Q&A
  if (/(was kommt bald|neue releases|erscheint bald|bald im kino|kommende filme|kommende anime|release kalender|coming (?:out )?soon|new releases|upcoming|release calendar)/i.test(q)) {
    intent.isUpcomingRequest = true;
  }

  // Top Unwatched Watchlist Q&A
  if (
    /(bestbewertet|beste|bester|höchstbewertet|was soll ich als nächstes|welchen film.*watchlist|top.*watchlist|\bbest\b|highest.rated|what should i watch next)/i.test(q) &&
    !intent.infoQueryTitle
  ) {
    intent.isTopWatchlistRequest = true;
  }

  // Person / Director / Actor / Studio query ("Filme von Christopher Nolan", "mit Ryan Gosling")
  const personMatch = rawPrompt.match(/(?:filme von|serien von|anime von|regie|von regisseur|mit schauspieler|filme mit|\bmit|movies by|films by|series by|anime by|directed by|starring|movies with|films with)\s+([A-ZÄÖÜa-zäöüß0-9\s.-]{3,32})/i);
  if (
    personMatch?.[1] &&
    !/(mir|dir|uns|freunden|familie|guter|hoher|trailer|viel|wenig|komödie|action|horror|thriller|\bme\b|\bus\b|friends|family|\bgood\b|\bhigh\b|comedy)/i.test(
      personMatch[1].trim(),
    )
  ) {
    intent.personQuery = cleanExtractedTitle(personMatch[1]);
  }

  // Dark comedy check first
  if (/(schwarze komödie|dark comedy|black comedy|dark humou?r|satire|makaber|schwarzer humor|horror-komödie)/i.test(q)) {
    intent.wantsDarkComedy = true;
  }

  for (const mood of MOOD_MAP) {
    if (mood.keywords.some((kw) => mentions(q, kw))) {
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

  if (/\b(zufall|überrasch|egal|pick for me|würfel|roll|irgendwas|random|surprise|anything|whatever)/.test(q)) {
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
    return { ok: false, message: tr('Bitte einen Gemini API-Key eingeben.', 'Please enter a Gemini API key.') };
  }
  try {
    const res = await fetch('/api/ai/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    });
    return (await res.json()) as { ok: boolean; message: string };
  } catch {
    return { ok: false, message: tr('Netzwerkfehler beim Testen des Gemini-Keys.', 'Network error while testing the Gemini key.') };
  }
}

function isVibeItem(item: MediaItem): item is CuratedVibeItem {
  return 'vibeClusters' in item;
}

function buildFollowUps(intent: ParsedIntent, hasPicks: boolean): string[] {
  if (!hasPicks) {
    return [
      tr('Komödie ähnlich wie Kindsköpfe', 'Comedy similar to Grown Ups'),
      tr('Bester Film auf meiner Watchlist', 'Best movie on my watchlist'),
      tr('Was kommt bald raus?', 'What is coming soon?'),
    ];
  }
  const chips: string[] = [];
  if (intent.referenceTitle) {
    chips.push(tr(`Noch andere wie ${intent.referenceTitle}`, `More like ${intent.referenceTitle}`));
  } else {
    chips.push(tr('Noch andere Vorschläge', 'More suggestions'));
  }
  if (!intent.onlyWatchlist) chips.push(tr('Nur aus meiner Watchlist', 'Only from my watchlist'));
  if (!intent.maxRuntime) chips.push(tr('Aber kürzer als 100 Min.', 'But shorter than 100 min'));
  if (!intent.onlyMySubs && !intent.providerId) chips.push(tr('Nur in meinen Abos', 'Only on my subscriptions'));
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
      reply: tr('Frag mich einfach nach einem Vibe, einem Vergleichstitel (z. B. „ähnlich wie Drive“ oder „Anime wie Vinland Saga“) oder deiner Watchlist!', 'Just ask me for a vibe, a comparison title (e.g. “similar to Drive” or “anime like Vinland Saga”) or your watchlist!'),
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
            ? tr(`Top-Highlight auf deiner Watchlist (${r.shortLabel} ${r.displayValue})`, `Top highlight on your watchlist (${r.shortLabel} ${r.displayValue})`)
            : tr('Starkes Highlight auf deiner Watchlist', 'Strong highlight on your watchlist'),
          matchBadge: 'Watchlist',
        };
      });

    const reply = tr(
      `Du hast bisher ${profile.totalWatched} Titel gesehen (~${profile.totalHoursEstimated} Std.) und ${profile.totalWatchlist} auf deiner Watchlist. Deine Ø-Bewertung liegt bei ${profile.averageRating > 0 ? `${profile.averageRating.toFixed(1)}★` : 'noch offen'}${topGenres.length ? ` — deine Top-Genres sind ${topGenres.join(', ')}` : ''}. Diese 3 ungesehenen Perlen passen perfekt dazu:`,
      `So far you have watched ${profile.totalWatched} titles (~${profile.totalHoursEstimated} h) and have ${profile.totalWatchlist} on your watchlist. Your average rating is ${profile.averageRating > 0 ? `${profile.averageRating.toFixed(1)}★` : 'still open'}${topGenres.length ? ` — your top genres are ${topGenres.join(', ')}` : ''}. These 3 unwatched gems match perfectly:`,
    );
    return commitResponse(reply, unwatchedGems, false, false, [
      tr('Noch mehr Top-Watchlist-Tipps', 'More top watchlist tips'),
      tr('Kurzer Film unter 100 Min.', 'Short movie under 100 min'),
      tr('Komödie ähnlich wie Kindsköpfe', 'Comedy similar to Grown Ups'),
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
            ? tr(`Folge ${item.nextEpisode.episode} · ${cd?.text ?? formatGermanDate(dateStr)}`, `Episode ${item.nextEpisode.episode} · ${cd?.text ?? formatGermanDate(dateStr)}`)
            : `Release ${formatGermanDate(dateStr)}${cd && !cd.isPast ? ` (${cd.text})` : ''}`,
          matchBadge: entryByKey.has(normalizeKey(item)) ? 'Watchlist' : tr('Bald neu', 'Coming soon'),
        };
      });

    const reply =
      upcoming.length > 0
        ? tr(`Hier sind die nächsten ${upcoming.length} spannenden Releases & neuen Episoden:`, `Here are the next ${upcoming.length} exciting releases & new episodes:`)
        : tr('Aktuell stehen keine baldigen Releases für diesen Filter an — schau mal in den Release-Kalender!', 'No upcoming releases for this filter right now — check the release calendar!');
    return commitResponse(reply, upcoming, false, false, [
      tr('Nur kommende Anime', 'Only upcoming anime'),
      tr('Nur kommende Filme', 'Only upcoming movies'),
      tr('Bester Film auf meiner Watchlist', 'Best movie on my watchlist'),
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
          : tr('JustWatch / Details öffnen', 'JustWatch / open details');
      const financeText =
        rich.facts?.budgetUsd || rich.facts?.boxOfficeUsd
          ? `Budget: ${formatCurrencyCompact(rich.facts.budgetUsd)} · Box Office: ${formatCurrencyCompact(rich.facts.boxOfficeUsd)}`
          : tr('Finanzdaten leider nicht hinterlegt', 'Unfortunately no financial data available');

      let reply = '';
      if (intent.infoQueryKind === 'streaming') {
        reply = tr(`„${rich.title}“ (${rich.year ?? ''}) findest du aktuell über: ${providersText}. Klick auf Details für alle Kauf-/Leih-Links & JustWatch!`, `“${rich.title}” (${rich.year ?? ''}) is currently available on: ${providersText}. Click details for all buy/rent links & JustWatch!`);
      } else if (intent.infoQueryKind === 'finance') {
        reply = tr(`Finanzen zu „${rich.title}“: ${financeText}.`, `Financials for “${rich.title}”: ${financeText}.`);
      } else {
        reply = summary
          ? tr(`Kurz zu „${rich.title}“: ${summary.slice(0, 290)}${summary.length > 290 ? '…' : ''}`, `About “${rich.title}”: ${summary.slice(0, 290)}${summary.length > 290 ? '…' : ''}`)
          : tr(`Ich habe „${rich.title}“ gefunden — klick auf Details für alle Bewertungen, Trailer & Infos!`, `I found “${rich.title}” — click details for all ratings, trailers & info!`);
      }

      return commitResponse(
        reply,
        [
          {
            item: rich,
            reason:
              intent.infoQueryKind === 'finance'
                ? financeText
                : rich.genres.slice(0, 3).join(' · ') || tr('Direkter Treffer', 'Direct match'),
            matchBadge: entry ? tr('In Liste', 'In list') : 'Info',
          },
        ],
        false,
        false,
        [
          tr(`Ähnlich wie ${rich.title}`, `Similar to ${rich.title}`),
          tr(`Wo läuft ${rich.title}`, `Where to watch ${rich.title}`),
          tr('Bester Film auf meiner Watchlist', 'Best movie on my watchlist'),
        ],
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
          language: settings.language,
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
                matchBadge: tr('Gemini Tipp', 'Gemini tip'),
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
        if (entry?.watchStatus === 'watchlist') parts.push(tr('Schon auf deiner Watchlist!', 'Already on your watchlist!'));
        else if (entry?.watchStatus === 'watched') parts.push(tr('Bereits gesehen', 'Already watched'));
        parts.push(
          item.matchReason ||
            (wantsAnimeSim
              ? tr(`Top AniList-Match zu ${resolvedRefTitle}`, `Top AniList match for ${resolvedRefTitle}`)
              : tr(`Ähnlich wie ${resolvedRefTitle}`, `Similar to ${resolvedRefTitle}`)),
        );
        if (item.runtimeMinutes) parts.push(tr(`${item.runtimeMinutes} Min.`, `${item.runtimeMinutes} min`));
        return {
          item,
          reason: parts.slice(0, 2).join(' · '),
          matchBadge:
            entry?.watchStatus === 'watchlist'
              ? 'Watchlist'
              : wantsAnimeSim
                ? 'AniList-Match'
                : tr('Recherchiert', 'Researched'),
        };
      });

      const shortRefBlurb =
        !intent.isMoreFollowUp && resolvedRefOverview
          ? ` („${resolvedRefOverview.slice(0, 110).trim()}${resolvedRefOverview.length > 110 ? '…' : ''}“)`
          : '';

      const reply = intent.isMoreFollowUp
        ? tr(
          `Hier sind ${picks.length} weitere Treffer ähnlich wie „${resolvedRefTitle}“` +
            `${intent.maxRuntime ? ` (unter ${intent.maxRuntime} Min.)` : ''}:`,
          `Here are ${picks.length} more matches similar to “${resolvedRefTitle}”` +
            `${intent.maxRuntime ? ` (under ${intent.maxRuntime} min)` : ''}:`,
        )
        : tr(
          `Zu „${resolvedRefTitle}“${shortRefBlurb} passen diese ${picks.length} recherchierten Empfehlungen:`,
          `These ${picks.length} researched recommendations match “${resolvedRefTitle}”${shortRefBlurb}:`,
        );

      return commitResponse(reply, picks, false, false);
    }

    // Never fall back to random genre-only catalog picks when the user explicitly asked for a specific title!
    return commitResponse(
      tr(
        `Ich konnte für „${resolvedRefTitle}“ gerade keine weiteren verifizierten Matches finden, die zu deinen Filtern passen. ` +
          `Prüfe eventuell die Schreibweise oder hinterlege in den Einstellungen einen kostenlosen TMDB API-Key für noch tiefere Empfehlungen.`,
        `I could not find any more verified matches for “${resolvedRefTitle}” that fit your filters. ` +
          `Check the spelling or add a free TMDB API key in the settings for deeper recommendations.`,
      ),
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
      if (r) reasons.push(tr(`Top bewertet (${r.shortLabel} ${r.displayValue})`, `Top rated (${r.shortLabel} ${r.displayValue})`));
      if (item.runtimeMinutes) reasons.push(tr(`${item.runtimeMinutes} Min.`, `${item.runtimeMinutes} min`));
    }

    if (intent.personQuery) {
      score += 80;
      reasons.push(tr(`Treffer für ${intent.personQuery}`, `Match for ${intent.personQuery}`));
    }

    const titleLower = item.title.toLowerCase();
    if (titleLower === lowerQ) {
      score += 130;
      reasons.push(tr('Exakter Treffer', 'Exact match'));
    } else if (titleLower.includes(lowerQ) || item.originalTitle?.toLowerCase().includes(lowerQ)) {
      score += 90;
      reasons.push(tr('Direkter Suchtreffer', 'Direct search hit'));
    }

    if (isVibeItem(item) && intent.vibeCluster && item.vibeClusters.includes(intent.vibeCluster)) {
      score += 72;
      reasons.push(moodText(intent.moodLabel) ?? tr('Perfekter Vibe-Match', 'Perfect vibe match'));
      if (!matchBadge) matchBadge = 'Vibe-Match';
    }

    if (intent.moodGenres.length > 0) {
      const wantedLower = intent.moodGenres.map((w) => w.toLowerCase());
      const matched = item.genres.filter((g) => wantedLower.includes(g.toLowerCase()));
      if (matched.length > 0) {
        const primaryMatched = wantedLower.includes(primaryGenre);
        score += primaryMatched ? 38 : 14;
        score += Math.max(0, matched.length - 1) * 12;
        if (reasons.length === 0) reasons.push(moodText(intent.moodLabel) ?? matched[0]);
      }
    }

    if (!looksLikeDirectTitleSearch && !intent.isTopWatchlistRequest) {
      if (entry?.watchStatus === 'watchlist') {
        score += 14;
        if (!reasons.includes(tr('Auf deiner Watchlist', 'On your watchlist'))) reasons.push(tr('Auf deiner Watchlist', 'On your watchlist'));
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
      reasons.push(tr(`Auf ${ownedSub.name}`, `On ${ownedSub.name}`));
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
        reason: reasons.slice(0, 2).join(' · ') || tr('Top-Empfehlung nach deinem Geschmack', 'Top pick for your taste'),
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
    reply = tr(`Für „${trimmed}“ habe ich mit diesen engen Filtern keinen neuen Treffer gefunden. Probier ein anderes Stichwort, lockere den Filter oder dreh die Filmrolle im „Pick for Me“-Menü!`, `I found no new match for “${trimmed}” with these tight filters. Try another keyword, loosen the filter or spin the film reel in the “Pick for Me” menu!`);
  } else if (intent.personQuery) {
    reply = tr(`Hier sind passende Titel mit/von ${intent.personQuery} aus deiner Liste & Datenbank:`, `Here are matching titles with/by ${intent.personQuery} from your list & database:`);
  } else if (intent.isTopWatchlistRequest) {
    reply = tr(`Das sind die ${topPicks.length} am höchsten bewerteten ungesehenen Titel auf deiner Watchlist:`, `These are the ${topPicks.length} highest-rated unwatched titles on your watchlist:`);
  } else if (looksLikeDirectTitleSearch) {
    reply = tr(`Hier sind die besten Treffer für „${trimmed}“ — klick auf Details für Summary, Box Office & Trailer:`, `Here are the best matches for “${trimmed}” — click details for summary, box office & trailer:`);
  } else if (intent.moodLabel) {
    reply = tr(
      `Für ${intent.moodLabel}${intent.maxRuntime ? ` (unter ${intent.maxRuntime} Min.)` : ''} habe ich diese ${topPicks.length} passenden Tipps:`,
      `For ${moodText(intent.moodLabel)}${intent.maxRuntime ? ` (under ${intent.maxRuntime} min)` : ''} I have these ${topPicks.length} tips:`,
    );
  } else if (intent.isRandomRequest) {
    reply = tr(`Hier sind ${topPicks.length} handverlesene Überraschungs-Tipps für dich:`, `Here are ${topPicks.length} hand-picked surprise tips for you:`);
  } else {
    reply = tr(`Hier sind meine ${topPicks.length} besten Empfehlungen für „${trimmed}“:`, `Here are my ${topPicks.length} best recommendations for “${trimmed}”:`);
  }

  return commitResponse(
    reply,
    topPicks,
    false,
    Boolean(intent.isRandomRequest || topPicks.length === 0),
  );
}
