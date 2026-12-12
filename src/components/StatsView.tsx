import { useMemo, useState } from 'react';
import { Award, BarChart3, Clock, Download, Film, Globe, Sparkles, Star } from 'lucide-react';
import type { AppSettings, WatchlistEntry } from '../types/media';
import { computeLibraryStats, exportWrappedPng } from '../utils/statsEngine';
import { tx } from '../utils/i18n';

interface StatsViewProps {
  entries: WatchlistEntry[];
  topFourIds: string[];
  settings: AppSettings;
  onFilterByRating?: (stars: number) => void;
}

export function StatsView({ entries, topFourIds, settings, onFilterByRating }: StatsViewProps) {
  const [yearFilter, setYearFilter] = useState<'all' | number>('all');
  const [exporting, setExporting] = useState(false);

  const stats = useMemo(() => computeLibraryStats(entries, yearFilter), [entries, yearFilter]);

  const handleExportWrapped = async () => {
    setExporting(true);
    try {
      await exportWrappedPng(stats, entries, topFourIds, settings.letterboxdUsername);
    } finally {
      setExporting(false);
    }
  };

  const lang = settings.language;

  return (
    <section aria-label={tx(lang, 'Statistiken und KinoVault Wrapped', 'Statistics and KinoVault Wrapped')}>
      <div className="section-header" style={{ marginBottom: '1.25rem' }}>
        <div>
          <h1 className="section-title">
            <BarChart3 size={23} color="var(--accent)" />
            Stats &amp; KinoVault Wrapped
          </h1>
          <p className="section-subtitle">
            {tx(
              lang,
              'Bewertungs-Verteilung, Watchtime, Top-Regisseure, Studios & dein Jahresrückblick',
              'Rating distribution, watchtime, top directors, studios & your year in review',
            )}
          </p>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="chip"
            aria-pressed={yearFilter === 'all'}
            onClick={() => setYearFilter('all')}
          >
            Alle Jahre
          </button>
          {stats.availableYears.slice(0, 4).map((yr) => (
            <button
              key={yr}
              type="button"
              className="chip"
              aria-pressed={yearFilter === yr}
              onClick={() => setYearFilter(yr)}
            >
              {yr}
            </button>
          ))}

          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={exporting || entries.length === 0}
            onClick={() => void handleExportWrapped()}
          >
            <Download size={14} />
            {exporting ? 'Erstelle PNG…' : 'Wrapped als PNG speichern'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="stats-strip" style={{ marginBottom: '1.5rem' }}>
        <div className="stat-tile">
          <span className="stat-label">Gesehen</span>
          <span className="stat-value">
            {stats.watchedCount}{' '}
            <span className="stat-sub">
              {stats.rewatchCount > 0 ? `(${stats.rewatchCount} Rewatches)` : 'Titel'}
            </span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Watchtime</span>
          <span className="stat-value">
            {stats.watchedHours} Std. <span className="stat-sub">≈ {stats.watchedDays} Tage</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Ø Bewertung</span>
          <span className="stat-value">
            {stats.averageRating > 0 ? stats.averageRating.toFixed(2) : '–'}
            <Star size={16} fill="var(--gold)" color="var(--gold)" />
            <span className="stat-sub">({stats.ratedCount})</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Watchlist-Backlog</span>
          <span className="stat-value">
            {stats.watchlistCount} <span className="stat-sub">~{stats.backlogHours} Std.</span>
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Favoriten</span>
          <span className="stat-value">
            {stats.favoritesCount} <span className="stat-sub">♥ markiert</span>
          </span>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="empty-state">
          <h3>Noch keine Titel in deiner Bibliothek</h3>
          <p>
            Synchronisiere deinen Letterboxd- oder AniList-Account oder füge Titel hinzu, um deine
            Statistiken &amp; KinoVault Wrapped zu sehen.
          </p>
        </div>
      ) : (
        <div className="stats-grid">
          {/* 1. Rating Histogram */}
          <div className="panel-box stats-card">
            <h2>
              <Star size={15} color="var(--gold)" /> Bewertungs-Verteilung (0.5★ – 5.0★)
            </h2>
            <div className="histogram-bars">
              {stats.ratingHistogram.map((bucket) => (
                <button
                  key={bucket.stars}
                  type="button"
                  className="histogram-col"
                  title={`${bucket.label}: ${bucket.count} Titel`}
                  onClick={() => onFilterByRating?.(bucket.stars)}
                >
                  <span className="histogram-count">{bucket.count || ''}</span>
                  <div className="histogram-track">
                    <div
                      className={`histogram-fill ${bucket.stars >= 4 ? 'histogram-fill--high' : ''}`}
                      style={{ height: `${bucket.count > 0 ? Math.max(8, bucket.percentOfMax) : 0}%` }}
                    />
                  </div>
                  <span className="histogram-label">{bucket.stars.toFixed(1)}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Monthly Activity */}
          <div className="panel-box stats-card">
            <h2>
              <Clock size={15} color="var(--accent)" /> Aktivität pro Monat (
              {yearFilter === 'all' ? 'Alle Jahre' : yearFilter})
            </h2>
            <div className="histogram-bars histogram-bars--12">
              {stats.monthlyActivity.map((m) => (
                <div key={m.monthIndex} className="histogram-col" title={`${m.label}: ${m.count} gesehen`}>
                  <span className="histogram-count">{m.count || ''}</span>
                  <div className="histogram-track">
                    <div
                      className="histogram-fill histogram-fill--blue"
                      style={{ height: `${m.count > 0 ? Math.max(8, m.percentOfMax) : 0}%` }}
                    />
                  </div>
                  <span className="histogram-label">{m.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Watchtime by Media Type & Decades */}
          <div className="panel-box stats-card">
            <h2>
              <Film size={15} color="var(--movie-color)" /> Watchtime nach Kategorie
            </h2>
            <div className="type-mix-bar" aria-hidden="true">
              {stats.typeBreakdown.map((t) =>
                t.percentHours > 0 ? (
                  <div
                    key={t.type}
                    className={`type-mix-seg type-mix-seg--${t.type}`}
                    style={{ width: `${t.percentHours}%` }}
                    title={`${t.label}: ${t.hours} Std. (${t.percentHours}%)`}
                  />
                ) : null,
              )}
            </div>
            <div className="type-mix-legend">
              {stats.typeBreakdown.map((t) => (
                <div key={t.type} className="type-mix-item">
                  <span className={`type-dot type-dot--${t.type}`} />
                  <strong>{t.label}</strong>
                  <span>
                    {t.count} Titel · {t.hours} Std. ({t.percentHours}%)
                  </span>
                </div>
              ))}
            </div>

            <h3 style={{ marginTop: '1.1rem' }}>Jahrzehnte</h3>
            <div className="hbar-list">
              {stats.decadeDistribution.length > 0 ? (
                stats.decadeDistribution.map((d) => (
                  <div key={d.decade} className="hbar-row">
                    <span className="hbar-label">{d.decade}</span>
                    <div className="hbar-track">
                      <div className="hbar-fill" style={{ width: `${d.percentOfMax}%` }} />
                    </div>
                    <span className="hbar-val">{d.count}</span>
                  </div>
                ))
              ) : (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Keine Jahresdaten vorhanden.
                </p>
              )}
            </div>
          </div>

          {/* 4. Top Genres */}
          <div className="panel-box stats-card">
            <h2>
              <Sparkles size={15} color="var(--accent)" /> Top-Genres
            </h2>
            {stats.topGenres.length > 0 ? (
              <div className="leaderboard-list">
                {stats.topGenres.map((g, idx) => (
                  <div key={g.name} className="leaderboard-row">
                    <span className="leaderboard-rank">#{idx + 1}</span>
                    <strong className="leaderboard-name">{g.name}</strong>
                    <span className="leaderboard-meta">
                      {g.count} Titel{g.avgRating > 0 ? ` · Ø ${g.avgRating.toFixed(1)}★` : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Öffne Titel für Details oder synce mit Letterboxd/AniList, um Genres zu füllen.
              </p>
            )}
          </div>

          {/* 5. Top Directors & Studios */}
          <div className="panel-box stats-card">
            <h2>
              <Award size={15} color="var(--gold)" /> Top-Regisseure &amp; Studios
            </h2>
            {stats.topDirectors.length > 0 || stats.topStudios.length > 0 ? (
              <div className="leaderboard-split">
                <div>
                  <div className="leaderboard-subhead">Regie</div>
                  {stats.topDirectors.length > 0 ? (
                    <div className="leaderboard-list">
                      {stats.topDirectors.slice(0, 5).map((d, idx) => (
                        <div key={d.name} className="leaderboard-row">
                          <span className="leaderboard-rank">#{idx + 1}</span>
                          <strong className="leaderboard-name">{d.name}</strong>
                          <span className="leaderboard-meta">{d.count}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Noch keine Daten</span>
                  )}
                </div>

                <div>
                  <div className="leaderboard-subhead">Studios</div>
                  {stats.topStudios.length > 0 ? (
                    <div className="leaderboard-list">
                      {stats.topStudios.slice(0, 5).map((s, idx) => (
                        <div key={s.name} className="leaderboard-row">
                          <span className="leaderboard-rank">#{idx + 1}</span>
                          <strong className="leaderboard-name">{s.name}</strong>
                          <span className="leaderboard-meta">{s.count}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Noch keine Daten</span>
                  )}
                </div>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Sobald du Filme/Anime im Detail öffnest oder per AniList syncst, erscheinen hier deine
                meistgeschauten Regisseure und Studios.
              </p>
            )}
          </div>

          {/* 6. Top Countries */}
          <div className="panel-box stats-card">
            <h2>
              <Globe size={15} color="var(--tv-color)" /> Produktionsländer
            </h2>
            {stats.topCountries.length > 0 ? (
              <div className="leaderboard-list">
                {stats.topCountries.slice(0, 6).map((c, idx) => (
                  <div key={c.name} className="leaderboard-row">
                    <span className="leaderboard-rank">#{idx + 1}</span>
                    <strong className="leaderboard-name">{c.name}</strong>
                    <span className="leaderboard-meta">
                      {c.count} Titel{c.avgRating > 0 ? ` · Ø ${c.avgRating.toFixed(1)}★` : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Länderdaten erscheinen automatisch nach dem Detail-Abruf oder AniList-Sync.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
