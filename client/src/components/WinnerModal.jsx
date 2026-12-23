import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, Eye, Award, Frown, Sparkles, Share2, Flame } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { CharacterAvatar } from './CharacterAvatar.jsx';
import { useDialog } from './useDialog.js';
import { sounds } from '../services/soundEffects.js';
import { poki } from '../services/pokiService.js';

export function WinnerModal({ winner }) {
  const navigate = useNavigate();
  const { roomState, playAgain, leaveRoom, sessionToken, stats } = useGame();
  const [minimized, setMinimized] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const restartingRef = useRef(false);
  const minimizedButtonRef = useRef(null);
  useDialog(!minimized, () => setMinimized(true), "winner-dialog");

  useEffect(() => {
    if (minimized) minimizedButtonRef.current?.focus({preventScroll:true});
  }, [minimized]);

  const isMe = winner?.sessionToken === sessionToken;
  const myLines = roomState?.myCompletedCount || 0;
  const numbersCalledCount = roomState?.calledNumbers?.length || 0;

  const handleShare = async () => {
    sounds.playPop();
    setActionError('');
    const shareText = isMe
      ? `🏆 I won the match in Bingo.io with 5 completed lines! Can you beat me? Play now: ${window.location.origin}`
      : `🎮 Playing Bingo.io live multiplayer with friends! Join the fun: ${window.location.origin}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Bingo.io - Multiplayer Bingo',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch (err) { if (err?.name === 'AbortError') return; }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch (err) { setActionError('Could not share the result. You can copy the website address from your browser.'); }
  };

  useEffect(() => {
    if (roomState?.isSpectator) return;
    let frameId;
    if (isMe) {
      // Celebratory fanfare & confetti ONLY for the winner!
      sounds.playWin();

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const duration = 2 * 1000;
      const end = Date.now() + duration;

      const frame = () => {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 60,
          origin: { x: 0, y: 0.7 },
          colors: ['#0084ff', '#ff4500', '#ffb703', '#55b338', '#ff8c00'],
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 60,
          origin: { x: 1, y: 0.7 },
          colors: ['#0084ff', '#ff4500', '#ffb703', '#55b338', '#ff8c00'],
        });

        if (Date.now() < end) {
          frameId = requestAnimationFrame(frame);
        }
      };
      frame();
    } else {
      // Defeat sound for runner up (NO confetti)
      sounds.playDefeat();
    }
    return () => { if (frameId) cancelAnimationFrame(frameId); };
  }, [isMe, roomState?.isSpectator]);

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 animate-pop">
        <button
          ref={minimizedButtonRef}
          onClick={() => setMinimized(false)}
          className={`px-4 py-2.5 rounded-2xl flex items-center space-x-2 text-sm shadow-xl font-black text-white border-3 border-[#0b2c4d] cursor-pointer ${
            isMe ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-slate-700 hover:bg-slate-800'
          }`}
        >
          {isMe ? <Trophy className="w-5 h-5 text-yellow-300" /> : <Award className="w-5 h-5 text-slate-300" />}
          <span>{isMe ? 'Show Victory Screen 🏆' : `Winner: ${winner?.name}`}</span>
        </button>
      </div>
    );
  }

  return (
    <div id="winner-dialog" role="dialog" aria-modal="true" aria-label="Round result" tabIndex={-1} className="game-dialog fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-pop select-none">
      <div
        className={`relative border-4 border-[#0b2c4d] p-6 sm:p-7 rounded-[32px] max-w-sm w-full text-center shadow-[0_12px_0_#072847,0_25px_40px_rgba(0,0,0,0.35)] transition-all ${
          isMe
            ? 'bg-gradient-to-b from-white via-white to-emerald-50/50'
            : 'bg-gradient-to-b from-white via-white to-rose-50/50'
        }`}
      >
        {/* Top Floating Badge */}
        {isMe ? (
          <div className="mx-auto w-fit bg-yellow-400 text-yellow-950 p-2 rounded-full border-4 border-[#0b2c4d] shadow-lg animate-bounce">
            <Trophy className="w-6 h-6 fill-yellow-950" />
          </div>
        ) : (
          <div className="mx-auto w-fit bg-rose-200 text-rose-800 p-2 rounded-full border-4 border-[#0b2c4d] shadow-lg">
            <Frown className="w-6 h-6 text-rose-700 stroke-[2.5]" />
          </div>
        )}

        {/* Status Ribbon & Giant Clear Announcement */}
        <div className="mt-2 mb-2">
          {isMe ? (
            <>
              <span className="inline-block bg-emerald-700 text-white font-black text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider border-2 border-emerald-700 shadow-sm">
                🎉 VICTORY!
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-emerald-700 tracking-tight mt-1 drop-shadow-[0_2px_0_#1b4d1b]">
                YOU WON!
              </h2>
              <p className="text-xs font-bold text-slate-600 mt-1">
                ⭐ You completed 5 lines and got BINGO first! ⭐
              </p>
            </>
          ) : (
            <>
              <span className="inline-block bg-rose-700 text-white font-black text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider border-2 border-rose-700 shadow-sm">
                {roomState?.isSpectator ? "ROUND COMPLETE" : "GOOD GAME"}
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-rose-600 tracking-tight mt-1 drop-shadow-[0_2px_0_#9f1239]">
                {roomState?.isSpectator ? "ROUND OVER!" : "NICE TRY!"}
              </h2>
              <p className="text-xs font-bold text-slate-600 mt-1">
                <span className="font-black text-[#0369a1]">{winner?.name}</span> completed 5 lines first!
              </p>
            </>
          )}
        </div>

        {/* Winner Spotlight Card */}
        <div
          className={`rounded-2xl p-3.5 my-3 border-3 flex flex-col items-center shadow-inner ${
            isMe ? 'bg-amber-50 border-amber-300' : 'bg-slate-100 border-slate-300'
          }`}
        >
          <div className="relative mb-1">
            <CharacterAvatar id={winner?.avatar} color={winner?.color || '#55b338'} size={68} />
            <span className="absolute -top-3 -right-2 text-2xl select-none animate-bounce">
              👑
            </span>
          </div>

          <div className="text-xl font-black text-[#0b2c4d] flex items-center space-x-1.5">
            <span>{winner?.name || 'Winner'}</span>
            {isMe && (
              <span className="text-[10px] bg-emerald-700 text-white font-black px-2 py-0.5 rounded-md">
                YOU
              </span>
            )}
          </div>

          {/* Unmistakable Score Comparison */}
          {!isMe && !roomState?.isSpectator ? (
            <div className="grid grid-cols-2 gap-2 w-full mt-2.5 pt-2 border-t border-slate-200 text-xs">
              <div className="bg-white p-1.5 rounded-xl border border-slate-200">
                <span className="text-[9px] uppercase font-black text-slate-600 block">Your Lines</span>
                <span className="font-black text-rose-600 text-sm">{myLines} / 5</span>
              </div>
              <div className="bg-emerald-50 p-1.5 rounded-xl border border-emerald-300">
                <span className="text-[9px] uppercase font-black text-emerald-700 block">Winner</span>
                <span className="font-black text-emerald-700 text-sm">5 / 5 🏆</span>
              </div>
            </div>
          ) : (
            <div className="text-xs font-black text-emerald-700 mt-1 flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
              <span>5 Lines Completed!</span>
            </div>
          )}
        </div>

        {/* Summary Stats Strip */}
        <div className="grid grid-cols-2 gap-2 my-2 text-xs font-black">
          <div className="bg-slate-50 p-2 rounded-xl border-2 border-slate-200">
            <span className="text-slate-600 block text-[9px] uppercase">Numbers Called</span>
            <span className="text-sm text-[#0b2c4d]">{numbersCalledCount} / 25</span>
          </div>
          <div className="bg-slate-50 p-2 rounded-xl border-2 border-slate-200">
            <span className="text-slate-600 block text-[9px] uppercase">Result</span>
            <span className={`text-sm ${isMe ? 'text-emerald-700' : 'text-slate-600'}`}>
              {roomState?.isSpectator ? 'Spectator' : isMe ? 'Champion 🏆' : 'Round complete'}
            </span>
          </div>
        </div>

        {/* Win Streak & Career Stats Notification */}
        {stats && !roomState?.isSpectator && (
          <div className="bg-gradient-to-r from-orange-100 via-amber-50 to-orange-100 rounded-xl p-2 border-2 border-orange-300 text-yellow-950 flex items-center justify-between px-3 text-xs font-black my-1">
            <div className="flex items-center space-x-1.5">
              <Flame className={`w-4 h-4 ${isMe && stats.winStreak > 0 ? 'fill-orange-500 text-orange-500 animate-bounce' : 'text-slate-600'}`} />
              <span>{isMe ? `🔥 ${stats.winStreak} Win Streak!` : `Best Streak: ${stats.bestStreak}`}</span>
            </div>
            <div className="text-[11px] font-black text-slate-700 bg-white/80 px-2 py-0.5 rounded-lg border border-orange-200">
              {stats.wins} Career Wins 🏆
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex flex-col gap-2 mt-3.5">
          {actionError && <p role="alert" className="text-sm text-red-800 bg-red-50 p-2 rounded-xl">{actionError}</p>}
          {/* Share Victory / Result Button */}
          <button
            type="button"
            onClick={handleShare}
            className="w-full bg-[#0369a1] hover:bg-[#075985] text-white py-2.5 rounded-xl text-xs font-black flex items-center justify-center space-x-1.5 cursor-pointer shadow-[0_2.5px_0_#072b4d] active:translate-y-0.5 transition-all"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{copiedShare ? 'Copied Link to Clipboard! 📋' : 'Share Result with Friends 🚀'}</span>
          </button>

          {roomState?.isHost ? (
            <button
              disabled={restarting}
              onClick={async () => {
                if (restartingRef.current) return;
                restartingRef.current = true;
                setRestarting(true);
                setActionError('');
                try {
                  sounds.playPop();
                  await poki.commercialBreak();
                  await playAgain();
                } catch {
                  setActionError('Could not start the next round. Check your connection and try again.');
                } finally {
                  restartingRef.current = false;
                  setRestarting(false);
                }
              }}
              className="w-full skribbl-btn-green py-3 rounded-2xl text-base font-black flex items-center justify-center space-x-2 cursor-pointer shadow-md"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{restarting ? 'Starting next round…' : 'Play Again!'}</span>
            </button>
          ) : (
            <div className="text-xs text-slate-600 font-bold italic py-1 bg-slate-100 rounded-xl border border-slate-200">
              ⏳ Waiting for room host to start next round...
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setMinimized(true)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold min-h-11 py-2 rounded-xl text-xs border-2 border-slate-300 flex items-center justify-center space-x-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Board</span>
            </button>

            <button
              onClick={() => {
                sounds.playPop();
                leaveRoom();
                navigate('/', { replace: true });
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold min-h-11 py-2 rounded-xl text-xs border-2 border-slate-300 flex items-center justify-center space-x-1 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
