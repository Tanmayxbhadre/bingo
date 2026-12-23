import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { GameProvider } from './context/GameContext.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { PlayfulBackground } from './components/PlayfulBackground.jsx';
import { FloatingReactions } from './components/FloatingReactions.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';

const RoomPage = lazy(() => import('./pages/RoomPage.jsx').then(m=>({default:m.RoomPage})));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage.jsx').then(m=>({default:m.PrivacyPolicyPage})));
const TermsPage = lazy(() => import('./pages/TermsPage.jsx').then(m=>({default:m.TermsPage})));

export default function App() {
  return (
    <ErrorBoundary>
      <GameProvider>
        <PlayfulBackground />
        <FloatingReactions />
        <BrowserRouter>
          <Suspense fallback={<main role="status" className="min-h-[100dvh] grid place-items-center text-white font-bold">Loading…</main>}>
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

