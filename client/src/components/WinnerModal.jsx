import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy, RotateCcw, Home, Eye, Award, Share2 } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { CharacterAvatar } from './CharacterAvatar.jsx';
import { useDialog } from './useDialog.js';
import { sounds } from '../services/soundEffects.js';
import { poki } from '../services/pokiService.js';
import './winner-modal.css';

export function WinnerModal({ winner }) {
  const navigate = useNavigate();
  const { roomState, playAgain, leaveRoom, sessionToken, stats } = useGame();
  const [minimized, setMinimized] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const restartingRef = useRef(false);
  const shareTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(shareTimerRef.current), []);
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
      ? `🏆 I won the match in TryBingo by completing five lines! Can you beat me? Play now: ${window.location.origin}`
      : `🎮 Playing TryBingo live multiplayer with friends! Join the fun: ${window.location.origin}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'TryBingo - Multiplayer Bingo',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch (err) { if (err?.name === 'AbortError') return; }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => setCopiedShare(false), 2000);
    } catch (err) { setActionError('Could not share the result. You can copy the website address from your browser.'); }
  };

  useEffect(() => {
    if (roomState?.isSpectator) return;
    let cancelled = false;
    let clearConfetti;
    if (isMe) {
      sounds.playWin();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        // Single bounded burst, lazily loaded. Avoid launching hundreds of
        // particles every animation frame on battery-constrained phones.
        import('canvas-confetti').then(({default: confetti}) => {
          if (cancelled) return;
          const touch = window.matchMedia('(pointer: coarse), (max-width: 1023px)').matches;
          confetti({particleCount:touch ? 24 : 60, spread:65, ticks:70,
            origin:{y:.65}, disableForReducedMotion:true,
            colors:['#0084ff','#ff4500','#ffb703','#55b338','#ff8c00']});
          clearConfetti = () => confetti.reset();
        }).catch(() => {});
      }
    } else sounds.playDefeat();
    return () => { cancelled = true; clearConfetti?.(); };
  }, [isMe, roomState?.isSpectator]);

  const handleRestart = async () => {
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
  };

  if (minimized) {
    return (
      <div className="winner-reopen">
        <button ref={minimizedButtonRef} type="button" onClick={() => setMinimized(false)}>
          {isMe ? <Trophy size={20} aria-hidden="true" /> : <Award size={20} aria-hidden="true" />}
          <span>Round result</span>
        </button>
      </div>
    );
  }

  return (
    <div id="winner-dialog" role="dialog" aria-modal="true" aria-labelledby="winner-title"
      aria-describedby="winner-summary" tabIndex={-1} className="winner-overlay">
      <section className="winner-panel">
        <div className="winner-heading">
          <span className="winner-medal" aria-hidden="true"><Trophy size={28} /></span>
          <div>
            <p className="winner-eyebrow">ROUND COMPLETE</p>
            <h2 id="winner-title">{isMe ? 'You won!' : 'Good game!'}</h2>
          </div>
        </div>
        <div className="winner-content">
          <p id="winner-summary" className="winner-summary">
            {isMe ? 'You reached the five-line goal first.' : <><strong>{winner?.name || 'The winner'}</strong> reached the five-line goal first.</>}
          </p>
          <div className="winner-spotlight">
            <CharacterAvatar id={winner?.avatar} color={winner?.color || '#55b338'} size={56} />
            <div>
              <span className="winner-eyebrow">WINNER</span>
              <strong>{winner?.name || 'Winner'}{isMe && <span className="winner-you">You</span>}</strong>
              <span>{winner?.completedCount >= 5 ? winner.completedCount : 5} lines completed</span>
            </div>
          </div>
          <dl className="winner-summary-stats">
            <div><dt>Numbers called</dt><dd>{numbersCalledCount} <span>/ 25</span></dd></div>
            <div><dt>{roomState?.isSpectator ? 'Watching' : 'Your lines'}</dt>
              <dd>{roomState?.isSpectator ? 'Spectator' : <>{myLines}<span> {myLines === 1 ? 'line completed' : 'lines completed'}</span></>}</dd>
            </div>
          </dl>
          {stats && !roomState?.isSpectator && <p className="winner-career">
            {stats.wins} {stats.wins === 1 ? 'win' : 'wins'} total
            <span aria-hidden="true"> · </span>
            Best streak: {stats.bestStreak || 0}
          </p>}
          {actionError && <p role="alert" className="winner-error">{actionError}</p>}
        </div>
        <div className="winner-actions">
          {roomState?.isHost ? (
            <button type="button" data-dialog-initial className="winner-primary" disabled={restarting} onClick={handleRestart}>
              <RotateCcw size={19} aria-hidden="true" /><span>{restarting ? 'Starting next round…' : 'Play Again!'}</span>
            </button>
          ) : <p className="winner-wait" role="status">Waiting for the host to start the next round.</p>}
          <div className="winner-secondary">
            <button type="button" onClick={() => setMinimized(true)}><Eye size={18} aria-hidden="true" />View Board</button>
            <button type="button" onClick={() => { sounds.playPop(); leaveRoom(); navigate('/', { replace: true }); }}>
              <Home size={18} aria-hidden="true" />Leave room
            </button>
          </div>
          <button type="button" className="winner-share" onClick={handleShare}>
            <Share2 size={17} aria-hidden="true" /><span>{copiedShare ? 'Link copied' : 'Share result'}</span>
          </button>
          <span className="sr-only" role="status">{copiedShare ? 'Result link copied to clipboard' : ''}</span>
        </div>
      </section>
    </div>
  );
}
