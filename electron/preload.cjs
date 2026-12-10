const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('kinovault', {
  platform: process.platform,
  isMac: process.platform === 'darwin',
  isDesktop: true,

  // Desktop State -> macOS Menu Bar Tray & Global Shortcut
  syncDesktopState: (payload) => ipcRenderer.invoke('kinovault:sync-desktop-state', payload),

  // Auto File Backup in ~/Library/Application Support/KinoVault/
  writeAutoBackup: (snapshot) => ipcRenderer.invoke('kinovault:write-auto-backup', snapshot),
  readAutoBackup: () => ipcRenderer.invoke('kinovault:read-auto-backup'),
  getBackupInfo: () => ipcRenderer.invoke('kinovault:get-backup-info'),
  revealBackupInFinder: () => ipcRenderer.invoke('kinovault:reveal-backup'),

  // Native macOS Notifications
  sendNotification: (payload) => ipcRenderer.invoke('kinovault:notify', payload),

  // In-App Updater (macOS GitHub Releases + SHA-256 + 1-Click Replace)
  getAppVersion: () => ipcRenderer.invoke('kinovault:get-app-version'),
  checkForDesktopUpdate: (repo) => ipcRenderer.invoke('kinovault:check-update', repo),
  downloadDesktopUpdate: (payload) => ipcRenderer.invoke('kinovault:download-update', payload),
  cancelDesktopUpdateDownload: () => ipcRenderer.invoke('kinovault:cancel-update-download'),
  installDesktopUpdate: () => ipcRenderer.invoke('kinovault:install-update'),

  // Events from macOS Menu / Tray / Global Shortcut / Notifications -> Renderer
  onOpenSettings: (cb) => subscribe('kinovault:open-settings', cb),
  onOpenRolly: (cb) => subscribe('kinovault:open-rolly', cb),
  onIncrementEpisode: (cb) => subscribe('kinovault:increment-episode', cb),
  onOpenItem: (cb) => subscribe('kinovault:open-item', cb),
  onQuickRoll: (cb) => subscribe('kinovault:quick-roll', cb),
  onCheckForUpdates: (cb) => subscribe('kinovault:check-updates', cb),
  onUpdateProgress: (cb) => subscribe('kinovault:update-progress', cb),
});
