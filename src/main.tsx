import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
// Devanagari menu names and a bundled ₹ glyph (Instrument Sans has neither), loaded only when those characters appear.
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { statusStore } from './ui/store';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Service worker: caches the app shell and assets so the register opens without internet.
// "Offline-ready" is only shown after the precache has finished.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    const updateSW = registerSW({
      immediate: true,
      onOfflineReady: () => statusStore.set({ swState: 'ready' }),
      onNeedRefresh: () => statusStore.set({ needRefresh: true }),
      onRegisteredSW: (_url, reg) => {
        if (reg?.active && navigator.serviceWorker.controller) statusStore.set({ swState: 'ready' });
      },
      onRegisterError: () => statusStore.set({ swState: 'failed' }),
    });
    statusStore.set({ updateSW });
  }).catch(() => statusStore.set({ swState: 'failed' }));
} else {
  statusStore.set({ swState: 'unsupported' });
}
