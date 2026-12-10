import { useState } from 'react';
import {
  ArrowRight,
  Check,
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

interface WelcomeAuthScreenProps {
  onAuthenticated: (
    session: UserSession,
    initialCloudResult?: CloudAccountCheckResult,
  ) => Promise<void> | void;
}

export function WelcomeAuthScreen({ onAuthenticated }: WelcomeAuthScreenProps) {
  const [mode, setMode] = useState<'create' | 'login'>('create');
  const [displayName, setDisplayName] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Recovery confirmation step after creating a new account
  const [createdSession, setCreatedSession] = useState<UserSession | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState(false);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const cleanName = displayName.trim().slice(0, 32);
      const cloudUrl = DEFAULT_CLOUD_SYNC_URL;
      let token = generateSyncCode();
      let userId = await computeUserId(token);

      // Register in Cloudflare KV (retry once if extreme collision occurs, allow offline fallback)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await registerCloudAccount(cloudUrl, token, {
            displayName: cleanName || undefined,
          });
          userId = res.userId || userId;
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('bereits vergeben') && attempt === 0) {
            token = generateSyncCode();
            userId = await computeUserId(token);
            continue;
          }
          // Offline or temporary network issue: still let user create local session, will sync once online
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
      setCreatedSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoginWithToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizeUserToken(tokenInput);
    if (!isValidUserToken(normalized)) {
      setError('Bitte gib ein gültiges User-Token ein (z. B. KV-XXXX-XXXX-XXXX-XXXX).');
      return;
    }

    setBusy(true);
    try {
      const cloudUrl = DEFAULT_CLOUD_SYNC_URL;
      const result = await fetchCloudAccount(cloudUrl, normalized);
      if (!result.exists) {
        setError(
          'Kein Account mit diesem Token gefunden. Prüfe die Schreibweise oder erstelle einen neuen Account.',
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
      await onAuthenticated(session, result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Anmeldung fehlgeschlagen. Prüfe deine Internetverbindung.',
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
              <h1 className="auth-welcome-title">Dein KinoVault-Token</h1>
              <p className="auth-welcome-sub">
                {createdSession.displayName
                  ? `Willkommen, ${createdSession.displayName}! `
                  : ''}
                Sichere jetzt deinen persönlichen Zugangsschlüssel.
              </p>
            </div>
          </div>

          <div className="auth-token-box">
            <div className="auth-token-label">Dein persönliches User-Token</div>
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
                {copiedToken ? 'Kopiert ✓' : 'Token kopieren'}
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
                {downloadedFile ? 'Gespeichert ✓' : 'Recovery-Datei (.txt)'}
              </button>
            </div>
          </div>

          <div className="auth-warning-note">
            <ShieldAlert size={16} />
            <span>
              KinoVault speichert <strong>keine E-Mail-Adresse</strong> und{' '}
              <strong>kein Passwort</strong>. Dieses Token ist der einzige Schlüssel zu deinen
              Daten auf anderen Geräten.
            </span>
          </div>

          <button
            type="button"
            className="btn btn--primary auth-submit-btn"
            onClick={() => void onAuthenticated(createdSession)}
          >
            Ich habe mein Token gesichert — App öffnen <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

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
            <h1 className="auth-welcome-title">KinoVault</h1>
            <p className="auth-welcome-sub">
              Film · Serie · Anime — privat &amp; geräteübergreifend per User-Token
            </p>
          </div>
        </div>

        <div className="auth-mode-tabs" role="tablist" aria-label="Anmeldeoptionen">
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
            <UserPlus size={15} /> Neuen Account erstellen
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
            <LogIn size={15} /> Mit Token anmelden
          </button>
        </div>

        {mode === 'create' ? (
          <form className="auth-form" onSubmit={(e) => void handleCreateAccount(e)}>
            <label className="auth-field">
              <span>Anzeigename (optional)</span>
              <input
                type="text"
                className="input"
                maxLength={32}
                placeholder="z. B. Leon"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoFocus
              />
            </label>
            <p className="auth-hint">
              Kein Passwort, keine E-Mail. KinoVault erstellt ein eindeutiges{' '}
              <code>KV-XXXX-…</code>-Token, mit dem deine Watchlist auf Browser, iPhone, Android,
              macOS &amp; Windows synchron bleibt.
            </p>
            {error && <div className="auth-error">{error}</div>}
            <button type="submit" className="btn btn--primary auth-submit-btn" disabled={busy}>
              <Sparkles size={16} />
              {busy ? 'Token wird erstellt…' : 'Unique User-Token generieren & starten'}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={(e) => void handleLoginWithToken(e)}>
            <label className="auth-field">
              <span>Dein User-Token</span>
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
              Alle deine gespeicherten Filme, Serien, Anime, Bewertungen und Listen werden sofort
              aus der Cloud geladen.
            </p>
            {error && <div className="auth-error">{error}</div>}
            <button
              type="submit"
              className="btn btn--primary auth-submit-btn"
              disabled={busy || !tokenInput.trim()}
            >
              <LogIn size={16} />
              {busy ? 'Account wird geprüft…' : 'Mit Token anmelden'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
