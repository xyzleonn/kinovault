import { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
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
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomList,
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
import {
  buildPairingUrl,
  DEFAULT_CLOUD_SYNC_URL,
  generateSyncCode,
} from '../services/cloudSyncService';
import { renderQrSvgDataUrl } from '../utils/qrCode';
import { RATING_SOURCE_OPTIONS } from '../utils/ratingsHelper';
import { SEASONAL_THEME_OPTIONS } from '../utils/seasons';
import { formatGermanDate } from '../utils/formatters';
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

  const [syncCodeDraft, setSyncCodeDraft] = useState(settings.cloudSyncCode || '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setSyncCodeDraft(settings.cloudSyncCode || '');
  }, [settings.cloudSyncCode]);

  const effectiveSyncUrl = settings.cloudSyncUrl || DEFAULT_CLOUD_SYNC_URL;
  const pairingUrl = settings.cloudSyncCode
    ? buildPairingUrl(effectiveSyncUrl, settings.cloudSyncCode)
    : '';

  useEffect(() => {
    if (!isOpen || !settings.cloudSyncEnabled || !pairingUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void renderQrSvgDataUrl(pairingUrl)
      .then((uri) => {
        if (!cancelled) setQrDataUrl(uri);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, settings.cloudSyncEnabled, pairingUrl]);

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
      setTmdbTestState({ ok: true, message: 'TMDB-Key entfernt (kostenloser Live-Modus aktiv).' });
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
      setOmdbTestState({ ok: true, message: 'OMDb-Key entfernt (Wikidata/Letterboxd-Modus aktiv).' });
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
      setGeminiTestState({ ok: true, message: 'Gemini-Key entfernt (Rolly nutzt lokalen Smart-Modus).' });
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
          Einstellungen &amp; Abos
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label="Schließen"
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        {/* Streaming Subscriptions */}
        <div className="panel-box">
          <h2>Deine Streaming-Abos</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Wähle deine aktiven Abos aus – KinoVault hebt Titel hervor, die du sofort streamen kannst,
            und erlaubt dir direkt danach zu filtern.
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
                <Sparkles size={15} /> Rolly AI-Assistent
                <span
                  className={`settings-status-pill ${
                    settings.mascotEnabled ? 'settings-status-pill--on' : ''
                  }`}
                >
                  {settings.mascotEnabled ? 'Aktiv' : 'Deaktiviert'}
                </span>
              </h2>
              <p className="settings-toggle-desc">
                Schwebender KI-Filmberater unten rechts inkl. Schnellsuche (<code>⌘K</code>). Wenn
                deaktiviert, werden Button und Tastenkürzel komplett ausgeschaltet.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.mascotEnabled}
              aria-label="Rolly AI-Assistent aktivieren oder deaktivieren"
              className={`toggle-switch ${settings.mascotEnabled ? 'toggle-switch--on' : ''}`}
              onClick={() => onUpdateSettings({ mascotEnabled: !settings.mascotEnabled })}
            >
              <span className="toggle-switch__thumb" />
            </button>
          </div>

          {settings.mascotEnabled && (
            <div className="settings-subpanel">
              <div className="settings-subpanel__label">
                <KeyRound size={13} /> Optionaler Gemini API-Key (Rolly AI Boost)
              </div>
              <p style={{ margin: '0 0 0.65rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Rolly läuft bereits kostenlos live über Letterboxd, AniList &amp; deine Watchlist. Mit
                einem{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                >
                  Gemini API-Key <ExternalLink size={11} style={{ display: 'inline' }} />
                </a>{' '}
                nutzt Rolly zusätzlich <strong>Gemini 4 Hydrogen</strong>.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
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
                  {testingGemini ? 'Prüfe…' : 'Speichern & testen'}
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
            <Star size={15} /> Standard-Bewertungsquelle
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Wähle aus, welche Bewertungsquelle standardmäßig auf allen Karten angezeigt und zum Sortieren
            verwendet wird. Im Detail-Modal siehst du immer alle Quellen im Vergleich.
          </p>
          <select
            className="select"
            style={{ width: '100%' }}
            aria-label="Standard-Bewertungsquelle"
            value={settings.preferredRatingSource}
            onChange={(e) => onUpdateSettings({ preferredRatingSource: e.target.value as RatingSource })}
          >
            {RATING_SOURCE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Region & Theme */}
        <div className="panel-box">
          <h2>Region &amp; Darstellung</h2>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="settings-region">Streaming-Land</label>
              <select
                id="settings-region"
                className="select"
                value={settings.region}
                onChange={(e) => onUpdateSettings({ region: e.target.value as WatchRegion })}
              >
                <option value="DE">Deutschland (DE)</option>
                <option value="AT">Österreich (AT)</option>
                <option value="CH">Schweiz (CH)</option>
                <option value="US">USA (US)</option>
                <option value="GB">Großbritannien (GB)</option>
              </select>
            </div>

            <div className="field">
              <label>Farbschema</label>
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
        </div>

        {/* Seasonal Theme */}
        <div className="panel-box">
          <h2>
            <Sparkles size={15} /> Seasonal Themes
          </h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="settings-season">Saison-Theme</label>
              <select
                id="settings-season"
                className="select"
                value={settings.seasonalThemeEnabled ? settings.seasonalTheme : 'off'}
                onChange={(e) => {
                  const val = e.target.value as SeasonalThemeId;
                  onUpdateSettings({
                    seasonalTheme: val,
                    seasonalThemeEnabled: val !== 'off',
                  });
                }}
              >
                {SEASONAL_THEME_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={settings.seasonalParticles}
                onChange={(e) => onUpdateSettings({ seasonalParticles: e.target.checked })}
              />
              Dezente Saison-Partikel (Schnee / Blüten / Blätter)
            </label>
          </div>
        </div>

        {/* Optional TMDB API Key */}
        <div className="panel-box">
          <h2>
            <KeyRound size={15} /> TMDB API-Key (Optional für Live-Streaming-Anbieter)
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Anime (AniList), Serien (TVMaze) und Filme (iTunes) laufen bereits komplett ohne Key. Mit
            einem kostenlosen{' '}
            <a
              href="https://www.themoviedb.org/settings/api"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
            >
              TMDB API-Key / Read Access Token <ExternalLink size={12} style={{ display: 'inline' }} />
            </a>{' '}
            schaltest du zusätzlich tagesaktuelle JustWatch-Anbieter für Deutschland, offizielle Trailer
            und alle weltweiten Kinostarts frei.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="password"
              className="input"
              style={{ flex: 1 }}
              placeholder="TMDB v3 API-Key oder v4 Read Access Token"
              value={tmdbKeyDraft}
              onChange={(e) => setTmdbKeyDraft(e.target.value)}
            />
            <button type="button" className="btn btn--primary" disabled={testing} onClick={handleSaveTmdb}>
              {testing ? 'Prüfe…' : 'Speichern & testen'}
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
            <KeyRound size={15} /> OMDb API-Key (Optional für Live-IMDb &amp; Rotten Tomatoes)
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Letterboxd, Wikidata &amp; Wikipedia liefern bereits viele IMDb-, Rotten-Tomatoes-,
            Metacritic- &amp; Box-Office-Werte kostenlos. Mit einem kostenlosen{' '}
            <a
              href="https://www.omdbapi.com/apikey.aspx"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
            >
              OMDb API-Key <ExternalLink size={12} style={{ display: 'inline' }} />
            </a>{' '}
            (1.000 Abfragen/Tag) erhältst du zusätzlich tagesaktuelle IMDb-, RT-, Metacritic-, FSK- &amp;
            Award-Daten auch für brandneue Releases.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="password"
              className="input"
              style={{ flex: 1 }}
              placeholder="OMDb API-Key (z. B. a1b2c3d4)"
              value={omdbKeyDraft}
              onChange={(e) => setOmdbKeyDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn btn--primary"
              disabled={testingOmdb}
              onClick={handleSaveOmdb}
            >
              {testingOmdb ? 'Prüfe…' : 'Speichern & testen'}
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

        {/* Cloud Sync & Mobile PWA Pairing */}
        <div className="panel-box">
          <h2>
            <Smartphone size={15} /> Handy &amp; Cloud-Sync (Android App &amp; iPhone PWA)
          </h2>
          <p style={{ margin: '0 0 0.8rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Synchronisiere Watchlist, Bewertungen, Folgen-Fortschritt, Top 4 &amp; eigene Listen automatisch
            zwischen Desktop, Android App und iPhone über <strong>{effectiveSyncUrl.replace(/^https?:\/\//, '')}</strong>.
          </p>

          {!settings.cloudSyncEnabled || !settings.cloudSyncCode ? (
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={cloudBusy}
                  onClick={async () => {
                    const freshCode = generateSyncCode();
                    setSyncCodeDraft(freshCode);
                    onUpdateSettings({
                      cloudSyncEnabled: true,
                      cloudSyncCode: freshCode,
                      cloudSyncUrl: effectiveSyncUrl,
                    });
                    setCloudBusy(true);
                    setCloudMsg(null);
                    try {
                      await onCloudSyncNow?.(freshCode, effectiveSyncUrl);
                      setCloudMsg('Cloud-Vault erstellt & aktuelle Bibliothek hochgeladen ✓');
                    } catch (err) {
                      setCloudMsg(err instanceof Error ? err.message : 'Sync fehlgeschlagen.');
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                >
                  <Cloud size={15} /> Cloud-Sync aktivieren &amp; QR-Code erzeugen
                </button>
              </div>

              <div className="cloud-manual-pair">
                <input
                  type="text"
                  className="input"
                  placeholder="Vorhandenen Sync-Code eingeben (KV-XXXX-...)"
                  value={syncCodeDraft}
                  onChange={(e) => setSyncCodeDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={cloudBusy || syncCodeDraft.trim().length < 12}
                  onClick={async () => {
                    const cleanCode = syncCodeDraft.trim().toUpperCase();
                    onUpdateSettings({
                      cloudSyncEnabled: true,
                      cloudSyncCode: cleanCode,
                      cloudSyncUrl: effectiveSyncUrl,
                    });
                    setCloudBusy(true);
                    setCloudMsg(null);
                    try {
                      await onCloudSyncNow?.(cleanCode, effectiveSyncUrl);
                      setCloudMsg('Mit vorhandenem Cloud-Vault verbunden & synchronisiert ✓');
                    } catch (err) {
                      setCloudMsg(err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.');
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                >
                  Verbinden
                </button>
              </div>
            </div>
          ) : (
            <div className="cloud-sync-active">
              <div className="cloud-sync-qr-wrap">
                {qrDataUrl ? (
                  <div className="qr-card">
                    <img
                      src={qrDataUrl}
                      alt="QR-Code zum Koppeln des Smartphones mit KinoVault"
                      width={168}
                      height={168}
                    />
                  </div>
                ) : null}
                <div className="cloud-sync-meta">
                  <div className="cloud-sync-code-row">
                    <code>{settings.cloudSyncCode}</code>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        void navigator.clipboard?.writeText(pairingUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2200);
                      }}
                    >
                      {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                      {copiedLink ? 'Kopiert ✓' : 'Link kopieren'}
                    </button>
                  </div>

                  <p style={{ margin: '0.45rem 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong>Einrichten:</strong> Auf <strong>Android</strong> die offizielle{' '}
                    <strong>.apk</strong> (über GitHub Releases) installieren und Sync-Code eingeben oder QR
                    scannen; auf <strong>iPhone / iPad</strong> per Kamera scannen → in Safari{' '}
                    <em>Teilen → „Zum Home-Bildschirm“</em>.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn--sm btn--primary"
                      disabled={cloudBusy}
                      onClick={async () => {
                        setCloudBusy(true);
                        setCloudMsg(null);
                        try {
                          await onCloudSyncNow?.();
                          setCloudMsg('Cloud-Sync erfolgreich abgeschlossen ✓');
                        } catch (err) {
                          setCloudMsg(err instanceof Error ? err.message : 'Sync fehlgeschlagen.');
                        } finally {
                          setCloudBusy(false);
                        }
                      }}
                    >
                      <RefreshCw size={13} className={cloudBusy ? 'spin' : ''} /> Jetzt synchronisieren
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        onUpdateSettings({ cloudSyncEnabled: false });
                        setCloudMsg('Cloud-Sync auf diesem Gerät pausiert.');
                      }}
                    >
                      Trennen
                    </button>
                    {settings.cloudSyncLastAt && (
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Zuletzt: {formatGermanDate(settings.cloudSyncLastAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer', marginTop: '0.65rem' }}>
                <input
                  type="checkbox"
                  checked={settings.cloudSyncIncludeApiKeys}
                  onChange={(e) => onUpdateSettings({ cloudSyncIncludeApiKeys: e.target.checked })}
                />
                Optionale API-Keys (TMDB / OMDb / Gemini) ebenfalls in die Cloud synchronisieren
              </label>
            </div>
          )}

          {cloudMsg && (
            <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: 'var(--accent)' }}>{cloudMsg}</p>
          )}
        </div>

        {/* macOS Desktop & Auto-Backup */}
        <div className="panel-box">
          <h2>
            <Laptop size={15} /> macOS Desktop-Funktionen &amp; Auto-Backup
          </h2>
          <div className="form-grid">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={settings.desktopTrayEnabled}
                onChange={(e) => onUpdateSettings({ desktopTrayEnabled: e.target.checked })}
              />
              Menüleisten-Widget anzeigen (+1 Folge, Nächste Releases, Quick Roll)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={settings.desktopNotificationsEnabled}
                onChange={(e) => onUpdateSettings({ desktopNotificationsEnabled: e.target.checked })}
              />
              Native macOS-Benachrichtigungen für heutige Releases &amp; neue Folgen
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={settings.globalRollyShortcutEnabled}
                onChange={(e) => onUpdateSettings({ globalRollyShortcutEnabled: e.target.checked })}
              />
              Globales Rolly-Shortcut (⌥Space / ⌘⇧K) aus jeder App heraus
            </label>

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
                    ? `Aktiv (${formatGermanDate(desktopBackupInfo.updatedAt)})`
                    : 'Wird automatisch unter Application Support gesichert'}
                </span>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => void desktopBridge.revealBackupInFinder?.()}
                >
                  <FolderOpen size={13} /> Im Finder zeigen
                </button>
              </div>
            )}
          </div>
        </div>

        {/* App Updates & Version */}
        <div className="panel-box">
          <h2>
            <Sparkles size={15} /> App-Updates &amp; Version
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

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', marginBottom: '0.75rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.autoCheckUpdates}
              onChange={(e) => onUpdateSettings({ autoCheckUpdates: e.target.checked })}
            />
            <span>Automatisch beim App-Start nach neuen Versionen &amp; Fixes suchen</span>
          </label>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {onCheckUpdates && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                disabled={updaterStatus === 'checking'}
                onClick={onCheckUpdates}
              >
                <RefreshCw size={14} className={updaterStatus === 'checking' ? 'spin-icon' : ''} />
                {updaterStatus === 'checking' ? 'Prüfe…' : 'Jetzt nach Updates suchen'}
              </button>
            )}
            {availableUpdateVersion && onOpenUpdateModal && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={onOpenUpdateModal}
              >
                <Sparkles size={14} color="var(--accent)" /> Update v{availableUpdateVersion} öffnen
              </button>
            )}
            {onOpenChangelog && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={onOpenChangelog}
              >
                Was ist neu (Changelog)
              </button>
            )}
          </div>

          {updaterStatus === 'up_to_date' && (
            <div className="alert alert--success" style={{ marginTop: '0.65rem' }}>
              Du nutzt bereits die aktuellste Version (v{appVersion}) ✓
              {lastCheckedAt
                ? ` · Geprüft ${new Date(lastCheckedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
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
          <h2>Lokales Backup (JSON)</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Alle Daten werden lokal in deinem Browser gespeichert ({entries.length} Einträge,{' '}
            {customLists.length} Listen). Exportiere jederzeit ein Backup oder stelle es auf einem
            anderen Gerät wieder her.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => exportBackupJson(entries, settings, customLists, topFourIds)}
            >
              <Download size={14} /> JSON-Backup exportieren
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
                  setBackupMsg(`${restored.length} Einträge aus Backup wiederhergestellt.`);
                } catch (err) {
                  setBackupMsg(err instanceof Error ? err.message : 'Backup ungültig.');
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => importRef.current?.click()}
            >
              <Upload size={14} /> JSON-Backup importieren
            </button>
            {onDedupeLibrary && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  const removed = onDedupeLibrary();
                  setBackupMsg(
                    removed > 0
                      ? `${removed} Duplikat${removed === 1 ? '' : 'e'} zusammengeführt.`
                      : 'Keine Duplikate in deiner Bibliothek gefunden ✓',
                  );
                }}
              >
                <Sparkles size={14} /> Duplikate prüfen &amp; bereinigen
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
                BIBLIOTHEK AUFRÄUMEN
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {onKeepOnlyLetterboxd && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      const res = onKeepOnlyLetterboxd();
                      setBackupMsg(
                        `Bereinigt: ${res.removedCount} Demo-/Test-Einträge & ${res.clearedNotesCount} Reviews entfernt.`,
                      );
                    }}
                  >
                    Nur Letterboxd-Daten behalten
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
                          ? `${cleared} Reviews / Notizen geleert ✓`
                          : 'Keine Reviews oder Notizen vorhanden ✓',
                      );
                    }}
                  >
                    Alle Reviews / Notizen leeren
                  </button>
                )}
                {onResetLibrary && !confirmReset && (
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    onClick={() => setConfirmReset(true)}
                  >
                    <Trash2 size={13} /> Bibliothek komplett leeren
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
                        setBackupMsg('Bibliothek auf 0 Einträge zurückgesetzt.');
                      }}
                    >
                      Wirklich alle {entries.length} löschen?
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Abbrechen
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
