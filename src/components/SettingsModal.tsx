import { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Laptop,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  Monitor,
  Sparkles,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomList,
  MediaType,
  RatingSource,
  SeasonalThemeId,
  WatchlistEntry,
  WatchRegion,
} from '../types/media';
import { useDialogModal } from '../hooks/useDialogModal';
import { SUBSCRIPTION_OPTIONS } from '../services/streamingHelpers';
import { testOmdbApiKey, testTmdbApiKey } from '../services/mediaApi';
import { testGeminiApiKey } from '../services/aiCurator';
import { exportBackupJson, parseBackupJson } from '../services/storage';
import { DEFAULT_CLOUD_SYNC_URL } from '../services/cloudSyncService';
import { AppSelect } from './AppSelect';
import { AppSwitch } from './AppCheckbox';
import { RATING_SOURCE_OPTIONS } from '../utils/ratingsHelper';
import { SEASONAL_THEME_OPTIONS } from '../utils/seasons';
import { formatGermanDate } from '../utils/formatters';
import { tr, tx } from '../utils/i18n';
import { GITHUB_REPO } from '../data/changelog';
import type { UpdaterStatus } from '../hooks/useAppUpdater';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  entries: WatchlistEntry[];
  customLists?: CustomList[];
  topFourIds?: string[];
  appVersion?: string;
  isDesktop?: boolean;
  isAndroid?: boolean;
  desktopPlatform?: 'darwin' | 'win32' | 'other';
  updaterStatus?: UpdaterStatus;
  availableUpdateVersion?: string;
  lastCheckedAt?: string | null;
  updateError?: string | null;
  onCheckUpdates?: () => void;
  onOpenUpdateModal?: () => void;
  onOpenChangelog?: () => void;
  accountLabel?: string;
  onOpenAccountModal?: () => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreBackup: (entries: WatchlistEntry[], customLists?: CustomList[], topFourIds?: string[]) => void;
  onDedupeLibrary?: () => number;
  onKeepOnlyLetterboxd?: () => { removedCount: number; clearedNotesCount: number };
  onClearAllNotes?: () => number;
  onResetLibrary?: () => void;
  onCloudSyncNow?: (overrideCode?: string, overrideUrl?: string) => Promise<void>;
}

export function SettingsModal({
  isOpen,
  settings,
  entries,
  customLists = [],
  topFourIds = [],
  appVersion = '1.0.0',
  isDesktop = false,
  isAndroid = false,
  desktopPlatform = 'darwin',
  updaterStatus = 'idle',
  availableUpdateVersion,
  lastCheckedAt,
  updateError,
  onCheckUpdates,
  onOpenUpdateModal,
  onOpenChangelog,
  accountLabel,
  onOpenAccountModal,
  onClose,
  onUpdateSettings,
  onRestoreBackup,
  onDedupeLibrary,
  onKeepOnlyLetterboxd,
  onClearAllNotes,
  onResetLibrary,
  onCloudSyncNow,
}: SettingsModalProps) {
  const titleId = useId();
  const importRef = useRef<HTMLInputElement>(null);
  const { dialogRef, requestClose } = useDialogModal(isOpen, onClose);

  const [tmdbKeyDraft, setTmdbKeyDraft] = useState(settings.tmdbApiKey);
  const [tmdbTestState, setTmdbTestState] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const [omdbKeyDraft, setOmdbKeyDraft] = useState(settings.omdbApiKey);
  const [omdbTestState, setOmdbTestState] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingOmdb, setTestingOmdb] = useState(false);

  const [geminiKeyDraft, setGeminiKeyDraft] = useState(settings.geminiApiKey);
  const [geminiTestState, setGeminiTestState] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingGemini, setTestingGemini] = useState(false);

  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [desktopBackupInfo, setDesktopBackupInfo] = useState<{
    exists: boolean;
    path?: string;
    updatedAt?: string;
  } | null>(null);

  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);

  const effectiveSyncUrl = settings.cloudSyncUrl || DEFAULT_CLOUD_SYNC_URL;

  const desktopBridge = (
    window as unknown as {
      kinovault?: {
        isDesktop?: boolean;
        getBackupInfo?: () => Promise<{ exists: boolean; path?: string; updatedAt?: string }>;
        revealBackupInFinder?: () => Promise<void>;
      };
    }
  ).kinovault;

  useEffect(() => {
    if (!isOpen) return;
    setTmdbKeyDraft(settings.tmdbApiKey);
    setOmdbKeyDraft(settings.omdbApiKey);
    setGeminiKeyDraft(settings.geminiApiKey);
  }, [isOpen, settings.tmdbApiKey, settings.omdbApiKey, settings.geminiApiKey]);

  useEffect(() => {
    if (!isOpen || !desktopBridge?.getBackupInfo) return;
    void desktopBridge.getBackupInfo().then((info) => setDesktopBackupInfo(info));
  }, [isOpen, desktopBridge]);

  const toggleSub = (id: string) => {
    const exists = settings.mySubscriptions.includes(id);
    const next = exists
      ? settings.mySubscriptions.filter((s) => s !== id)
      : [...settings.mySubscriptions, id];
    onUpdateSettings({ mySubscriptions: next });
  };

  const handleSaveTmdb = async () => {
    const cleaned = tmdbKeyDraft.trim();
    onUpdateSettings({ tmdbApiKey: cleaned });
    if (!cleaned) {
      setTmdbTestState({ ok: true, message: tr('TMDB-Key entfernt (kostenloser Live-Modus aktiv).', 'TMDB key removed (free live mode active).') });
      return;
    }
    setTesting(true);
    const result = await testTmdbApiKey(cleaned);
    setTmdbTestState(result);
    setTesting(false);
  };

  const handleSaveOmdb = async () => {
    const cleaned = omdbKeyDraft.trim();
    onUpdateSettings({ omdbApiKey: cleaned });
    if (!cleaned) {
      setOmdbTestState({ ok: true, message: tr('OMDb-Key entfernt (Wikidata/Letterboxd-Modus aktiv).', 'OMDb key removed (Wikidata/Letterboxd mode active).') });
      return;
    }
    setTestingOmdb(true);
    const result = await testOmdbApiKey(cleaned);
    setOmdbTestState(result);
    setTestingOmdb(false);
  };

  const handleSaveGemini = async () => {
    const cleaned = geminiKeyDraft.trim();
    onUpdateSettings({ geminiApiKey: cleaned });
    if (!cleaned) {
      setGeminiTestState({ ok: true, message: tr('Gemini-Key entfernt (Rolly nutzt lokalen Smart-Modus).', 'Gemini key removed (Rolly uses local smart mode).') });
      return;
    }
    setTestingGemini(true);
    const result = await testGeminiApiKey(cleaned);
    setGeminiTestState(result);
    setTestingGemini(false);
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog--narrow"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          {tx(settings.language, 'Einstellungen & Abos', 'Settings & Subscriptions')}
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label={tx(settings.language, 'Schließen', 'Close')}
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        {/* Content Preferences (Movies, Series, Anime) */}
        <div className="panel-box">
          <h2>{tx(settings.language, 'Präferenzen — Entdecken-Kategorien', 'Preferences — Explore Categories')}</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tx(
              settings.language,
              'Wähle aus, welche Kategorien auf der Entdecken-Seite angezeigt und empfohlen werden sollen.',
              'Choose which categories are shown and recommended on the Explore page.',
            )}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {(
              [
                { id: 'movie', label: tx(settings.language, 'Filme', 'Movies') },
                { id: 'tv', label: tx(settings.language, 'Serien', 'Series') },
                { id: 'anime', label: 'Anime' },
              ] as const
            ).map(({ id, label }) => {
              const current: MediaType[] =
                settings.enabledMediaTypes?.length
                  ? settings.enabledMediaTypes
                  : ['movie', 'tv', 'anime'];
              const active = current.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="chip"
                  aria-pressed={active}
                  onClick={() => {
                    if (active) {
                      if (current.length <= 1) return; // Keep at least 1 category active
                      onUpdateSettings({
                        enabledMediaTypes: current.filter((t) => t !== id),
                      });
                    } else {
                      onUpdateSettings({
                        enabledMediaTypes: [...current, id],
                      });
                    }
                  }}
                >
                  {label}
                  {active && <Check size={13} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Streaming Subscriptions */}
        <div className="panel-box">
          <h2>{tx(settings.language, 'Deine Streaming-Abos', 'Your Streaming Subscriptions')}</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr('Wähle deine aktiven Abos aus – KinoVault hebt Titel hervor, die du sofort streamen kannst, und erlaubt dir direkt danach zu filtern.', 'Select your active subscriptions – KinoVault highlights titles you can stream right away and lets you filter by them.')}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {SUBSCRIPTION_OPTIONS.map((sub) => {
              const active = settings.mySubscriptions.includes(sub.id);
              return (
                <button
                  key={sub.id}
                  type="button"
                  className="chip"
                  aria-pressed={active}
                  onClick={() => toggleSub(sub.id)}
                >
                  <span className="provider-dot" style={{ background: sub.color }} />
                  {sub.name}
                  {active && <Check size={13} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dedicated Rolly AI Assistant Toggle & Config */}
        <div className="panel-box">
          <div className="settings-toggle-row">
            <div style={{ minWidth: 0 }}>
              <h2 style={{ marginBottom: '0.25rem' }}>
                <Sparkles size={15} /> {tr('Rolly AI-Assistent', 'Rolly AI Assistant')}
                <span
                  className={`settings-status-pill ${
                    settings.mascotEnabled ? 'settings-status-pill--on' : ''
                  }`}
                >
                  {settings.mascotEnabled ? tr('Aktiv', 'Active') : tr('Deaktiviert', 'Disabled')}
                </span>
              </h2>
              <p className="settings-toggle-desc">
                {tr('Schwebender KI-Filmberater unten rechts inkl. Schnellsuche', 'Floating AI movie advisor in the bottom right, incl. quick search')} (<code>⌘K</code>). {tr('Wenn deaktiviert, werden Button und Tastenkürzel komplett ausgeschaltet.', 'When disabled, the button and shortcut are turned off completely.')}
              </p>
            </div>
            <AppSwitch
              checked={settings.mascotEnabled}
              onChange={(v) => onUpdateSettings({ mascotEnabled: v })}
              ariaLabel={tr('Rolly AI-Assistent aktivieren oder deaktivieren', 'Enable or disable the Rolly AI assistant')}
            />
          </div>

          {settings.mascotEnabled && (
            <div className="settings-subpanel">
              <div className="settings-subpanel__label">
                <KeyRound size={13} /> {tr('Optionaler Gemini API-Key (Rolly AI Boost)', 'Optional Gemini API key (Rolly AI Boost)')}
              </div>
              <p style={{ margin: '0 0 0.65rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {tr('Rolly läuft bereits kostenlos live über Letterboxd, AniList & deine Watchlist. Mit einem', 'Rolly already runs live for free using Letterboxd, AniList & your watchlist. With a')}{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                >
                  {tr('Gemini API-Key', 'Gemini API key')} <ExternalLink size={11} style={{ display: 'inline' }} />
                </a>{' '}
                {tr('nutzt Rolly zusätzlich', 'Rolly also uses')} <strong>Gemini 4 Hydrogen</strong>.
              </p>
              <div className="input-action-row">
                <input
                  type="password"
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="AIza…"
                  value={geminiKeyDraft}
                  onChange={(e) => setGeminiKeyDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={testingGemini}
                  onClick={handleSaveGemini}
                >
                  {testingGemini ? tr('Prüfe…', 'Checking…') : tr('Speichern & testen', 'Save & test')}
                </button>
              </div>
              {geminiTestState && (
                <div
                  className={`alert ${geminiTestState.ok ? 'alert--success' : 'alert--error'}`}
                  style={{ marginTop: '0.6rem' }}
                >
                  {geminiTestState.message}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Preferred Rating Source */}
        <div className="panel-box">
          <h2>
            <Star size={15} /> {tr('Standard-Bewertungsquelle', 'Default rating source')}
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr('Wähle aus, welche Bewertungsquelle standardmäßig auf allen Karten angezeigt und zum Sortieren verwendet wird. Im Detail-Modal siehst du immer alle Quellen im Vergleich.', 'Choose which rating source is shown on all cards by default and used for sorting. The detail view always compares all sources.')}
          </p>
          <AppSelect
            fullWidth
            ariaLabel={tr('Standard-Bewertungsquelle', 'Default rating source')}
            value={settings.preferredRatingSource}
            onChange={(v) => onUpdateSettings({ preferredRatingSource: v as RatingSource })}
            options={RATING_SOURCE_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
          />
        </div>

        {/* Region, Language & Theme */}
        <div className="panel-box">
          <h2>{tx(settings.language, 'Region, Sprache & Darstellung', 'Region, Language & Appearance')}</h2>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="settings-region">{tx(settings.language, 'Streaming-Land', 'Streaming Region')}</label>
              <AppSelect
                id="settings-region"
                fullWidth
                ariaLabel={tx(settings.language, 'Streaming-Land', 'Streaming Region')}
                value={settings.region}
                onChange={(v) => onUpdateSettings({ region: v as WatchRegion })}
                options={[
                  { value: 'DE', label: tr('Deutschland (DE)', 'Germany (DE)') },
                  { value: 'AT', label: tr('Österreich (AT)', 'Austria (AT)') },
                  { value: 'CH', label: tr('Schweiz (CH)', 'Switzerland (CH)') },
                  { value: 'US', label: 'USA (US)' },
                  { value: 'GB', label: tr('Großbritannien (GB)', 'United Kingdom (GB)') },
                ]}
              />
            </div>

            <div className="field">
              <label>{tx(settings.language, 'Sprache / Language', 'Language / Sprache')}</label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                {(
                  [
                    { id: 'de', label: 'Deutsch (DE)' },
                    { id: 'en', label: 'English (EN)' },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className="chip"
                    style={{ flex: 1, justifyContent: 'center' }}
                    aria-pressed={settings.language !== 'en' ? id === 'de' : id === 'en'}
                    onClick={() => onUpdateSettings({ language: id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.75rem' }}>
            <label>{tx(settings.language, 'Farbschema', 'Color Theme')}</label>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              {(
                [
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'system', label: 'Auto', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="chip"
                  style={{ flex: 1, justifyContent: 'center' }}
                  aria-pressed={settings.theme === id}
                  onClick={() => onUpdateSettings({ theme: id })}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Seasonal Theme */}
        <div className="panel-box">
          <h2>
            <Sparkles size={15} /> Seasonal Themes
          </h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="settings-season">{tr('Saison-Theme', 'Seasonal theme')}</label>
              <AppSelect
                id="settings-season"
                fullWidth
                ariaLabel={tr('Saison-Theme', 'Seasonal theme')}
                value={settings.seasonalThemeEnabled ? settings.seasonalTheme : 'off'}
                onChange={(v) => {
                  const val = v as SeasonalThemeId;
                  onUpdateSettings({
                    seasonalTheme: val,
                    seasonalThemeEnabled: val !== 'off',
                  });
                }}
                options={SEASONAL_THEME_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
              />
            </div>

            <div className="setting-switch-row">
              <span>{tr('Dezente Saison-Partikel (Schnee / Blüten / Blätter)', 'Subtle seasonal particles (snow / blossoms / leaves)')}</span>
              <AppSwitch
                checked={settings.seasonalParticles}
                onChange={(v) => onUpdateSettings({ seasonalParticles: v })}
                ariaLabel={tr('Dezente Saison-Partikel aktivieren oder deaktivieren', 'Enable or disable subtle seasonal particles')}
              />
            </div>
          </div>
        </div>

        {/* Optional TMDB API Key */}
        <div className="panel-box">
          <h2>
            <KeyRound size={15} /> {tr('TMDB API-Key (Optional für Live-Streaming-Anbieter)', 'TMDB API key (optional, for live streaming providers)')}
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr('Anime (AniList), Serien (TVMaze) und Filme (iTunes) laufen bereits komplett ohne Key. Mit einem kostenlosen', 'Anime (AniList), series (TVMaze) and movies (iTunes) already work entirely without a key. With a free')}{' '}
            <a
              href="https://www.themoviedb.org/settings/api"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
            >
              {tr('TMDB API-Key / Read Access Token', 'TMDB API key / read access token')} <ExternalLink size={12} style={{ display: 'inline' }} />
            </a>{' '}
            {tr('schaltest du zusätzlich tagesaktuelle JustWatch-Anbieter für Deutschland, offizielle Trailer und alle weltweiten Kinostarts frei.', 'you also unlock up-to-date JustWatch providers for Germany, official trailers and all worldwide cinema releases.')}
          </p>
          <div className="input-action-row">
            <input
              type="password"
              className="input"
              style={{ flex: 1 }}
              placeholder={tr('TMDB v3 API-Key oder v4 Read Access Token', 'TMDB v3 API key or v4 read access token')}
              value={tmdbKeyDraft}
              onChange={(e) => setTmdbKeyDraft(e.target.value)}
            />
            <button type="button" className="btn btn--primary" disabled={testing} onClick={handleSaveTmdb}>
              {testing ? tr('Prüfe…', 'Checking…') : tr('Speichern & testen', 'Save & test')}
            </button>
          </div>
          {tmdbTestState && (
            <div
              className={`alert ${tmdbTestState.ok ? 'alert--success' : 'alert--error'}`}
              style={{ marginTop: '0.65rem' }}
            >
              {tmdbTestState.message}
            </div>
          )}
        </div>

        {/* Optional OMDb API Key */}
        <div className="panel-box">
          <h2>
            <KeyRound size={15} /> {tr('OMDb API-Key (Optional für Live-IMDb & Rotten Tomatoes)', 'OMDb API key (optional, for live IMDb & Rotten Tomatoes)')}
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr('Letterboxd, Wikidata & Wikipedia liefern bereits viele IMDb-, Rotten-Tomatoes-, Metacritic- & Box-Office-Werte kostenlos. Mit einem kostenlosen', 'Letterboxd, Wikidata & Wikipedia already provide many IMDb, Rotten Tomatoes, Metacritic & box office values for free. With a free')}{' '}
            <a
              href="https://www.omdbapi.com/apikey.aspx"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
            >
              {tr('OMDb API-Key', 'OMDb API key')} <ExternalLink size={12} style={{ display: 'inline' }} />
            </a>{' '}
            {tr('(1.000 Abfragen/Tag) erhältst du zusätzlich tagesaktuelle IMDb-, RT-, Metacritic-, FSK- & Award-Daten auch für brandneue Releases.', '(1,000 requests/day) you also get up-to-date IMDb, RT, Metacritic, age rating & award data, even for brand-new releases.')}
          </p>
          <div className="input-action-row">
            <input
              type="password"
              className="input"
              style={{ flex: 1 }}
              placeholder={tr('OMDb API-Key (z. B. a1b2c3d4)', 'OMDb API key (e.g. a1b2c3d4)')}
              value={omdbKeyDraft}
              onChange={(e) => setOmdbKeyDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn btn--primary"
              disabled={testingOmdb}
              onClick={handleSaveOmdb}
            >
              {testingOmdb ? tr('Prüfe…', 'Checking…') : tr('Speichern & testen', 'Save & test')}
            </button>
          </div>
          {omdbTestState && (
            <div
              className={`alert ${omdbTestState.ok ? 'alert--success' : 'alert--error'}`}
              style={{ marginTop: '0.65rem' }}
            >
              {omdbTestState.message}
            </div>
          )}
        </div>

        {/* Cloud Sync & Account Token */}
        <div className="panel-box">
          <h2>
            <Smartphone size={15} /> {tr('Account & Cloud-Sync (Handy, Desktop & Browser)', 'Account & cloud sync (phone, desktop & browser)')}
          </h2>
          <p style={{ margin: '0 0 0.8rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr('Deine Watchlist, Bewertungen, Folgen-Fortschritt, Top 4 & Listen sind über dein persönliches User-Token automatisch auf', 'Your watchlist, ratings, episode progress, Top 4 & lists are automatically synced via your personal user token to')}{' '}
            <strong>{effectiveSyncUrl.replace(/^https?:\/\//, '')}</strong>{tr(' synchronisiert.', '.')}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.6rem',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.7rem 0.85rem',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              <User size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                  {accountLabel || tr('Aktiver User-Token Account', 'Active user token account')}
                </div>
                {settings.cloudSyncLastAt && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {tr('Zuletzt synchronisiert:', 'Last synced:')}{' '}
                    {formatGermanDate(settings.cloudSyncLastAt)}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <button
                type="button"
                className="btn btn--sm"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  setCloudMsg(null);
                  try {
                    await onCloudSyncNow?.();
                    setCloudMsg(tr('Cloud-Sync erfolgreich abgeschlossen ✓', 'Cloud sync completed successfully ✓'));
                  } catch (err) {
                    setCloudMsg(err instanceof Error ? err.message : tr('Sync fehlgeschlagen.', 'Sync failed.'));
                  } finally {
                    setCloudBusy(false);
                  }
                }}
              >
                <RefreshCw size={13} className={cloudBusy ? 'spin' : ''} /> {tr('Jetzt syncen', 'Sync now')}
              </button>
              {onOpenAccountModal && (
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => {
                    onClose();
                    onOpenAccountModal();
                  }}
                >
                  <Cloud size={13} /> {tr('Account & Token verwalten →', 'Manage account & token →')}
                </button>
              )}
            </div>
          </div>

          <div className="setting-switch-row" style={{ marginTop: '0.7rem', fontSize: '0.8rem' }}>
            <span>{tr('Optionale API-Keys (TMDB / OMDb / Gemini) ebenfalls in die Cloud synchronisieren', 'Also sync optional API keys (TMDB / OMDb / Gemini) to the cloud')}</span>
            <AppSwitch
              checked={settings.cloudSyncIncludeApiKeys}
              onChange={(v) => onUpdateSettings({ cloudSyncIncludeApiKeys: v })}
              ariaLabel={tr('Optionale API-Keys in die Cloud synchronisieren', 'Sync optional API keys to the cloud')}
            />
          </div>

          {cloudMsg && (
            <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: 'var(--accent)' }}>{cloudMsg}</p>
          )}
        </div>

        {/* macOS Desktop & Auto-Backup */}
        <div className="panel-box">
          <h2>
            <Laptop size={15} /> {tr('macOS Desktop-Funktionen & Auto-Backup', 'macOS desktop features & auto backup')}
          </h2>
          <div className="form-grid">
            <div className="setting-switch-row">
              <span>{tr('Menüleisten-Widget anzeigen (+1 Folge, Nächste Releases, Quick Roll)', 'Show menu bar widget (+1 episode, upcoming releases, Quick Roll)')}</span>
              <AppSwitch
                checked={settings.desktopTrayEnabled}
                onChange={(v) => onUpdateSettings({ desktopTrayEnabled: v })}
                ariaLabel={tr('Menüleisten-Widget anzeigen', 'Show menu bar widget')}
              />
            </div>

            <div className="setting-switch-row">
              <span>{tr('Native macOS-Benachrichtigungen für heutige Releases & neue Folgen', 'Native macOS notifications for today’s releases & new episodes')}</span>
              <AppSwitch
                checked={settings.desktopNotificationsEnabled}
                onChange={(v) => onUpdateSettings({ desktopNotificationsEnabled: v })}
                ariaLabel={tr('Native macOS-Benachrichtigungen aktivieren', 'Enable native macOS notifications')}
              />
            </div>

            <div className="setting-switch-row">
              <span>{tr('Globales Rolly-Shortcut (⌥Space / ⌘⇧K) aus jeder App heraus', 'Global Rolly shortcut (⌥Space / ⌘⇧K) from any app')}</span>
              <AppSwitch
                checked={settings.globalRollyShortcutEnabled}
                onChange={(v) => onUpdateSettings({ globalRollyShortcutEnabled: v })}
                ariaLabel={tr('Globales Rolly-Shortcut aktivieren', 'Enable global Rolly shortcut')}
              />
            </div>

            {desktopBridge?.isDesktop && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  paddingTop: '0.5rem',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Auto-Backup:{' '}
                  {desktopBackupInfo?.exists && desktopBackupInfo.updatedAt
                    ? `${tr('Aktiv', 'Active')} (${formatGermanDate(desktopBackupInfo.updatedAt)})`
                    : tr('Wird automatisch unter Application Support gesichert', 'Saved automatically to Application Support')}
                </span>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => void desktopBridge.revealBackupInFinder?.()}
                >
                  <FolderOpen size={13} /> {tr('Im Finder zeigen', 'Show in Finder')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* App Updates & Version */}
        <div className="panel-box">
          <h2>
            <Sparkles size={15} /> {tr('App-Updates & Version', 'App updates & version')}
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem', marginBottom: '0.6rem' }}>
            <span className="update-ver-pill update-ver-pill--new">v{appVersion}</span>
            <span className="update-platform-tag">
              {isDesktop
                ? desktopPlatform === 'win32'
                  ? 'Windows App'
                  : 'macOS App'
                : isAndroid
                  ? 'Android App'
                  : 'Mobile & Web PWA'}
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              GitHub: {GITHUB_REPO}
            </span>
          </div>

          <div className="setting-switch-row" style={{ marginBottom: '0.75rem' }}>
            <span>{tr('Automatisch beim App-Start nach neuen Versionen & Fixes suchen', 'Check for new versions & fixes automatically on app start')}</span>
            <AppSwitch
              checked={settings.autoCheckUpdates}
              onChange={(v) => onUpdateSettings({ autoCheckUpdates: v })}
              ariaLabel={tr('Automatisch beim App-Start nach Updates suchen', 'Check for updates automatically on app start')}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {onCheckUpdates && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                disabled={updaterStatus === 'checking'}
                onClick={onCheckUpdates}
              >
                <RefreshCw size={14} className={updaterStatus === 'checking' ? 'spin-icon' : ''} />
                {updaterStatus === 'checking' ? tr('Prüfe…', 'Checking…') : tr('Jetzt nach Updates suchen', 'Check for updates now')}
              </button>
            )}
            {availableUpdateVersion && onOpenUpdateModal && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={onOpenUpdateModal}
              >
                <Sparkles size={14} color="var(--accent)" /> {tr('Update', 'Open update')} v{availableUpdateVersion}{tr(' öffnen', '')}
              </button>
            )}
            {onOpenChangelog && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={onOpenChangelog}
              >
                {tr('Was ist neu (Changelog)', 'What\'s new (changelog)')}
              </button>
            )}
          </div>

          {updaterStatus === 'up_to_date' && (
            <div className="alert alert--success" style={{ marginTop: '0.65rem' }}>
              {tr('Du nutzt bereits die aktuellste Version', 'You are already on the latest version')} (v{appVersion}) ✓
              {lastCheckedAt
                ? ` · ${tr('Geprüft', 'Checked')} ${new Date(lastCheckedAt).toLocaleTimeString(tr('de-DE', 'en-GB'), { hour: '2-digit', minute: '2-digit' })}${tr(' Uhr', '')}`
                : ''}
            </div>
          )}
          {updateError && (
            <div className="alert alert--error" style={{ marginTop: '0.65rem' }}>
              {updateError}
            </div>
          )}
        </div>

        {/* Local Backup */}
        <div className="panel-box">
          <h2>{tr('Lokales Backup (JSON)', 'Local backup (JSON)')}</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {tr(
              `Alle Daten werden lokal in deinem Browser gespeichert (${entries.length} Einträge, ${customLists.length} Listen). Exportiere jederzeit ein Backup oder stelle es auf einem anderen Gerät wieder her.`,
              `All data is stored locally in your browser (${entries.length} entries, ${customLists.length} lists). Export a backup at any time or restore it on another device.`,
            )}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => exportBackupJson(entries, settings, customLists, topFourIds)}
            >
              <Download size={14} /> {tr('JSON-Backup exportieren', 'Export JSON backup')}
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const text = await file.text();
                  const { entries: restored, customLists: restoredLists, topFourIds: restoredTop4 } =
                    parseBackupJson(text);
                  onRestoreBackup(restored, restoredLists, restoredTop4);
                  setBackupMsg(tr(`${restored.length} Einträge aus Backup wiederhergestellt.`, `Restored ${restored.length} entries from backup.`));
                } catch (err) {
                  setBackupMsg(err instanceof Error ? err.message : tr('Backup ungültig.', 'Invalid backup.'));
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => importRef.current?.click()}
            >
              <Upload size={14} /> {tr('JSON-Backup importieren', 'Import JSON backup')}
            </button>
            {onDedupeLibrary && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  const removed = onDedupeLibrary();
                  setBackupMsg(
                    removed > 0
                      ? tr(
                          `${removed} Duplikat${removed === 1 ? '' : 'e'} zusammengeführt.`,
                          `Merged ${removed} duplicate${removed === 1 ? '' : 's'}.`,
                        )
                      : tr('Keine Duplikate in deiner Bibliothek gefunden ✓', 'No duplicates found in your library ✓'),
                  );
                }}
              >
                <Sparkles size={14} /> {tr('Duplikate prüfen & bereinigen', 'Find & merge duplicates')}
              </button>
            )}
          </div>
          {backupMsg && (
            <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: 'var(--accent)' }}>{backupMsg}</p>
          )}

          {(onKeepOnlyLetterboxd || onClearAllNotes || onResetLibrary) && (
            <div
              style={{
                marginTop: '0.9rem',
                paddingTop: '0.85rem',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: 'var(--text-muted)',
                  marginBottom: '0.5rem',
                }}
              >
                {tr('BIBLIOTHEK AUFRÄUMEN', 'CLEAN UP LIBRARY')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {onKeepOnlyLetterboxd && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      const res = onKeepOnlyLetterboxd();
                      setBackupMsg(
                        tr(
                          `Bereinigt: ${res.removedCount} Demo-/Test-Einträge & ${res.clearedNotesCount} Reviews entfernt.`,
                          `Cleaned up: removed ${res.removedCount} demo/test entries & ${res.clearedNotesCount} reviews.`,
                        ),
                      );
                    }}
                  >
                    {tr('Nur Letterboxd-Daten behalten', 'Keep only Letterboxd data')}
                  </button>
                )}
                {onClearAllNotes && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      const cleared = onClearAllNotes();
                      setBackupMsg(
                        cleared > 0
                          ? tr(`${cleared} Reviews / Notizen geleert ✓`, `Cleared ${cleared} reviews / notes ✓`)
                          : tr('Keine Reviews oder Notizen vorhanden ✓', 'No reviews or notes found ✓'),
                      );
                    }}
                  >
                    {tr('Alle Reviews / Notizen leeren', 'Clear all reviews / notes')}
                  </button>
                )}
                {onResetLibrary && !confirmReset && (
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    onClick={() => setConfirmReset(true)}
                  >
                    <Trash2 size={13} /> {tr('Bibliothek komplett leeren', 'Empty entire library')}
                  </button>
                )}
                {onResetLibrary && confirmReset && (
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn--sm btn--danger"
                      onClick={() => {
                        onResetLibrary();
                        setConfirmReset(false);
                        setBackupMsg(tr('Bibliothek auf 0 Einträge zurückgesetzt.', 'Library reset to 0 entries.'));
                      }}
                    >
                      {tr(`Wirklich alle ${entries.length} löschen?`, `Really delete all ${entries.length}?`)}
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      {tr('Abbrechen', 'Cancel')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
