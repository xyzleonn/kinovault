import { useId } from 'react';
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { CHANGELOG, GITHUB_REPO, GITHUB_RELEASES_URL, type ReleaseHighlight } from '../data/changelog';
import { useDialogModal } from '../hooks/useDialogModal';
import type { UpdaterStatus } from '../hooks/useAppUpdater';
import type { AvailableUpdateInfo } from '../services/updateService';
import { formatGermanDate } from '../utils/formatters';

interface UpdateModalProps {
  mode: 'update' | 'changelog' | null;
  appVersion: string;
  isDesktop: boolean;
  isAndroid?: boolean;
  desktopPlatform?: 'darwin' | 'win32' | 'other';
  status: UpdaterStatus;
  updateInfo: AvailableUpdateInfo | null;
  progress: { percent: number; receivedBytes: number; totalBytes: number } | null;
  sha256Verified: boolean;
  errorMessage: string | null;
  lastCheckedAt: string | null;
  onClose: () => void;
  onCheckNow: () => void;
  onDownloadDesktop: () => void;
  onCancelDownload: () => void;
  onInstallNow: () => void;
  onSkipVersion: (version: string) => void;
}

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function HighlightBadge({ type }: { type: ReleaseHighlight['type'] }) {
  if (type === 'feature') {
    return (
      <span className="changelog-badge changelog-badge--feature">
        <Sparkles size={11} /> Neu
      </span>
    );
  }
  if (type === 'fix') {
    return (
      <span className="changelog-badge changelog-badge--fix">
        <Bug size={11} /> Bugfix
      </span>
    );
  }
  return (
    <span className="changelog-badge changelog-badge--improvement">
      <Zap size={11} /> Optimiert
    </span>
  );
}

export function UpdateModal({
  mode,
  appVersion,
  isDesktop,
  isAndroid = false,
  desktopPlatform = 'darwin',
  status,
  updateInfo,
  progress,
  sha256Verified,
  errorMessage,
  lastCheckedAt,
  onClose,
  onCheckNow,
  onDownloadDesktop,
  onCancelDownload,
  onInstallNow,
  onSkipVersion,
}: UpdateModalProps) {
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(Boolean(mode), onClose);

  const isUpdateView = mode === 'update' && Boolean(updateInfo);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="update-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          <Sparkles size={18} color="var(--accent)" />
          {isUpdateView ? 'KinoVault Update verfügbar' : 'Was ist neu & Versionsverlauf'}
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label="Update-Dialog schließen"
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body update-modal__body">
        {isUpdateView && updateInfo ? (
          <>
            <div className="panel-box update-version-hero">
              <div className="update-version-row">
                <span className="update-ver-pill">v{appVersion}</span>
                <ArrowRight size={15} color="var(--text-muted)" />
                <span className="update-ver-pill update-ver-pill--new">
                  v{updateInfo.latestVersion}
                  {updateInfo.isBuildOnlyUpdate ? ' (Neuer Build)' : ''}
                </span>
                <span className="update-platform-tag">
                  {isDesktop
                    ? desktopPlatform === 'win32'
                      ? 'Windows App'
                      : 'macOS App'
                    : isAndroid
                      ? 'Android App'
                      : 'Mobile & Web PWA'}
                </span>
              </div>
              <h2 style={{ margin: '0.6rem 0 0.25rem', fontSize: '1.05rem' }}>{updateInfo.title}</h2>
              {updateInfo.releasedAt && (
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Veröffentlicht: {formatGermanDate(updateInfo.releasedAt)} · Quelle: {GITHUB_REPO}
                </p>
              )}
              {updateInfo.summary && (
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  {updateInfo.summary}
                </p>
              )}
            </div>

            {/* Grouped / Categorized Highlights */}
            <div className="panel-box">
              <h2>Änderungen in diesem Update</h2>
              <ul className="changelog-list">
                {updateInfo.highlights.map((item, idx) => (
                  <li key={`${item.type}-${idx}`} className="changelog-item">
                    <HighlightBadge type={item.type} />
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Desktop Download Progress / Verification */}
            {isDesktop && status === 'downloading' && progress && (
              <div className="panel-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.45rem' }}>
                  <span>Lade {updateInfo.assetName || 'Update-Paket'}…</span>
                  <strong>
                    {progress.percent}%
                    {progress.totalBytes > 0
                      ? ` (${formatBytesMb(progress.receivedBytes)} / ${formatBytesMb(progress.totalBytes)})`
                      : ''}
                  </strong>
                </div>
                <div className="update-progress-track">
                  <div className="update-progress-fill" style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
            )}

            {isDesktop && status === 'ready_to_install' && (
              <div className="alert alert--success">
                <ShieldCheck size={16} />
                <span>
                  Download abgeschlossen{sha256Verified ? ' & SHA-256 verifiziert' : ''}. Watchlist-Backup wird vor dem Neustart automatisch gesichert.
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="alert alert--error">{errorMessage}</div>
            )}

            {isAndroid && !isDesktop && (
              <div className="panel-box" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Nach dem Download im Browser einmal auf die <strong>.apk</strong>-Datei tippen, um KinoVault
                direkt zu aktualisieren (deine Watchlist &amp; Einstellungen bleiben erhalten).
              </div>
            )}

            {/* Actions */}
            <div className="update-modal-actions">
              {!isDesktop && isAndroid ? (
                <a
                  href={updateInfo.assetUrl || updateInfo.releaseUrl || GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--primary"
                >
                  <Download size={15} />
                  APK herunterladen
                  {updateInfo.assetSize ? ` (${formatBytesMb(updateInfo.assetSize)})` : ''}
                </a>
              ) : !isDesktop ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={status === 'installing'}
                  onClick={() => void onInstallNow()}
                >
                  {status === 'installing' ? (
                    <>
                      <Loader2 size={15} className="spin-icon" /> Aktualisiere PWA…
                    </>
                  ) : (
                    <>
                      <RefreshCw size={15} /> Jetzt aktualisieren &amp; neu laden
                    </>
                  )}
                </button>
              ) : status === 'downloading' ? (
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => void onCancelDownload()}
                >
                  Download abbrechen
                </button>
              ) : status === 'ready_to_install' ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={status !== 'ready_to_install'}
                  onClick={() => void onInstallNow()}
                >
                  <RefreshCw size={15} /> Jetzt neu starten &amp; installieren
                </button>
              ) : updateInfo.assetUrl ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={status === 'installing'}
                  onClick={() => void onDownloadDesktop()}
                >
                  <Download size={15} />
                  Herunterladen &amp; installieren
                  {updateInfo.assetSize ? ` (${formatBytesMb(updateInfo.assetSize)})` : ''}
                </button>
              ) : (
                <a
                  href={updateInfo.releaseUrl || GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--primary"
                >
                  <ExternalLink size={15} /> Auf GitHub herunterladen
                </a>
              )}

              <button
                type="button"
                className="btn"
                onClick={() => void requestClose()}
              >
                Später
              </button>

              {!updateInfo.isBuildOnlyUpdate && (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    onSkipVersion(updateInfo.latestVersion);
                    void requestClose();
                  }}
                >
                  Version überspringen
                </button>
              )}

              <a
                href={updateInfo.releaseUrl || GITHUB_RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="btn btn--ghost"
              >
                <ExternalLink size={14} /> GitHub Release
              </a>
            </div>
          </>
        ) : (
          <>
            {/* Changelog & Manual Update Check Status */}
            <div className="panel-box">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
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
                    {status === 'up_to_date' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', color: 'var(--accent)' }}>
                        <CheckCircle2 size={14} /> Aktuellste Version
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Quelle: {GITHUB_REPO}
                    {lastCheckedAt
                      ? ` · Geprüft: ${new Date(lastCheckedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  disabled={status === 'checking'}
                  onClick={onCheckNow}
                >
                  {status === 'checking' ? (
                    <>
                      <Loader2 size={14} className="spin-icon" /> Prüfe…
                    </>
                  ) : (
                    <>
                      <RefreshCw size={14} /> Nach Updates suchen
                    </>
                  )}
                </button>
              </div>
              {errorMessage && (
                <div className="alert alert--error" style={{ marginTop: '0.65rem' }}>
                  {errorMessage}
                </div>
              )}
            </div>

            {CHANGELOG.map((rel) => (
              <div key={rel.version} className="panel-box">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.55rem' }}>
                  <h2 style={{ margin: 0 }}>{rel.title}</h2>
                  <span className="update-ver-pill">
                    v{rel.version} · {formatGermanDate(rel.date)}
                  </span>
                </div>
                {rel.summary && (
                  <p style={{ margin: '0 0 0.7rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {rel.summary}
                  </p>
                )}
                <ul className="changelog-list">
                  {rel.highlights.map((item, idx) => (
                    <li key={`${rel.version}-${idx}`} className="changelog-item">
                      <HighlightBadge type={item.type} />
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </div>
    </dialog>
  );
}
