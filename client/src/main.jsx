import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { poki } from './services/pokiService.js';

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

// Failed lazy imports reach the app error boundary. Recovery is explicit:
// automatic reloads can loop when storage is unavailable or a deploy is stale,
// and can interrupt a room that has not reconnected yet.

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

