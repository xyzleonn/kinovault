import { useId, useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, RefreshCw, Tv, Upload, X } from 'lucide-react';
import type { AppSettings, SyncSummary, WatchlistEntry } from '../types/media';
import { AppCheckbox } from './AppCheckbox';
import { useDialogModal } from '../hooks/useDialogModal';
import { importLetterboxdExportFile, syncLetterboxdLive } from '../services/letterboxdService';
import { syncAniListLive } from '../services/anilistSyncService';
import { formatGermanDate } from '../utils/formatters';
import { tr, tx } from '../utils/i18n';

interface LetterboxdModalProps {
  isOpen: boolean;
  settings: AppSettings;
  entries: WatchlistEntry[];
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSyncComplete: (nextEntries: WatchlistEntry[], summary: SyncSummary) => void;
}

type SyncTab = 'letterboxd' | 'anilist';

export function LetterboxdModal({
  isOpen,
  settings,
  entries,
  onClose,
  onUpdateSettings,
  onSyncComplete,
}: LetterboxdModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { dialogRef, requestClose } = useDialogModal(isOpen, onClose);

  const [activeTab, setActiveTab] = useState<SyncTab>('letterboxd');
  const [username, setUsername] = useState(settings.letterboxdUsername);
  const [anilistUser, setAnilistUser] = useState(settings.anilistUsername);
  const [syncing, setSyncing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<SyncSummary | null>(null);

  const handleLiveSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastSummary(null);
    setSyncing(true);

    try {
      const cleanUser = username.trim().replace(/^@/, '');
      const { entries: nextEntries, summary } = await syncLetterboxdLive(cleanUser, entries, {
        importReviews: settings.letterboxdImportReviews,
      });
      onUpdateSettings({
        letterboxdUsername: cleanUser,
        letterboxdLastSync: new Date().toISOString(),
      });
      onSyncComplete(nextEntries, summary);
      setLastSummary(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Sync fehlgeschlagen.', 'Sync failed.'));
    } finally {
      setSyncing(false);
    }
  };

  const handleAniListSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastSummary(null);
    setSyncing(true);

    try {
      const { entries: nextEntries, summary, resolvedUsername } = await syncAniListLive(
        anilistUser,
        entries,
      );
      setAnilistUser(resolvedUsername);
      onUpdateSettings({
        anilistUsername: resolvedUsername,
        anilistLastSync: new Date().toISOString(),
      });
      onSyncComplete(nextEntries, summary);
      setLastSummary(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('AniList-Sync fehlgeschlagen.', 'AniList sync failed.'));
    } finally {
      setSyncing(false);
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setLastSummary(null);
    setSyncing(true);
    try {
      const { entries: nextEntries, summary } = await importLetterboxdExportFile(file, entries, {
        importReviews: settings.letterboxdImportReviews,
      });
      onUpdateSettings({ letterboxdLastSync: new Date().toISOString() });
      onSyncComplete(nextEntries, summary);
      setLastSummary(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Datei-Import fehlgeschlagen.', 'File import failed.'));
    } finally {
      setSyncing(false);
    }
  };

  const lang = settings.language;

  return (
    <dialog
      ref={dialogRef}
      className="dialog--narrow"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          <span className="brand-dots" aria-hidden="true">
            <span className="brand-dot brand-dot--orange" />
            <span className="brand-dot brand-dot--green" />
            <span className="brand-dot brand-dot--blue" />
          </span>
          {tx(lang, 'Account-Sync & Import', 'Account Sync & Import')}
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label={tx(lang, 'Schließen', 'Close')}
        >
          <X size={18} />
        </button>
      </div>

      {/* 2-Tab Switcher: Letterboxd | AniList */}
      <div className="sync-tabs-bar" role="tablist" aria-label={tx(lang, 'Sync-Anbieter wählen', 'Choose sync provider')}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'letterboxd'}
          className="sync-tab-btn"
          onClick={() => {
            setActiveTab('letterboxd');
            setError(null);
            setLastSummary(null);
          }}
        >
          <span className="brand-dots" aria-hidden="true">
            <span className="brand-dot brand-dot--orange" />
            <span className="brand-dot brand-dot--green" />
            <span className="brand-dot brand-dot--blue" />
          </span>
          {tx(lang, 'Letterboxd (Filme)', 'Letterboxd (Movies)')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'anilist'}
          className="sync-tab-btn"
          onClick={() => {
            setActiveTab('anilist');
            setError(null);
            setLastSummary(null);
          }}
        >
          <Tv size={14} color="var(--anime-color)" />
          AniList (Anime)
        </button>
      </div>

      <div className="dialog-body">
        {activeTab === 'letterboxd' ? (
          <>
            <div className="panel-box">
              <h2>{tr('1. Live-Sync über Benutzername', '1. Live sync by username')}</h2>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {tr('Verbindet dein öffentliches Letterboxd-Profil über unseren lokalen Proxy: lädt automatisch deine zuletzt gesehenen Filme, Bewertungen, Reviews (inkl. TMDB-IDs) und deine öffentliche Watchlist.', 'Connects your public Letterboxd profile through our local proxy: automatically loads your recently watched movies, ratings, reviews (incl. TMDB IDs) and your public watchlist.')}
              </p>

              <form onSubmit={handleLiveSync} className="form-grid">
                <div className="input-action-row">
                  <input
                    type="text"
                    className="input"
                    style={{ flex: 1 }}
                    placeholder={tr('z. B. dave oder dein Letterboxd-Username', 'e.g. dave or your Letterboxd username')}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    aria-label={tr('Letterboxd-Benutzername', 'Letterboxd username')}
                    autoFocus
                  />
                  <button type="submit" className="btn btn--primary" disabled={syncing || !username.trim()}>
                    <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                    {syncing ? tr('Synce…', 'Syncing…') : tr('Jetzt syncen', 'Sync now')}
                  </button>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.83rem' }}>
                  <AppCheckbox
                    checked={settings.letterboxdAutoSync}
                    onChange={(v) => onUpdateSettings({ letterboxdAutoSync: v })}
                    ariaLabel={tr('Beim App-Start automatisch neu synchronisieren', 'Sync again automatically on app start')}
                  />
                  {tr('Beim App-Start automatisch neu synchronisieren', 'Sync again automatically on app start')}
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.83rem' }}>
                  <AppCheckbox
                    checked={settings.letterboxdImportReviews}
                    onChange={(v) => onUpdateSettings({ letterboxdImportReviews: v })}
                    ariaLabel={tr('Letterboxd-Reviews als persönliche Notizen mitimportieren', 'Also import Letterboxd reviews as personal notes')}
                  />
                  {tr('Letterboxd-Reviews als persönliche Notizen mitimportieren', 'Also import Letterboxd reviews as personal notes')}
                </label>
              </form>

              {settings.letterboxdLastSync && (
                <p style={{ margin: '0.65rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {tr('Letzter Sync:', 'Last sync:')}{' '}
                  {formatGermanDate(settings.letterboxdLastSync)}
                  {settings.letterboxdUsername ? ` (@${settings.letterboxdUsername})` : ''}
                </p>
              )}
            </div>

            <div className="panel-box">
              <h2>{tr('2. Komplette Historie per ZIP / CSV importieren', '2. Import your full history via ZIP / CSV')}</h2>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {tr('Für', 'For')} <strong>{tr('alle', 'all')}</strong>{' '}
                {tr('jemals gesehenen Filme, Bewertungen und deine komplette Watchlist: Exportiere dein Archiv auf', 'movies you have ever watched, your ratings and your complete watchlist: export your archive at')}{' '}
                <a
                  href="https://letterboxd.com/settings/data/"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                >
                  letterboxd.com/settings/data <ExternalLink size={12} style={{ display: 'inline' }} />
                </a>{' '}
                {tr('und ziehe die', 'and drag the')} <code>.zip</code>{tr('-Datei (oder einzelne', ' file (or individual')} <code>.csv</code>{tr('-Dateien) hier hinein.', ' files) in here.')}
              </p>

              <div
                className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFile(file);
                }}
              >
                <Upload size={24} style={{ color: 'var(--accent)', marginBottom: '0.4rem' }} />
                <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.25rem' }}>
                  {tr('Letterboxd .zip oder .csv hier ablegen', 'Drop Letterboxd .zip or .csv here')}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.85rem' }}>
                  {tr('Unterstützt watchlist.csv, watched.csv, ratings.csv, diary.csv & reviews.csv', 'Supports watchlist.csv, watched.csv, ratings.csv, diary.csv & reviews.csv')}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.csv"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={syncing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {tr('Datei auswählen', 'Choose file')}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="panel-box">
            <h2>{tr('AniList Anime-Sync (ohne API-Key)', 'AniList anime sync (no API key)')}</h2>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              {tr('Lädt deine gesamte öffentliche AniList-Anime-Bibliothek inkl. Status (Watching, Completed, Planning, Paused, Dropped), exaktem Episoden-Fortschritt, Bewertungen, Studios und Trailer-Infos direkt über die offizielle AniList-API.', 'Loads your entire public AniList anime library incl. status (Watching, Completed, Planning, Paused, Dropped), exact episode progress, ratings, studios and trailer info directly via the official AniList API.')}
            </p>

            <form onSubmit={handleAniListSync} className="form-grid">
              <div className="input-action-row">
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1 }}
                  placeholder={tr('Dein AniList-Benutzername', 'Your AniList username')}
                  value={anilistUser}
                  onChange={(e) => setAnilistUser(e.target.value)}
                  aria-label={tr('AniList-Benutzername', 'AniList username')}
                  autoFocus
                />
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={syncing || !anilistUser.trim()}
                >
                  <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                  {syncing ? tr('Synce…', 'Syncing…') : tr('Jetzt syncen', 'Sync now')}
                </button>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.83rem' }}>
                <AppCheckbox
                  checked={settings.anilistAutoSync}
                  onChange={(v) => onUpdateSettings({ anilistAutoSync: v })}
                  ariaLabel={tr('AniList beim App-Start automatisch neu synchronisieren', 'Sync AniList again automatically on app start')}
                />
                {tr('AniList beim App-Start automatisch neu synchronisieren', 'Sync AniList again automatically on app start')}
              </label>
            </form>

            {settings.anilistLastSync && (
              <p style={{ margin: '0.65rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {tr('Letzter AniList-Sync:', 'Last AniList sync:')}{' '}
                {formatGermanDate(settings.anilistLastSync)}
                {settings.anilistUsername ? ` (${settings.anilistUsername})` : ''}
              </p>
            )}
          </div>
        )}

        {error && <div className="alert alert--error">{error}</div>}

        {lastSummary && (
          <div className="alert alert--success">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
              <CheckCircle2 size={17} style={{ color: 'var(--accent)' }} />
              {tr('Sync erfolgreich', 'Sync successful')} ({lastSummary.sourceLabel})
            </div>
            <div style={{ marginTop: '0.35rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>{lastSummary.added}</strong> {tr('neu hinzugefügt', 'added')} ·{' '}
              <strong>{lastSummary.updated}</strong> {tr('aktualisiert', 'updated')} ({lastSummary.watchedCount} {tr('gesehen', 'watched')},{' '}
              {lastSummary.watchlistCount} Watchlist).
              {lastSummary.privateWatchlist && (
                <div style={{ marginTop: '0.35rem', color: 'var(--gold)' }}>
                  {tr('Hinweis: Deine Letterboxd-Watchlist ist auf privat gestellt – nutze dafür den ZIP-Import oben.', 'Note: your Letterboxd watchlist is set to private – use the ZIP import above for it.')}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
