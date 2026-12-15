import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const isAndroidWebView =
  typeof window !== 'undefined' &&
  ('AndroidBridge' in window || navigator.userAgent.includes('; wv)'));

if ('serviceWorker' in navigator) {
  if (isAndroidWebView) {
    window.addEventListener('load', async () => {
      try {
        const hadController = Boolean(navigator.serviceWorker.controller);
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (hadController) {
          window.location.reload();
        }
      } catch {
        // Ignore cleanup errors
      }
    });
  } else if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);

