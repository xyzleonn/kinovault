import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Copy,
  Download,
  KeyRound,
  LogIn,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  DEFAULT_CLOUD_SYNC_URL,
  fetchCloudAccount,
  generateSyncCode,
  isValidUserToken,
  normalizeUserToken,
  registerCloudAccount,
  type CloudAccountCheckResult,
} from '../services/cloudSyncService';
import {
  computeUserId,
  downloadRecoveryTokenFile,
  type UserSession,
} from '../services/accountService';
import type { AppLanguage } from '../types/media';
import { tx } from '../utils/i18n';

interface WelcomeAuthScreenProps {
  initialError?: string | null;
  initialMode?: 'create' | 'login';
  onAuthenticated: (
    session: UserSession,
    initialCloudResult?: CloudAccountCheckResult,
    isNewAccount?: boolean,
  ) => Promise<void> | void;
  onGuestMode: () => void;
}

export function WelcomeAuthScreen({
  initialError = null,
  initialMode = 'create',
  onAuthenticated,
  onGuestMode,
}: WelcomeAuthScreenProps) {
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      return localStorage.getItem('kinovault-language') === 'en' ? 'en' : 'de';
    } catch {
      return 'de';
    }
  });
  const toggleLang = () => {
    const next: AppLanguage = lang === 'en' ? 'de' : 'en';
    setLang(next);
    try {
      localStorage.setItem('kinovault-language', next);
      document.documentElement.lang = next;
    } catch {
      // Ignore storage errors
    }
  };
  const [mode, setMode] = useState<'create' | 'login'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  // Recovery confirmation step after creating a new account
  const [createdSession, setCreatedSession] = useState<UserSession | null>(null);
  const [cloudWarning, setCloudWarning] = useState<string | null>(null);
  const [retryingCloud, setRetryingCloud] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState(false);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCloudWarning(null);
    setBusy(true);

    try {
      const cleanName = displayName.trim().slice(0, 32);
      const cloudUrl = DEFAULT_CLOUD_SYNC_URL;
      let token = generateSyncCode();
      let userId = await computeUserId(token);
      let registrationWarning: string | null = null;

      // Register in Cloudflare KV (retry once if extreme collision occurs, surface warning if offline)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await registerCloudAccount(cloudUrl, token, {
            displayName: cleanName || undefined,
          });
          userId = res.userId || userId;
          registrationWarning = null;
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : tx(lang, 'Verbindungsfehler', 'Connection error');
          if (msg.includes('bereits vergeben') && attempt === 0) {
            token = generateSyncCode();
            userId = await computeUserId(token);
            continue;
          }
          registrationWarning = tx(
            lang,
            `Cloud-Registrierung fehlgeschlagen (${msg}). Dein Token funktioniert lokal und wird beim nächsten Sync in der Cloud gespeichert.`,
            `Cloud registration failed (${msg}). Your token works locally and will be saved to the cloud on the next sync.`,
          );
          break;
        }
      }

      const session: UserSession = {
        token,
        userId,
        displayName: cleanName,
        createdAt: new Date().toISOString(),
        cloudUrl,
      };
      setCloudWarning(registrationWarning);
      setCreatedSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx(lang, 'Account konnte nicht erstellt werden.', 'The account could not be created.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryCloudRegistration = async () => {
    if (!createdSession) return;
    setRetryingCloud(true);
    try {
      const res = await registerCloudAccount(createdSession.cloudUrl, createdSession.token, {
        displayName: createdSession.displayName || undefined,
      });
      if (res.userId && res.userId !== createdSession.userId) {
        setCreatedSession({ ...createdSession, userId: res.userId });
      }
      setCloudWarning(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Verbindungsfehler', 'Connection error');
      setCloudWarning(
        tx(lang, `Cloud-Registrierung fehlgeschlagen (${msg}).`, `Cloud registration failed (${msg}).`),
      );
    } finally {
      setRetryingCloud(false);
    }
  };

  const handleLoginWithToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizeUserToken(tokenInput);
    if (!isValidUserToken(normalized)) {
      setError(tx(lang, 'Bitte gib ein gültiges User-Token ein (z. B. KV-XXXX-XXXX-XXXX-XXXX).', 'Please enter a valid user token (e.g. KV-XXXX-XXXX-XXXX-XXXX).'));
      return;
    }

    setBusy(true);
    try {
      const cloudUrl = DEFAULT_CLOUD_SYNC_URL;
      const result = await fetchCloudAccount(cloudUrl, normalized);
      if (!result.exists) {
        setError(
          tx(lang, 'Kein Account mit diesem Token gefunden. Prüfe die Schreibweise oder erstelle einen neuen Account.', 'No account found for this token. Check the spelling or create a new account.'),
        );
        return;
      }

      const userId = result.userId || (await computeUserId(normalized));
      const session: UserSession = {
        token: normalized,
        userId,
        displayName: result.profile?.displayName?.trim() || '',
        createdAt: result.profile?.createdAt || new Date().toISOString(),
        cloudUrl,
      };
      await onAuthenticated(session, result, false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx(lang, 'Anmeldung fehlgeschlagen. Prüfe deine Internetverbindung.', 'Sign-in failed. Check your internet connection.'),
      );
    } finally {
      setBusy(false);
    }
  };

  if (createdSession) {
    return (
      <div className="auth-welcome-shell">
        <div className="auth-welcome-card">
          <div className="auth-welcome-brand">
            <span className="brand-dots" aria-hidden="true">
              <span className="brand-dot brand-dot--orange" />
              <span className="brand-dot brand-dot--green" />
              <span className="brand-dot brand-dot--blue" />
            </span>
            <div>
              <h1 className="auth-welcome-title">{tx(lang, 'Dein KinoVault-Token', 'Your KinoVault token')}</h1>
              <p className="auth-welcome-sub">
                {createdSession.displayName
                  ? tx(
                      lang,
                      `Willkommen, ${createdSession.displayName}! `,
                      `Welcome, ${createdSession.displayName}! `,
                    )
                  : ''}
                {tx(lang, 'Sichere jetzt deinen persönlichen Zugangsschlüssel.', 'Save your personal access key now.')}
              </p>
            </div>
          </div>

          <div className="auth-token-box">
            <div className="auth-token-label">{tx(lang, 'Dein persönliches User-Token', 'Your personal user token')}</div>
            <code className="auth-token-value">{createdSession.token}</code>
            <div className="auth-token-actions">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(createdSession.token);
                  setCopiedToken(true);
                  setTimeout(() => setCopiedToken(false), 2200);
                }}
              >
                {copiedToken ? <Check size={14} /> : <Copy size={14} />}
                {copiedToken ? tx(lang, 'Kopiert ✓', 'Copied ✓') : tx(lang, 'Token kopieren', 'Copy token')}
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  downloadRecoveryTokenFile(createdSession);
                  setDownloadedFile(true);
                }}
              >
                {downloadedFile ? <Check size={14} /> : <Download size={14} />}
                {downloadedFile ? tx(lang, 'Gespeichert ✓', 'Saved ✓') : tx(lang, 'Recovery-Datei (.txt)', 'Recovery file (.txt)')}
              </button>
            </div>
          </div>

          <div className="auth-warning-note">
            <ShieldAlert size={16} />
            <span>
              {tx(lang, 'KinoVault speichert', 'KinoVault stores')} <strong>{tx(lang, 'keine E-Mail-Adresse', 'no email address')}</strong> {tx(lang, 'und', 'and')}{' '}
              <strong>{tx(lang, 'kein Passwort', 'no password')}</strong>. {tx(lang, 'Dieses Token ist der einzige Schlüssel zu deinen Daten auf anderen Geräten.', 'This token is the only key to your data on other devices.')}
            </span>
          </div>

          {cloudWarning && (
            <div className="auth-error" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span>{cloudWarning}</span>
              <button
                type="button"
                className="btn btn--sm"
                disabled={retryingCloud}
                onClick={() => void handleRetryCloudRegistration()}
                style={{ alignSelf: 'flex-start' }}
              >
                {retryingCloud ? tx(lang, 'Registriere…', 'Registering…') : tx(lang, 'Jetzt in Cloud registrieren', 'Register in the cloud now')}
              </button>
            </div>
          )}

          <button
            type="button"
            className="btn btn--primary auth-submit-btn"
            onClick={() => void onAuthenticated(createdSession, undefined, true)}
          >
            {tx(lang, 'Ich habe mein Token gesichert — App öffnen', 'I have saved my token — open app')} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-welcome-shell">
      <div className="auth-welcome-card">
        <div className="auth-welcome-brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <span className="brand-dots" aria-hidden="true">
              <span className="brand-dot brand-dot--orange" />
              <span className="brand-dot brand-dot--green" />
              <span className="brand-dot brand-dot--blue" />
            </span>
            <div>
              <h1 className="auth-welcome-title">KinoVault</h1>
              <p className="auth-welcome-sub">
                {tx(
                  lang,
                  'Film · Serie · Anime — privat & geräteübergreifend per User-Token',
                  'Movie · Series · Anime — private & cross-device via User Token',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--sm btn--pill"
            onClick={toggleLang}
            aria-label={tx(lang, 'Sprache wechseln (Deutsch / Englisch)', 'Switch language (German / English)')}
            style={{ fontWeight: 700, flexShrink: 0 }}
          >
            {lang === 'en' ? 'EN' : 'DE'}
          </button>
        </div>

        <div className="auth-mode-tabs" role="tablist" aria-label={tx(lang, 'Anmeldeoptionen', 'Sign-in options')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'create'}
            className={`auth-mode-tab ${mode === 'create' ? 'auth-mode-tab--active' : ''}`}
            onClick={() => {
              setMode('create');
              setError(null);
            }}
          >
            <UserPlus size={15} /> {tx(lang, 'Neuen Account erstellen', 'Create new account')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-mode-tab ${mode === 'login' ? 'auth-mode-tab--active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            <LogIn size={15} /> {tx(lang, 'Mit Token anmelden', 'Sign in with token')}
          </button>
        </div>

        {mode === 'create' ? (
          <form className="auth-form" onSubmit={(e) => void handleCreateAccount(e)}>
            <label className="auth-field">
              <span>{tx(lang, 'Anzeigename (optional)', 'Display name (optional)')}</span>
              <input
                type="text"
                className="input"
                maxLength={32}
                placeholder={tx(lang, 'z. B. Leon', 'e.g. Leon')}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoFocus
              />
            </label>
            <p className="auth-hint">
              {tx(lang, 'Kein Passwort, keine E-Mail. KinoVault erstellt ein eindeutiges', 'No password, no email. KinoVault creates a unique')}{' '}
              <code>KV-XXXX-…</code>{tx(lang, '-Token, mit dem deine Watchlist auf Browser, iPhone, Android, macOS & Windows synchron bleibt.', ' token that keeps your watchlist in sync across browser, iPhone, Android, macOS & Windows.')}
            </p>
            {error && <div className="auth-error">{error}</div>}
            <button type="submit" className="btn btn--primary auth-submit-btn" disabled={busy}>
              <Sparkles size={16} />
              {busy ? tx(lang, 'Token wird erstellt…', 'Creating token…') : tx(lang, 'Unique User-Token generieren & starten', 'Generate unique user token & start')}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={(e) => void handleLoginWithToken(e)}>
            <label className="auth-field">
              <span>{tx(lang, 'Dein User-Token', 'Your user token')}</span>
              <div className="auth-input-icon-wrap">
                <KeyRound size={15} className="auth-input-icon" />
                <input
                  type="text"
                  className="input auth-token-input"
                  placeholder="KV-XXXX-XXXX-XXXX-XXXX"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  autoFocus
                  spellCheck={false}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
              </div>
            </label>
            <p className="auth-hint">
              {tx(lang, 'Alle deine gespeicherten Filme, Serien, Anime, Bewertungen und Listen werden sofort aus der Cloud geladen.', 'All your saved movies, series, anime, ratings and lists are loaded from the cloud right away.')}
            </p>
            {error && <div className="auth-error">{error}</div>}
            <button
              type="submit"
              className="btn btn--primary auth-submit-btn"
              disabled={busy || !tokenInput.trim()}
            >
              <LogIn size={16} />
              {busy ? tx(lang, 'Account wird geprüft…', 'Checking account…') : tx(lang, 'Mit Token anmelden', 'Sign in with token')}
            </button>
          </form>
        )}
        <div className="auth-guest-divider">
          <span>{tx(lang, 'oder', 'or')}</span>
        </div>
        <button type="button" className="btn auth-guest-btn" onClick={onGuestMode}>
          <Compass size={16} />
          {tx(lang, 'Erst mal entdecken', 'Explore first')}
          <span className="auth-guest-btn__hint">
            {tx(lang, 'lokal, ohne Account', 'local, no account')}
          </span>
        </button>
      </div>
    </div>
  );
}
