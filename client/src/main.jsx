import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { poki } from './services/pokiService.js';
import { session } from './services/storage.js';

// Keep rendering independent of a slow/blocked ad CDN. Handle either ordering
// of the async SDK and this module without losing the existing integration.
if (window.PokiSDK) poki.init().catch(() => {});
else document.getElementById('poki-sdk')?.addEventListener('load', () => {
  poki.init().catch(() => {});
}, { once: true });

// Register service worker for PWA offline shell & fast caching
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  const register = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
  const afterLoad = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(register, {timeout:2000});
    else setTimeout(register, 200);
  };
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, {once:true});
}

// A release can retire lazy chunks while an old tab remains open. Recover
// once online, rather than leaving a blank route or repeatedly reloading.
window.addEventListener('vite:preloadError', event => {
  if (!navigator.onLine) return;
  const last = Number(session.getItem('bingo_chunk_retry') || 0);
  if (Date.now() - last < 60000) return;
  event.preventDefault();
  session.setItem('bingo_chunk_retry', String(Date.now()));
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

