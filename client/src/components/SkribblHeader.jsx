import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Copy, Check, Volume2, VolumeX, LogOut, WifiOff, Pause, Play } from 'lucide-react';
import { useGame, useTurnTime } from '../context/GameContext.jsx';
import { SkribblLogo } from './SkribblLogo.jsx';
import { sounds } from '../services/soundEffects.js';
import { ROOM_STATUS } from '@shared/constants/gameConstants.js';
import './room-controls.css';

export function SkribblHeader() {
  const navigate = useNavigate();
  const { roomState, leaveRoom, isMuted, toggleSound, connected, pauseGame, resumeGame } = useGame();
  const [copyState, setCopyState] = useState('');
  const [pausePending, setPausePending] = useState(false);
  const pauseLock = useRef(false);
  const handlePause = async () => {
    if (pauseLock.current || !connected || !isOnline) return;
    pauseLock.current = true;
    setPausePending(true);
    try { await (roomState?.status === ROOM_STATUS.PAUSED ? resumeGame() : pauseGame()); }
    catch { /* GameContext exposes the server error in the room. */ }
    finally { pauseLock.current = false; setPausePending(false); }
  };
  const copyTimer = useRef(null);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      clearTimeout(copyTimer.current);
    };
  }, []);
  const handleCopy = async () => {
    if (!roomState?.roomCode) return;
    clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(roomState.roomCode);
      sounds.playPop();
      setCopyState('copied');
      copyTimer.current = setTimeout(() => setCopyState(''), 2000);
    } catch { setCopyState('failed'); }
  };
  const handleLeave = () => {
    sounds.playPop();
    leaveRoom();
    navigate('/', { replace: true });
  };
  const isPlaying = roomState?.status === ROOM_STATUS.PLAYING;
  const isPaused = roomState?.status === ROOM_STATUS.PAUSED;
  const disconnected = !isOnline || !connected;
  const canPause = roomState?.isHost && roomState?.isPublic === false && (isPlaying || isPaused);
  const isMyTurn = roomState?.isMyTurn;
  const turnPlayerName = roomState?.turnPlayerName || 'Other player';
  const currentCalled = roomState?.currentCalledNumber;
  return (
    <header className="bingo-room-header">
      <div className="bingo-room-header__inner">
        <div className="bingo-room-header__brand"><SkribblLogo size="small" /></div>
        {roomState && <button type="button" onClick={handleCopy} className="bingo-room-header__code" aria-label={copyState === 'copied' ? 'Room code copied' : `Copy room code ${roomState.roomCode}`} title="Copy room code to invite friends">
          <span className="bingo-room-header__code-label">Room</span>
          <strong>{roomState.roomCode}</strong>
          {copyState === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
        </button>}
        <div className="bingo-room-header__actions">
          <button type="button" onClick={toggleSound} className="bingo-room-header__icon" title={isMuted ? 'Unmute sound' : 'Mute sound'} aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}>
            {isMuted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
          </button>
          <button type="button" onClick={handleLeave} className="bingo-room-header__icon bingo-room-header__leave" title="Leave room" aria-label="Leave room"><LogOut size={19} aria-hidden="true" /><span>Leave</span></button>
        </div>
        <div className={`bingo-room-header__status ${isMyTurn && !disconnected && !isPaused ? 'is-your-turn' : ''}`}>
          {disconnected ? <span role="status"><WifiOff size={15} aria-hidden="true" />{!isOnline ? 'You’re offline. Reconnecting…' : 'Reconnecting to your room…'}</span>
            : roomState?.winner ? <span role="status">🏆 {roomState.winner.name} won!</span>
            : isPaused ? <span role="status">Game paused</span>
            : isPlaying ? <>
              <span className="bingo-room-header__turn">{isMyTurn ? 'Your turn · choose a number' : currentCalled ? `Number ${currentCalled} called` : `${turnPlayerName}’s turn`}</span>
              <span className="bingo-room-header__clock"><Clock size={14} aria-hidden="true" /><TurnClock /></span>
            </> : <span>Invite friends with your room code</span>}
          {canPause && <button type="button" className="bingo-room-header__pause" onClick={handlePause} disabled={pausePending || disconnected} aria-label={isPaused ? 'Resume game' : 'Pause game'} aria-busy={pausePending}>
            {isPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}<span>{pausePending ? 'Wait…' : isPaused ? 'Resume' : 'Pause'}</span>
          </button>}
        </div>
      </div>
      <p className={copyState ? 'bingo-room-header__copy-message' : 'sr-only'} role="status">{copyState === 'copied' ? 'Room code copied. Share it with your friends.' : copyState === 'failed' ? <>Copy unavailable. Select this code to share: <strong>{roomState?.roomCode}</strong></> : ''}</p>
    </header>
  );
}
function TurnClock() {
  const turnTime = useTurnTime();
  return <span className={turnTime <= 10 ? 'is-urgent' : ''} aria-label={`${turnTime} seconds remaining`}>{turnTime}s</span>;
}
