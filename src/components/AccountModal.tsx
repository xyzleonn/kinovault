import { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Shield,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { AppCheckbox } from './AppCheckbox';
import {
  buildPairingUrl,
  DEFAULT_CLOUD_SYNC_URL,
  deleteCloudAccount,
  fetchCloudAccount,
  generateSyncCode,
  isValidUserToken,
  maskUserToken,
  normalizeUserToken,
  rotateCloudAccountToken,
  type CloudAccountCheckResult,
} from '../services/cloudSyncService';
import {
  computeUserId,
  downloadRecoveryTokenFile,
  type UserSession,
} from '../services/accountService';
import type { AppLanguage } from '../types/media';
import { useDialogModal } from '../hooks/useDialogModal';
import { renderQrSvgDataUrl } from '../utils/qrCode';
import { formatGermanDate } from '../utils/formatters';
import { tx } from '../utils/i18n';

interface AccountModalProps {
  isOpen: boolean;
  session: UserSession;
  language?: AppLanguage;
  lastSyncedAt?: string;
  entryCount: number;
  onClose: () => void;
  onUpdateDisplayName: (displayName: string) => void;
  onSyncNow: () => Promise<void>;
  onSwitchAccount: (
    nextSession: UserSession,
    cloudResult: CloudAccountCheckResult,
  ) => Promise<void>;
  onRotateToken: (nextSession: UserSession) => Promise<void>;
  onLogout: (wipeLocalData: boolean) => void;
}

export function AccountModal({
  isOpen,
  session,
  language = 'de',
  lastSyncedAt,
  entryCount,
  onClose,
  onUpdateDisplayName,
  onSyncNow,
  onSwitchAccount,
  onRotateToken,
  onLogout,
}: AccountModalProps) {
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(isOpen, onClose);

  const [nameDraft, setNameDraft] = useState(session.displayName);
  const [nameSaved, setNameSaved] = useState(false);

  const [revealToken, setRevealToken] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [syncBusy, setSyncBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const [switchTokenInput, setSwitchTokenInput] = useState('');
  const [switchBusy, setSwitchBusy] = useState(false);

  const [wipeOnLogout, setWipeOnLogout] = useState(true);
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [dangerBusy, setDangerBusy] = useState(false);

  useEffect(() => {
    setNameDraft(session.displayName);
  }, [session.displayName, isOpen]);

  const effectiveUrl = session.cloudUrl || DEFAULT_CLOUD_SYNC_URL;
  const pairingUrl = buildPairingUrl(effectiveUrl, session.token);

  useEffect(() => {
    if (!isOpen || !showQr || !pairingUrl) {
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
  }, [isOpen, showQr, pairingUrl]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateDisplayName(nameDraft.trim().slice(0, 32));
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  };

  const handleSync = async () => {
    setSyncBusy(true);
    setStatusMsg(null);
    try {
      await onSyncNow();
      setStatusMsg({ text: 'Cloud-Sync abgeschlossen ✓' });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Sync fehlgeschlagen.',
        isError: true,
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSwitchAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeUserToken(switchTokenInput);
    if (!isValidUserToken(normalized)) {
      setStatusMsg({
        text: 'Bitte gib ein gültiges User-Token ein (mind. 12 Zeichen).',
        isError: true,
      });
      return;
    }
    if (normalized === session.token) {
      setStatusMsg({ text: 'Du bist bereits mit diesem Token angemeldet.' });
      return;
    }

    setSwitchBusy(true);
    setStatusMsg(null);
    try {
      const result = await fetchCloudAccount(effectiveUrl, normalized);
      if (!result.exists) {
        setStatusMsg({
          text: 'Kein Cloud-Account mit diesem Token gefunden.',
          isError: true,
        });
        return;
      }
      const nextSession: UserSession = {
        token: normalized,
        userId: result.userId || (await computeUserId(normalized)),
        displayName: result.profile?.displayName?.trim() || '',
        createdAt: result.profile?.createdAt || new Date().toISOString(),
        cloudUrl: effectiveUrl,
      };
      await onSwitchAccount(nextSession, result);
      setSwitchTokenInput('');
      void requestClose();
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Account-Wechsel fehlgeschlagen.',
        isError: true,
      });
    } finally {
      setSwitchBusy(false);
    }
  };

  const handleRotate = async () => {
    setDangerBusy(true);
    setStatusMsg(null);
    try {
      const newToken = generateSyncCode();
      const res = await rotateCloudAccountToken(effectiveUrl, session.token, newToken);
      const nextSession: UserSession = {
        ...session,
        token: newToken,
        userId: res.userId || (await computeUserId(newToken)),
      };
      await onRotateToken(nextSession);
      downloadRecoveryTokenFile(nextSession);
      setRevealToken(true);
      setStatusMsg({
        text: 'Token erfolgreich rotiert & neue Recovery-Datei heruntergeladen ✓',
      });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Token-Rotation fehlgeschlagen.',
        isError: true,
      });
    } finally {
      setDangerBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDangerBusy(true);
    setStatusMsg(null);
    try {
      await deleteCloudAccount(effectiveUrl, session.token);
      onLogout(true);
      void requestClose();
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Cloud-Account konnte nicht gelöscht werden.',
        isError: true,
      });
    } finally {
      setDangerBusy(false);
      setConfirmDeleteStep(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog--narrow account-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1
          id={titleId}
          className="dialog-title"
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}
        >
          <User size={18} />
          {tx(language, 'Dein KinoVault-Account', 'Your KinoVault Account')}
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label={tx(language, 'Schließen', 'Close')}
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
          {/* 1. Profil & Status */}
          <div className="panel-box">
            <div className="account-profile-head">
              <div>
                <h2>{tx(language, 'Profil & Cloud-Status', 'Profile & Cloud Status')}</h2>
                <div className="account-meta-row">
                  <span className="account-id-badge">ID: {session.userId}</span>
                  <span>· {entryCount} {tx(language, 'Titel gespeichert', 'titles saved')}</span>
                  {lastSyncedAt && <span>· Sync: {formatGermanDate(lastSyncedAt)}</span>}
                </div>
              </div>
              <button
                type="button"
                className="btn btn--sm btn--primary"
                disabled={syncBusy}
                onClick={() => void handleSync()}
              >
                <RefreshCw size={13} className={syncBusy ? 'spin' : ''} />
                {syncBusy ? tx(language, 'Synct…', 'Syncing…') : tx(language, 'Jetzt syncen', 'Sync now')}
              </button>
            </div>

            <form className="account-name-form" onSubmit={handleSaveName}>
              <input
                type="text"
                className="input"
                maxLength={32}
                placeholder="Anzeigename festlegen (z. B. Leon)"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
              />
              <button type="submit" className="btn btn--sm">
                {nameSaved ? <Check size={14} /> : null}
                {nameSaved ? 'Gespeichert ✓' : 'Namen speichern'}
              </button>
            </form>
          </div>

          {/* 2. User-Token & Recovery */}
          <div className="panel-box">
            <h2>
              <KeyRound size={15} /> Dein User-Token (Zugangsschlüssel)
            </h2>
            <p className="account-desc">
              Ohne E-Mail &amp; Passwort: Mit diesem Token meldest du dich auf anderen Geräten
              (iPhone, Android, macOS, Windows) an.
            </p>

            <div className="account-token-display">
              <code>{revealToken ? session.token : maskUserToken(session.token)}</code>
              <button
                type="button"
                className="btn btn--icon btn--ghost"
                onClick={() => setRevealToken((v) => !v)}
                aria-label={revealToken ? 'Token verbergen' : 'Token anzeigen'}
                title={revealToken ? 'Token verbergen' : 'Token anzeigen'}
              >
                {revealToken ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.65rem' }}>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(session.token);
                  setCopiedToken(true);
                  setTimeout(() => setCopiedToken(false), 2000);
                }}
              >
                {copiedToken ? <Check size={13} /> : <Copy size={13} />}
                {copiedToken ? 'Token kopiert ✓' : 'Token kopieren'}
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => downloadRecoveryTokenFile(session)}
              >
                <Download size={13} /> Recovery-Datei (.txt)
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setShowQr((v) => !v)}
              >
                <QrCode size={13} /> {showQr ? 'QR-Code ausblenden' : 'QR-Code für Handy'}
              </button>
            </div>

            {showQr && qrDataUrl && (
              <div className="account-qr-panel">
                <div className="qr-card">
                  <img
                    src={qrDataUrl}
                    alt="QR-Code für direkten KinoVault-Login"
                    width={156}
                    height={156}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <p style={{ margin: '0 0 0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Mit dem Handy scannen, um direkt in genau diesen Account einzuloggen.
                  </p>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pairingUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                  >
                    {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                    {copiedLink ? 'Login-Link kopiert ✓' : 'Login-Link kopieren'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Account wechseln / Abmelden */}
          <div className="panel-box">
            <h2>
              <LogIn size={15} /> Account wechseln oder abmelden
            </h2>
            <form className="cloud-manual-pair" onSubmit={(e) => void handleSwitchAccount(e)}>
              <input
                type="text"
                className="input"
                placeholder="Anderes User-Token eingeben (KV-XXXX-...)"
                value={switchTokenInput}
                onChange={(e) => setSwitchTokenInput(e.target.value)}
                spellCheck={false}
                autoCapitalize="characters"
              />
              <button
                type="submit"
                className="btn btn--sm"
                disabled={switchBusy || !switchTokenInput.trim()}
              >
                {switchBusy ? 'Prüfe…' : 'Wechseln'}
              </button>
            </form>

            <div className="account-logout-row">
              <label className="account-checkbox-label">
                <AppCheckbox
                  checked={wipeOnLogout}
                  onChange={(v) => setWipeOnLogout(v)}
                  ariaLabel="Lokale Daten dieses Accounts auf diesem Gerät entfernen"
                />
                Lokale Daten dieses Accounts auf diesem Gerät entfernen
              </label>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  onLogout(wipeOnLogout);
                  void requestClose();
                }}
              >
                <LogOut size={13} /> Abmelden
              </button>
            </div>
          </div>

          {/* 4. Sicherheit / Gefahrenzone */}
          <div className="panel-box">
            <button
              type="button"
              className="account-danger-toggle"
              onClick={() => {
                setShowDangerZone((v) => !v);
                setConfirmDeleteStep(false);
              }}
            >
              <span>
                <Shield size={14} /> Sicherheit &amp; Gefahrenzone
              </span>
              <span>{showDangerZone ? '▲' : '▼'}</span>
            </button>

            {showDangerZone && (
              <div className="account-danger-body">
                <div className="account-danger-item">
                  <div>
                    <strong>User-Token rotieren</strong>
                    <p>
                      Erstellt ein neues Token, überträgt alle Cloud-Daten dorthin und macht das
                      alte Token ungültig.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={dangerBusy}
                    onClick={() => void handleRotate()}
                  >
                    <RefreshCw size={13} /> Token rotieren
                  </button>
                </div>

                <div className="account-danger-item">
                  <div>
                    <strong>Cloud-Account &amp; Daten löschen</strong>
                    <p>
                      Löscht deinen gesamten Cloud-Vault dauerhaft. Kann nicht rückgängig gemacht
                      werden.
                    </p>
                  </div>
                  {!confirmDeleteStep ? (
                    <button
                      type="button"
                      className="btn btn--sm btn--danger"
                      disabled={dangerBusy}
                      onClick={() => setConfirmDeleteStep(true)}
                    >
                      <Trash2 size={13} /> Löschen…
                    </button>
                  ) : (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        disabled={dangerBusy}
                        onClick={() => void handleDeleteAccount()}
                      >
                        <AlertTriangle size={13} /> Endgültig löschen
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setConfirmDeleteStep(false)}
                      >
                        Abbrechen
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {statusMsg && (
            <p
              style={{
                margin: 0,
                fontSize: '0.84rem',
                color: statusMsg.isError ? '#f87171' : 'var(--accent)',
              }}
            >
              {statusMsg.text}
            </p>
          )}
      </div>
    </dialog>
  );
}
