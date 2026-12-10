import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import { App } from './App';
import { registerPwaServiceWorker } from './services/updateService';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const isDesktopShell = Boolean(
  (window as unknown as { kinovault?: { isDesktop?: boolean } }).kinovault?.isDesktop,
);
const isProd = Boolean(import.meta.env.PROD);

if (!isDesktopShell && isProd) {
  registerPwaServiceWorker(() => {
    window.dispatchEvent(new CustomEvent('kinovault:sw-waiting'));
  });
}
