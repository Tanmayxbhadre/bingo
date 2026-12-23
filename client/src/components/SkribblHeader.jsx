import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Copy, Check, Volume2, VolumeX, LogOut, Crown, Pause, Play, WifiOff } from 'lucide-react';
import { useGame, useTurnTime } from '../context/GameContext.jsx';
import { SkribblLogo } from './SkribblLogo.jsx';
import { sounds } from '../services/soundEffects.js';
import { ROOM_STATUS } from '@shared/constants/gameConstants.js';

export function SkribblHeader() {
  const navigate = useNavigate();
  const {
    roomState,
    leaveRoom,
    isMuted,
    toggleSound,
    pauseGame,
    resumeGame,
  } = useGame();

  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleCopy = async () => {
    if (!roomState?.roomCode) return;
    try {
      await navigator.clipboard.writeText(roomState.roomCode);
      sounds.playPop();
      setCopyFailed(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const handleLeave = () => {
    sounds.playPop();
    leaveRoom();
    navigate('/', { replace: true });
  };

  const isPlaying = roomState?.status === ROOM_STATUS.PLAYING;
  const isPaused = roomState?.status === ROOM_STATUS.PAUSED;
  const isMyTurn = roomState?.isMyTurn;
  const turnPlayerName = roomState?.turnPlayerName || 'Opponent';
  const currentCalled = roomState?.currentCalledNumber;

  return (
    <header className="w-full bg-gradient-to-r from-[#005fb8] via-[#0284c7] to-[#005fb8] border-b-3 sm:border-b-4 border-[#072b4d] px-2 sm:px-4 py-1.5 sm:py-2 text-white shadow-[0_4px_12px_rgba(7,43,77,0.35)] select-none">
      <div className="max-w-7xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-3">
        {/* Left: Logo & Room Code */}
        <div className="flex items-center space-x-1.5 sm:space-x-2.5 flex-shrink-0">
          <SkribblLogo size="small" />

          {roomState && (
            <button
              onClick={handleCopy}
              className="flex items-center space-x-1 min-h-11 bg-[#075985] hover:bg-white/30 border-2 border-white/40 px-2 py-0.5 rounded-xl text-xs font-bold transition-all active:scale-95 shadow-sm cursor-pointer"
              aria-label={copied ? "Room code copied" : `Copy room code ${roomState.roomCode}`} title="Copy Room Code"
            >
              <span className="text-white/80 hidden sm:inline">Room:</span>
              <span className="font-mono text-yellow-300 font-black">#{roomState.roomCode}</span>
              {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3 text-white/80" />}
            </button>
          )}

          {!isOnline && (
            <div className="flex items-center space-x-1 bg-amber-500 text-yellow-950 px-1.5 py-0.5 rounded-lg text-[10px] font-black animate-pulse border border-amber-600">
              <WifiOff className="w-3 h-3" />
              <span>Offline</span>
            </div>
          )}
        </div>

        {/* Center: Live Matchmaking / Turn Status HUD */}
        {isPlaying && Boolean(roomState?.turnPlayerSessionToken) && (
          <div className="order-3 sm:order-none w-full sm:w-auto justify-center flex items-center space-x-1.5 sm:space-x-2">
            {/* Clock Timer */}
            <div className="flex items-center space-x-1 bg-white text-[#072847] border-2 border-[#072847] px-2 sm:px-3 py-0.5 sm:py-1 rounded-xl font-black text-xs sm:text-sm shadow-sm">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#ea580c]" />
              <TurnClock />
            </div>

            {/* Turn Status Badge */}
            <div
              className={`px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-xl border-2 text-[11px] sm:text-xs font-black text-center shadow-sm flex items-center space-x-1 ${
                isMyTurn
                  ? 'bg-gradient-to-r from-emerald-700 to-green-800 text-white border-emerald-700 animate-pulse'
                  : currentCalled
                  ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white border-rose-700 animate-pulse'
                  : 'bg-white/20 text-white border-white/40'
              }`}
            >
              {isMyTurn ? (
                <>
                  <span>⚡</span>
                  <span>YOUR TURN</span>
                </>
              ) : currentCalled ? (
                <>
                  <span>📢</span>
                  <span>CALLED [{currentCalled}]</span>
                </>
              ) : (
                <>
                  <span>⏳</span>
                  <span className="truncate max-w-[80px] sm:max-w-none">{turnPlayerName}</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Winner Announcement Badge */}
        {roomState?.winner && (
          <div className="order-3 sm:order-none mx-auto flex items-center space-x-1 bg-yellow-400 text-yellow-950 border-2 border-yellow-600 px-2.5 py-0.5 rounded-xl font-black text-xs shadow-sm animate-bounce">
            <span>🏆</span>
            <span className="truncate max-w-[120px]">{roomState.winner.name} Won!</span>
          </div>
        )}

        {/* Right: Sound & Leave Action Buttons */}
        <div className="order-2 sm:order-none ml-auto sm:ml-0 flex items-center space-x-1 sm:space-x-2 flex-shrink-0">
          <button
            onClick={toggleSound}
            className="min-h-11 min-w-11 grid place-items-center p-1.5 sm:p-2 bg-white/20 hover:bg-white/30 rounded-xl text-white transition-all border border-white/30 cursor-pointer shadow-sm active:scale-95"
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />}
          </button>
          <button
            onClick={handleLeave}
            className="min-h-11 min-w-11 justify-center flex items-center space-x-1 bg-rose-700 hover:bg-rose-800 text-white px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl font-black text-xs border-2 border-rose-700 shadow-sm transition-all active:scale-95 cursor-pointer"
            title="Leave Room"
            aria-label="Leave Room"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>
      {copyFailed && <p role="status" className="text-center text-xs pt-2">Copy unavailable. Use room code <strong className="select-text">{roomState?.roomCode}</strong> to join.</p>}
    </header>
  );
}


function TurnClock() {
  const turnTime = useTurnTime();
  return <span className={turnTime <= 10 ? 'text-rose-700 font-extrabold' : ''}>{turnTime}s</span>;
}
