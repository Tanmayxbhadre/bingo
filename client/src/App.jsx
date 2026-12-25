import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { GameProvider } from './context/GameContext.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { PlayfulBackground } from './components/PlayfulBackground.jsx';
import { FloatingReactions } from './components/FloatingReactions.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';

const RoomPage = lazy(() => import('./pages/RoomPage.jsx').then(m=>({default:m.RoomPage})));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage.jsx').then(m=>({default:m.PrivacyPolicyPage})));
const TermsPage = lazy(() => import('./pages/TermsPage.jsx').then(m=>({default:m.TermsPage})));

function RouteLoading() {
  const [slow, setSlow] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 6000);
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return (
    <main className="min-h-[100dvh] grid place-items-center p-5">
      <section className="w-full max-w-sm rounded-3xl bg-white p-6 text-[#0b2c4d] shadow-lg text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-sky-700">TryBingo</p>
        <h1 className="mt-2 text-2xl font-bold">Opening your page</h1>
        <p role="status" aria-live="polite" className="mt-3 text-sm text-slate-600">
          {!online ? 'You’re offline. Check your connection, then reload to try again.' : slow ? 'This is taking longer than usual. You can wait a moment or reload.' : 'Getting everything ready…'}
        </p>
        {(slow || !online) && (
          <div className="mt-5 flex flex-col gap-3">
            <button type="button" onClick={() => window.location.reload()} className="min-h-12 rounded-xl bg-[#0b2c4d] px-4 font-bold text-white">Reload page</button>
            <a href="/" className="min-h-12 flex items-center justify-center rounded-xl border border-slate-300 font-bold">Back to home</a>
          </div>
        )}
      </section>
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameProvider>
        <PlayfulBackground />
        <FloatingReactions />
        <BrowserRouter>
          <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/room/:roomCode" element={<RoomPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </GameProvider>
    </ErrorBoundary>
  );
}

