import type { StreamingAccessType, StreamingProvider, WatchRegion } from '../types/media';

export interface ProviderMeta {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  searchUrl: (title: string) => string;
}

export const KNOWN_PROVIDERS: Record<string, ProviderMeta> = {
  netflix: {
    id: 'netflix',
    name: 'Netflix',
    shortLabel: 'NF',
    color: '#E50914',
    searchUrl: (t) => `https://www.netflix.com/search?q=${encodeURIComponent(t)}`,
  },
  prime: {
    id: 'prime',
    name: 'Amazon Prime Video',
    shortLabel: 'PV',
    color: '#00A8E1',
    searchUrl: (t) => `https://www.amazon.de/s?k=${encodeURIComponent(t)}&i=instant-video`,
  },
  disney: {
    id: 'disney',
    name: 'Disney+',
    shortLabel: 'D+',
    color: '#113CCF',
    searchUrl: (t) => `https://www.disneyplus.com/search?q=${encodeURIComponent(t)}`,
  },
  crunchyroll: {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    shortLabel: 'CR',
    color: '#F47521',
    searchUrl: (t) => `https://www.crunchyroll.com/search?q=${encodeURIComponent(t)}`,
  },
  appletv: {
    id: 'appletv',
    name: 'Apple TV+',
    shortLabel: 'ATV',
    color: '#7A8699',
    searchUrl: (t) => `https://tv.apple.com/de/search?term=${encodeURIComponent(t)}`,
  },
  wow: {
    id: 'wow',
    name: 'WOW / Sky',
    shortLabel: 'WOW',
    color: '#00D796',
    searchUrl: (t) => `https://www.wowtv.de/suche?q=${encodeURIComponent(t)}`,
  },
  paramount: {
    id: 'paramount',
    name: 'Paramount+',
    shortLabel: 'P+',
    color: '#0064FF',
    searchUrl: (t) => `https://www.paramountplus.com/de/search/?q=${encodeURIComponent(t)}`,
  },
  mubi: {
    id: 'mubi',
    name: 'MUBI',
    shortLabel: 'MUBI',
    color: '#2E5BFF',
    searchUrl: (t) => `https://mubi.com/de/search?query=${encodeURIComponent(t)}`,
  },
  adn: {
    id: 'adn',
    name: 'ADN',
    shortLabel: 'ADN',
    color: '#0099FF',
    searchUrl: (t) => `https://animationdigitalnetwork.com/video?search=${encodeURIComponent(t)}`,
  },
  hidive: {
    id: 'hidive',
    name: 'HIDIVE',
    shortLabel: 'HDV',
    color: '#00BAFF',
    searchUrl: (t) => `https://www.hidive.com/search?q=${encodeURIComponent(t)}`,
  },
  rtlplus: {
    id: 'rtlplus',
    name: 'RTL+',
    shortLabel: 'RTL+',
    color: '#FF3B7F',
    searchUrl: (t) => `https://plus.rtl.de/suche?q=${encodeURIComponent(t)}`,
  },
  ard: {
    id: 'ard',
    name: 'ARD Mediathek',
    shortLabel: 'ARD',
    color: '#0048A3',
    searchUrl: (t) => `https://www.ardmediathek.de/suche/${encodeURIComponent(t)}`,
  },
  zdf: {
    id: 'zdf',
    name: 'ZDF Mediathek',
    shortLabel: 'ZDF',
    color: '#FA7D19',
    searchUrl: (t) => `https://www.zdf.de/suche?q=${encodeURIComponent(t)}`,
  },
  arte: {
    id: 'arte',
    name: 'ARTE Mediathek',
    shortLabel: 'ARTE',
    color: '#FA481C',
    searchUrl: (t) => `https://www.arte.tv/de/search/?q=${encodeURIComponent(t)}`,
  },
  joyn: {
    id: 'joyn',
    name: 'Joyn',
    shortLabel: 'JOYN',
    color: '#00E6B8',
    searchUrl: (t) => `https://www.joyn.de/suche?q=${encodeURIComponent(t)}`,
  },
  plutotv: {
    id: 'plutotv',
    name: 'Pluto TV',
    shortLabel: 'PLUTO',
    color: '#FFF200',
    searchUrl: (t) => `https://pluto.tv/de/search/details/${encodeURIComponent(t)}`,
  },
  plex: {
    id: 'plex',
    name: 'Plex Free',
    shortLabel: 'PLEX',
    color: '#E5A00D',
    searchUrl: (t) => `https://watch.plex.tv/search?q=${encodeURIComponent(t)}`,
  },
  freevee: {
    id: 'freevee',
    name: 'Amazon Freevee',
    shortLabel: 'FREEV',
    color: '#19C37D',
    searchUrl: (t) => `https://www.amazon.de/s?k=${encodeURIComponent(t)}&i=instant-video`,
  },
  netzkino: {
    id: 'netzkino',
    name: 'Netzkino',
    shortLabel: 'NK',
    color: '#00C853',
    searchUrl: (t) => `https://www.netzkino.de/#!/suche/${encodeURIComponent(t)}`,
  },
  filmfriend: {
    id: 'filmfriend',
    name: 'filmfriend',
    shortLabel: 'FF',
    color: '#00A99D',
    searchUrl: (t) => `https://www.filmfriend.de/de/search?q=${encodeURIComponent(t)}`,
  },
  magentatv: {
    id: 'magentatv',
    name: 'MagentaTV',
    shortLabel: 'MTV',
    color: '#E20074',
    searchUrl: (t) => `https://web.magentatv.de/suche?q=${encodeURIComponent(t)}`,
  },
  rakuten: {
    id: 'rakuten',
    name: 'Rakuten TV',
    shortLabel: 'RAK',
    color: '#FFE000',
    searchUrl: (t) => `https://www.rakuten.tv/de/search?q=${encodeURIComponent(t)}`,
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    shortLabel: 'YT',
    color: '#FF0000',
    searchUrl: (t) => `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}`,
  },
  kino: {
    id: 'kino',
    name: 'Im Kino',
    shortLabel: 'KINO',
    color: '#F59E0B',
    searchUrl: (t) => `https://www.kino.de/suche/?q=${encodeURIComponent(t)}`,
  },
};

export const SUBSCRIPTION_OPTIONS: ProviderMeta[] = [
  KNOWN_PROVIDERS.netflix,
  KNOWN_PROVIDERS.prime,
  KNOWN_PROVIDERS.disney,
  KNOWN_PROVIDERS.crunchyroll,
  KNOWN_PROVIDERS.appletv,
  KNOWN_PROVIDERS.wow,
  KNOWN_PROVIDERS.paramount,
  KNOWN_PROVIDERS.mubi,
  KNOWN_PROVIDERS.adn,
  KNOWN_PROVIDERS.rtlplus,
  KNOWN_PROVIDERS.joyn,
  KNOWN_PROVIDERS.magentatv,
];

export function makeProvider(
  id: string,
  accessType: StreamingAccessType = 'flatrate',
  titleForLink = '',
  customUrl?: string,
  logoUrl?: string,
): StreamingProvider {
  const known = KNOWN_PROVIDERS[id];
  if (known) {
    return {
      id: known.id,
      name: known.name,
      shortLabel: known.shortLabel,
      color: known.color,
      accessType,
      logoUrl,
      url: customUrl || (titleForLink ? known.searchUrl(titleForLink) : undefined),
    };
  }
  const cleanName = id.trim() || 'Stream';
  return {
    id: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: cleanName,
    shortLabel: cleanName.slice(0, 3).toUpperCase(),
    color: '#64748B',
    accessType,
    logoUrl,
    url: customUrl || buildJustWatchUrl(titleForLink, 'DE'),
  };
}

export function normalizeProviderName(
  rawName: string,
  accessType: StreamingAccessType = 'flatrate',
  titleForLink = '',
  customUrl?: string,
  logoUrl?: string,
): StreamingProvider {
  const lower = rawName.toLowerCase();
  if (lower.includes('netflix')) return makeProvider('netflix', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('amazon') || lower.includes('prime'))
    return makeProvider('prime', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('disney')) return makeProvider('disney', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('crunchyroll'))
    return makeProvider('crunchyroll', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('apple')) return makeProvider('appletv', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('wow') || lower.includes('sky') || lower.includes('hbo') || lower.includes('max'))
    return makeProvider('wow', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('paramount'))
    return makeProvider('paramount', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('mubi')) return makeProvider('mubi', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('adn') || lower.includes('animation digital'))
    return makeProvider('adn', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('hidive')) return makeProvider('hidive', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('rtl')) return makeProvider('rtlplus', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('ard')) return makeProvider('ard', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('zdf')) return makeProvider('zdf', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('arte')) return makeProvider('arte', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('joyn')) return makeProvider('joyn', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('pluto')) return makeProvider('plutotv', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('plex')) return makeProvider('plex', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('freevee')) return makeProvider('freevee', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('netzkino')) return makeProvider('netzkino', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('filmfriend')) return makeProvider('filmfriend', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('magenta')) return makeProvider('magentatv', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('rakuten')) return makeProvider('rakuten', accessType, titleForLink, customUrl, logoUrl);
  if (lower.includes('youtube')) return makeProvider('youtube', accessType, titleForLink, customUrl, logoUrl);

  return makeProvider(rawName, accessType, titleForLink, customUrl, logoUrl);
}

export function buildJustWatchUrl(title: string, region: WatchRegion = 'DE'): string {
  const countryPath: Record<WatchRegion, string> = {
    DE: 'de',
    AT: 'at',
    CH: 'ch',
    US: 'us',
    GB: 'uk',
  };
  return `https://www.justwatch.com/${countryPath[region]}/Suche?q=${encodeURIComponent(title)}`;
}

export function buildLetterboxdSearchUrl(title: string): string {
  return `https://letterboxd.com/search/${encodeURIComponent(title)}/`;
}
