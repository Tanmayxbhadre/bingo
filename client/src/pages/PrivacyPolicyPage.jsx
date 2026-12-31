import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { SkribblLogo } from '../components/SkribblLogo.jsx';

export function PrivacyPolicyPage() {
  const navigate = useNavigate();

  return (
    <main className="min-h-[100dvh] py-8 px-4 flex flex-col items-center justify-center relative z-10">
      <div className="max-w-2xl w-full bg-white/95 rounded-[32px] border-4 border-[#0b2c4d] shadow-[0_10px_0_#072847] p-4 sm:p-8 text-[#072847] space-y-5 animate-pop">
        <div className="flex items-center justify-between border-b-2 border-slate-200 pb-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to Game (Bingo.io home)"
            className="skribbl-btn-blue px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Game</span>
          </button>
          <SkribblLogo size="small" tone="dark" />
        </div>

        <div className="flex items-center space-x-2 text-emerald-600">
          <ShieldCheck className="w-6 h-6" />
          <h1 className="text-2xl sm:text-3xl font-black text-[#072847]">Privacy Policy</h1>
        </div>

        <div className="text-sm text-slate-700 space-y-3 leading-relaxed">
          <p>
            Welcome to <strong>Bingo.io</strong>. Your privacy is important to us. This policy outlines how we handle player information when you enjoy our game.
          </p>

          <h2 className="text-base font-black text-[#072847] pt-2">1. Information We Collect</h2>
          <p>
            Bingo.io does not require an account, email address or real name. The game server uses your chosen nickname, avatar, room membership, temporary player ID and private reconnect key to run matches. Your nickname, avatar, scores and chat messages are visible to players in the same room. Do not enter personal or sensitive information in your nickname or chat.
          </p>

          <h2 className="text-base font-black text-[#072847] pt-2">2. Local Storage</h2>
          <p>
            Your browser stores your nickname, character, color, mute preference and career game statistics locally. The current room’s private reconnect key is stored in your tab’s session storage. A service worker caches game files for faster loading. Clearing browser site data removes locally saved preferences and statistics.
          </p>

          <h2 className="text-base font-black text-[#072847] pt-2">3. Data Sharing & Third Parties</h2>
          <p>
            The game uses a real-time connection to the game server to synchronize matches. When available, the Poki SDK provides game lifecycle and advertising features. Poki and its advertising partners may use cookies or similar technologies according to their own <a href="https://poki.com/en/c/privacy-statement" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-800 underline">privacy statement</a>. The game also loads a web font from Google Fonts.
          </p>

          <h2 className="text-base font-black text-[#072847] pt-2">4. Contact Us</h2>
          <p>
            For questions about the game, contact us via the <a href="https://github.com/Tanmayxbhadre/bingo/issues" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-800 underline">Bingo GitHub repository</a>. Please do not post private information in a public issue.
          </p>

          <p className="text-[11px] text-slate-600 pt-3">
            Last updated: December 23, 2026
          </p>
        </div>
      </div>
    </main>
  );
}

