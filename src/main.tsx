import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusBar, Style } from '@capacitor/status-bar';
import './styles/fonts.css';
import './styles/app.css';
import { App } from './App';
import { registerPwaServiceWorker } from './services/updateService';
import { installNativeFetchBridge, isNativeAndroid, isNativeMobile } from './utils/platform';

installNativeFetchBridge();

if (isNativeAndroid()) {
  document.documentElement.dataset.platform = 'android';
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#090b10' }).catch(() => {});
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
}

// Alter Tab nach einem Deploy: Lazy-Chunk existiert nicht mehr -> einmal neu laden
window.addEventListener('vite:preloadError', () => {
  const key = 'kinovault:chunk-reload-at';
  try {
    if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(key)) < 60_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const isDesktopShell = Boolean(
  (window as unknown as { kinovault?: { isDesktop?: boolean } }).kinovault?.isDesktop,
);
const isProd = Boolean(import.meta.env.PROD);

if (!isDesktopShell && !isNativeMobile() && isProd) {
  registerPwaServiceWorker(() => {
    window.dispatchEvent(new CustomEvent('kinovault:sw-waiting'));
  });
}
