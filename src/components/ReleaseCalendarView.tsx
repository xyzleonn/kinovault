import { useMemo, useState } from 'react';
import { Bell, Calendar, CalendarPlus, Check, Clock, Play, Plus } from 'lucide-react';
import type { AppLanguage, MediaItem, MediaType, ReleaseEvent, WatchlistEntry } from '../types/media';
import { CURATED_CATALOG } from '../data/catalog';
import { formatCountdown, formatGermanDate, getMediaTypeLabel } from '../utils/formatters';
import { dedupeMediaList, findMatchingEntry, getSeriesBaseTitleKeys } from '../utils/dedupe';
import { tx } from '../utils/i18n';
import { isNativeAndroid } from '../utils/platform';
import { downloadCalendarEvent } from '../utils/calendar';
import { getReleaseReminder } from '../services/releaseReminders';
import { useReleaseReminders } from '../hooks/useReleaseReminders';

interface ReleaseCalendarViewProps {
  entries: WatchlistEntry[];
  language?: AppLanguage;
  liveAnimeAiring: ReleaseEvent[];
  liveAnimeUpcoming: MediaItem[];
  liveJustWatchUpcoming: MediaItem[];
  liveTmdbUpcoming: MediaItem[];
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
}

export function ReleaseCalendarView({
  entries,
  language = 'de',
  liveAnimeAiring,
  liveAnimeUpcoming,
  liveJustWatchUpcoming,
  liveTmdbUpcoming,
  onOpenDetail,
  onQuickAdd,
}: ReleaseCalendarViewProps) {
  const reminders = useReleaseReminders();
  const [onlyMine, setOnlyMine] = useState(false);
  const [typeFilter, setTypeFilter] = useState<MediaType | 'all'>('all');
  const [calendarAddedId, setCalendarAddedId] = useState<string | null>(null);

  const events = useMemo(() => {
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const list: ReleaseEvent[] = [];
    const seen = new Set<string>();

    const pushEvent = (ev: ReleaseEvent) => {
      const ts = new Date(ev.date).getTime();
      if (Number.isNaN(ts) || ts < startOfToday) return;
      const baseKeys = getSeriesBaseTitleKeys(ev.media);
      const dedupeKeys = baseKeys.map((k) => `${k}::${ev.isEpisode ? ev.label : 'release'}`);
      if (dedupeKeys.some((k) => seen.has(k))) return;
      for (const k of dedupeKeys) seen.add(k);
      list.push({
        ...ev,
        // Live-Feeds liefern das Label deutsch („Folge 3“)
        label: language === 'en' ? ev.label.replace(/\bFolge\b/g, 'Episode') : ev.label,
        inWatchlist: Boolean(findMatchingEntry(entries, ev.media)),
      });
    };

    // 1. User's own entries with upcoming releaseDate or nextEpisode
    for (const entry of entries) {
      if (entry.nextEpisode?.airingAt) {
        pushEvent({
          id: `entry-ep-${entry.id}`,
          media: entry,
          date: entry.nextEpisode.airingAt,
          label: entry.nextEpisode.season
            ? `S${entry.nextEpisode.season} · ${tx(language, 'Folge', 'Episode')} ${entry.nextEpisode.episode}`
            : `${tx(language, 'Folge', 'Episode')} ${entry.nextEpisode.episode}`,
          isEpisode: true,
        });
      } else if (
        entry.releaseDate &&
        // Alte Letterboxd-Importe: `JJJJ-01-01` war nur das Jahr
        !(entry.syncedFromLetterboxd && entry.releaseDate.endsWith('-01-01'))
      ) {
        pushEvent({
          id: `entry-rel-${entry.id}`,
          media: entry,
          date: `${entry.releaseDate}T12:00:00Z`,
          label: entry.mediaType === 'movie' ? tx(language, 'Kinostart / Release', 'Theatrical release') : tx(language, 'Serienstart', 'Series premiere'),
        });
      }
    }

    // 2. Live AniList Airing Schedule
    for (const ev of liveAnimeAiring) {
      pushEvent(ev);
    }

    // 3. Live Upcoming Anime & TMDB Releases + Curated Upcoming (deduplicated)
    for (const item of dedupeMediaList([
      ...liveTmdbUpcoming,
      ...liveJustWatchUpcoming,
      ...liveAnimeUpcoming,
      ...CURATED_CATALOG,
    ])) {
      if (item.nextEpisode?.airingAt) {
        pushEvent({
          id: `cat-ep-${item.id}`,
          media: item,
          date: item.nextEpisode.airingAt,
          label: item.nextEpisode.season
            ? `S${item.nextEpisode.season} · ${tx(language, 'Folge', 'Episode')} ${item.nextEpisode.episode}`
            : `${tx(language, 'Folge', 'Episode')} ${item.nextEpisode.episode}`,
          isEpisode: true,
        });
      } else if (item.releaseDate) {
        pushEvent({
          id: `cat-rel-${item.id}`,
          media: item,
          date: `${item.releaseDate}T12:00:00Z`,
          label: item.mediaType === 'movie' ? tx(language, 'Kinostart / Release', 'Theatrical release') : 'Premiere',
        });
      }
    }

    return list
      .filter((ev) => {
        if (onlyMine && !ev.inWatchlist) return false;
        if (typeFilter !== 'all' && ev.media.mediaType !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [
    entries,
    liveAnimeAiring,
    liveAnimeUpcoming,
    liveJustWatchUpcoming,
    liveTmdbUpcoming,
    onlyMine,
    typeFilter,
    language,
  ]);

  // Group into This Week, This Month, Coming Soon
  const grouped = useMemo(() => {
    const thisWeek: ReleaseEvent[] = [];
    const thisMonth: ReleaseEvent[] = [];
    const later: ReleaseEvent[] = [];

    for (const ev of events) {
      const cd = formatCountdown(ev.date);
      const days = cd?.daysAway ?? 999;
      if (days <= 7) thisWeek.push(ev);
      else if (days <= 31) thisMonth.push(ev);
      else later.push(ev);
    }
    return [
      { key: 'week', title: tx(language, 'Diese Woche (nächste 7 Tage)', 'This Week (Next 7 Days)'), items: thisWeek },
      { key: 'month', title: tx(language, 'Diesen Monat', 'This Month'), items: thisMonth },
      { key: 'later', title: tx(language, 'Demnächst & 2027', 'Upcoming & 2027'), items: later },
    ].filter((g) => g.items.length > 0);
  }, [events, language]);

  return (
    <section aria-label={tx(language, 'Release-Kalender', 'Release Calendar')}>
      <div className="section-header" style={{ marginBottom: '1.25rem' }}>
        <div>
          <h1 className="section-title">
            <Calendar size={22} color="var(--accent)" />
            {tx(language, 'Release-Kalender & Episoden-Plan', 'Release Calendar & Episode Schedule')}
          </h1>
          <p className="section-subtitle">
            {tx(
              language,
              'Wann deine Filme, Serien und neue Anime-Folgen erscheinen — inkl. Live-Countdowns & Trailer-Preview',
              'When your movies, series and new anime episodes drop — with live countdowns & trailer previews',
            )}
          </p>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="chip"
            aria-pressed={onlyMine}
            onClick={() => setOnlyMine((v) => !v)}
          >
            <Bell size={13} /> {tx(language, 'Nur meine Watchlist', 'My Watchlist Only')}
          </button>

          {(['all', 'movie', 'tv', 'anime'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className="chip"
              aria-pressed={typeFilter === t}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? tx(language, 'Alle', 'All') : getMediaTypeLabel(t, language)}
            </button>
          ))}
        </div>
      </div>

      {reminders.configured && !reminders.supported && (
        <p className="section-subtitle">
          {tx(language, 'Für Push auf dem iPhone: KinoVault zum Home-Bildschirm hinzufügen und dort öffnen.',
            'For iPhone push, add KinoVault to your Home Screen and open it there.')}
        </p>
      )}
      {reminders.error && (
        <p className="section-subtitle" role="status">
          {reminders.error === 'permission'
            ? tx(language, 'Bitte erlaube Mitteilungen in den Browser- oder Systemeinstellungen.',
                'Allow notifications in your browser or system settings.')
            : reminders.error === 'limit'
              ? tx(language, 'Das Limit von 20 Erinnerungen pro Gerät ist erreicht.',
                  'The limit of 20 reminders per device has been reached.')
              : tx(language, 'Erinnerung konnte nicht geändert werden. Lade die Seite neu und versuch es erneut.',
                  'Could not change the reminder. Reload the page and try again.')}
        </p>
      )}
      {reminders.pending.length > 0 && (
        <details className="section-subtitle" style={{ marginBottom: '1rem' }}>
          <summary>{tx(language, 'Erinnerungen auf diesem Gerät', 'Reminders on this device')} ({reminders.pending.length})</summary>
          <ul>
            {reminders.pending.map((reminder) => (
              <li key={reminder.id}>
                {reminder.title} · {reminder.label}{' '}
                <button type="button" className="btn btn--sm" disabled={reminders.busy}
                  onClick={() => void reminders.toggle(reminder)}>
                  {tx(language, 'Entfernen', 'Remove')}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {grouped.length === 0 ? (
        <div className="empty-state">
          <h3>{tx(language, 'Keine kommenden Releases für diesen Filter', 'No upcoming releases for this filter')}</h3>
          <p>
            {tx(
              language,
              'Schalte „Nur meine Watchlist“ aus, um alle kommenden Kinostarts, Serien und Live-Anime-Folgen zu sehen.',
              'Turn off "My Watchlist Only" to see all upcoming movie releases, series and live anime episodes.',
            )}
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setOnlyMine(false);
              setTypeFilter('all');
            }}
          >
            {tx(language, 'Alle Releases anzeigen', 'Show all releases')}
          </button>
        </div>
      ) : (
        grouped.map((group) => (
          <div key={group.key} className="calendar-group">
            <h2 className="calendar-group-title">
              <Clock size={16} color="var(--accent)" />
              {group.title} ({group.items.length})
            </h2>

            <div className="calendar-list">
              {group.items.map((ev) => {
                const cd = formatCountdown(ev.date);
                const hasTrailer = Boolean(ev.media.trailerYoutubeId || ev.media.trailerUrl);
                const entry = ev.inWatchlist && reminders.configured && reminders.supported
                  ? findMatchingEntry(entries, ev.media) : undefined;
                const reminder = entry ? getReleaseReminder(ev, entry.id) : undefined;
                const reminderActive = Boolean(reminder && reminders.pending.some((r) => r.id === reminder.id));

                return (
                  <article key={ev.id} className="calendar-item">
                    {ev.media.posterUrl ? (
                      <img
                        src={ev.media.posterUrl}
                        alt={tx(language, `Poster von ${ev.media.title}`, `Poster of ${ev.media.title}`)}
                        className="calendar-poster"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="calendar-poster"
                        style={{
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '0.7rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {getMediaTypeLabel(ev.media.mediaType, language)}
                      </div>
                    )}

                    <div className="calendar-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <span className="calendar-countdown">{cd?.text ?? formatGermanDate(ev.date)}</span>
                        <span className={`type-badge type-badge--${ev.media.mediaType}`}>
                          {getMediaTypeLabel(ev.media.mediaType, language)}
                        </span>
                      </div>

                      <h3 className="calendar-title">{ev.media.title}</h3>

                      <div className="calendar-meta">
                        <strong>{ev.label}</strong> · {formatGermanDate(ev.date)}
                        {ev.media.providers[0]
                          ? ` · ${ev.media.providers[0].accessType === 'cinema' ? tx(language, 'Im Kino', 'In cinemas') : ev.media.providers[0].name}`
                          : ''}
                      </div>

                      <div className="calendar-actions">
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => onOpenDetail(ev.media, false)}
                        >
                          Details
                        </button>
                        {hasTrailer && (
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => onOpenDetail(ev.media, true)}
                          >
                            <Play size={12} fill="currentColor" /> Trailer
                          </button>
                        )}
                        {!isNativeAndroid() && (
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => {
                              downloadCalendarEvent(ev, language);
                              setCalendarAddedId(ev.id);
                              window.setTimeout(
                                () => setCalendarAddedId((current) => (current === ev.id ? null : current)),
                                2200,
                              );
                            }}
                          >
                            {calendarAddedId === ev.id ? <Check size={12} /> : <CalendarPlus size={12} />}
                            {calendarAddedId === ev.id
                              ? tx(language, 'Exportiert', 'Exported')
                              : tx(language, 'Kalender', 'Calendar')}
                          </button>
                        )}
                        {reminder && (
                          <button
                            type="button"
                            className="btn btn--sm"
                            aria-pressed={reminderActive}
                            disabled={reminders.busy}
                            onClick={() => void reminders.toggle(reminder)}
                          >
                            {reminderActive ? <Check size={12} /> : <Bell size={12} />}
                            {reminderActive ? tx(language, 'Erinnerung aktiv', 'Reminder enabled')
                              : tx(language, 'Erinnere mich', 'Remind me')}
                          </button>
                        )}
                        {ev.inWatchlist ? (
                          <span
                            className="chip chip--saved"
                            style={{ cursor: 'default', padding: '0.28rem 0.6rem', fontSize: '0.76rem' }}
                          >
                            <Check size={12} /> {tx(language, 'Gemerkt', 'Saved')}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--sm btn--primary"
                            onClick={() => onQuickAdd(ev.media)}
                          >
                            <Plus size={12} /> {tx(language, 'Merken', 'Save')}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
