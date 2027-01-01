import React, { useEffect, useMemo, useState, useRef, useCallback, memo } from 'react';
import { Check, Stamp, Trophy } from 'lucide-react';
import './SkribblBingoCard.css';
import { ROOM_STATUS } from '@shared/constants/gameConstants.js';
import { sounds } from '../services/soundEffects.js';

export const SkribblBingoCard = memo(function SkribblBingoCard({
  visible = true, status, isSpectator, hasWinner, connected, callNumber, markNumber,
  card,
  isMyTurn,
  currentCalledNumber,
  calledNumbers = [],
  winningCells = [],
  completedCount = 0,
  completedLines = [],
}) {
  const moves = useRef(new Set());
  const pendingCall = useRef(false);
  const [pending, setPending] = useState([]);
  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);
  const winningSet = useMemo(() => new Set(winningCells), [winningCells]);
  const isGameOver = status === ROOM_STATUS.GAME_OVER || hasWinner;

  const canPlay = visible && connected && status === ROOM_STATUS.PLAYING && !isSpectator;
  // Indicate a touch instantly, without predicting a stamp or a winning line.
  const handleCellClick = useCallback((cell) => {
    if (!canPlay || isGameOver || cell.marked || moves.current.has(cell.number)) return;
    const marking = calledSet.has(cell.number);
    if (!marking && (!isMyTurn || pendingCall.current)) return;
    moves.current.add(cell.number);
    if (!marking) pendingCall.current = true;
    setPending([...moves.current]);
    if (marking) sounds.playMark();
    else sounds.playPop();
    const action = marking ? markNumber(cell.number) : callNumber(cell.number);
    action.catch(() => {}).finally(() => {
      moves.current.delete(cell.number);
      if (!marking) pendingCall.current = false;
      setPending([...moves.current]);
    });
  }, [canPlay, isGameOver, calledSet, isMyTurn, callNumber, markNumber]);

  // Keyboard shortcut: Space quickly stamps the active called number on your card
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.closest?.('input, textarea, button, a, select, [contenteditable], [role="dialog"], [role="log"]')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (canPlay && !isGameOver && currentCalledNumber) {
          const targetCell = card?.find((c) => c.number === currentCalledNumber && !c.marked);
          if (targetCell) {
            e.preventDefault();
            handleCellClick(targetCell);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, currentCalledNumber, isGameOver, canPlay, handleCellClick]);

  if (!visible) return null;
  if (!card || card.length !== 25) {
    return (
      <div className="flex items-center justify-center h-80 sm:h-96 bg-white rounded-[32px] border-4 border-[#0b2c4d] text-slate-500 font-black shadow-[0_10px_0_#072847] p-6 text-center" role="status">
        <div className="space-y-2">
          <div className="text-4xl" aria-hidden="true">🎲</div>
          <div className="text-lg text-[#072847]">{isSpectator ? 'Spectating this round' : 'Generating your Bingo Card...'}</div>
        </div>
      </div>
    );
  }

  // Candy B-I-N-G-O colors
  const bingoLetters = [
    { letter: 'B', color: '#00a8ff', shadow: '#006699', bgActive: 'from-[#38bdf8] to-[#0284c7]' },
    { letter: 'I', color: '#ff4757', shadow: '#b31b27', bgActive: 'from-[#fb7185] to-[#e11d48]' },
    { letter: 'N', color: '#ffa502', shadow: '#b37400', bgActive: 'from-[#fbbf24] to-[#d97706]' },
    { letter: 'G', color: '#2ed573', shadow: '#1b8a47', bgActive: 'from-[#4ade80] to-[#16a34a]' },
    { letter: 'O', color: '#a855f7', shadow: '#7e22ce', bgActive: 'from-[#c084fc] to-[#9333ea]' },
  ];

  const hasCurrentCalledToMark = !isGameOver && card.some(c => c.number === currentCalledNumber && !c.marked);
  const unmarkedCalledCount = card.filter(cell => calledSet.has(cell.number) && !cell.marked).length;

  return (
    <div className="bingo-board-shell flex flex-col items-center w-full max-w-lg mx-auto select-none">
      {/* Screen-reader live announcement region for accessibility */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {!connected
          ? 'Reconnecting. Board controls are temporarily unavailable.'
          : isGameOver
          ? 'Game over!'
          : status === ROOM_STATUS.PAUSED
          ? 'Round paused. Board controls are temporarily unavailable.'
          : isMyTurn
          ? "It's your turn to call a number from 1 to 25."
          : currentCalledNumber
          ? `Number ${currentCalledNumber} was called. Check your card to mark it.`
          : status === ROOM_STATUS.PLAYING
          ? 'Round in progress. Waiting for the first number to be called.'
          : 'Waiting for round to begin.'}
      </div>

      <div className="ticket-top">
        <div className="ticket-title">
          <strong>Your card</strong>
          <span>{card.filter(cell => cell.marked).length}/25 marked · {Math.min(completedCount, 5)}/5 lines</span>
        </div>
        <div className="ticket-latest" aria-label={calledNumbers.length ? `Latest call: ${calledNumbers.at(-1)}` : 'Waiting for first call'}>
          <span>Last call</span><strong>{calledNumbers.at(-1) ?? '—'}</strong>
        </div>
      </div>
      {/* 5x5 Drawing Canvas Card */}
      <div className="bingo-board-frame relative w-full bg-gradient-to-b from-white via-white to-sky-50/70 rounded-3xl sm:rounded-[36px] border-3 sm:border-4 border-[#0b2c4d] shadow-[0_8px_0_#072847,0_16px_32px_rgba(7,43,77,0.25)] p-1 sm:p-4 touch-manipulation">
        {/* Bold, Clean Red Strikethrough Guide Lines */}
        <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none z-10 p-1 sm:p-4">
          {completedLines.map((lineId) => {
            if (lineId.startsWith('row-')) {
              const r = parseInt(lineId.split('-')[1], 10);
              const y = `${10 + r * 20}%`;
              return (
                <line
                  key={lineId}
                  x1="5%"
                  y1={y}
                  x2="95%"
                  y2={y}
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeOpacity="0.35"
                  className="filter drop-shadow-[0_2px_4px_rgba(239,68,68,0.5)]"
                />
              );
            }
            if (lineId.startsWith('col-')) {
              const c = parseInt(lineId.split('-')[1], 10);
              const x = `${10 + c * 20}%`;
              return (
                <line
                  key={lineId}
                  x1={x}
                  y1="5%"
                  x2={x}
                  y2="95%"
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeOpacity="0.35"
                  className="filter drop-shadow-[0_2px_4px_rgba(239,68,68,0.5)]"
                />
              );
            }
            if (lineId === 'diag-main') {
              return (
                <line
                  key={lineId}
                  x1="7%"
                  y1="7%"
                  x2="93%"
                  y2="93%"
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeOpacity="0.35"
                  className="filter drop-shadow-[0_2px_4px_rgba(239,68,68,0.5)]"
                />
              );
            }
            if (lineId === 'diag-anti') {
              return (
                <line
                  key={lineId}
                  x1="93%"
                  y1="7%"
                  x2="7%"
                  y2="93%"
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeOpacity="0.35"
                  className="filter drop-shadow-[0_2px_4px_rgba(239,68,68,0.5)]"
                />
              );
            }
            return null;
          })}
        </svg>

        <div className="grid grid-cols-5 gap-1 sm:gap-2.5" role="group" aria-label="5 by 5 Bingo Board">
          {card.map((cell) => {
            const isMarked = cell.marked;
            const isWinningCell = winningSet.has(cell.index);
            const isLatestCalled = !isGameOver && !isMarked && cell.number === currentCalledNumber;
            const isMissedCalled = !isGameOver && !isMarked && !isLatestCalled && calledSet.has(cell.number);
            const canCallThis = canPlay && !isGameOver && isMyTurn && !pendingCall.current && !isMarked && !calledSet.has(cell.number);
            const waiting = pending.includes(cell.number) && !isMarked;
            const isClickable = canPlay && !isGameOver && !isMarked && !waiting && (isLatestCalled || isMissedCalled || canCallThis);

            const stateClass = waiting ? 'bingo-cell--pending' : isWinningCell ? 'bingo-cell--winning' : isMarked ? 'bingo-cell--marked' : isLatestCalled ? 'bingo-cell--latest' : isMissedCalled ? 'bingo-cell--missed' : canCallThis ? 'bingo-cell--ready' : 'bingo-cell--waiting';
            const actionLabel = waiting ? ', sending' : isMarked ? ', marked' : !connected ? ', reconnecting' : isGameOver ? ', game over' : (isLatestCalled || isMissedCalled) && canPlay ? ', called number, tap to mark' : canCallThis ? ', tap to call' : ', waiting for your turn';
            const ariaCellLabel = `Number ${cell.number}${actionLabel}${isWinningCell ? ', winning line cell' : ''}`;

            return (
              <button
                key={cell.index}
                type="button"
                aria-label={ariaCellLabel}
                aria-pressed={isMarked}
                aria-busy={waiting}
                aria-disabled={!isClickable}
                onClick={() => handleCellClick(cell)}
                disabled={!isClickable}
                className={`bingo-cell ${stateClass} bingo-board-cell relative aspect-square flex items-center justify-center select-none touch-manipulation`}
              >
                {waiting && <span aria-hidden="true" className="bingo-pending-indicator">…</span>}
                <span className="bingo-board-number">{cell.number}</span>
                {isMarked && <Check aria-hidden="true" className="bingo-board-check" strokeWidth={3} />}
                {!isMarked && (isLatestCalled || isMissedCalled) && !waiting && (
                  <span aria-hidden="true" className="bingo-board-mark-label">Mark</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="ticket-history" aria-label="Recent called numbers">
        <span>Recent calls</span>
        <div>{calledNumbers.length ? calledNumbers.slice(-5).reverse().map((number, index) => <span key={number} className={index === 0 ? 'is-latest' : ''}>{number}</span>) : <small>None yet</small>}</div>
      </div>
      {/* Opponent Calling Helper Alert Banner */}
      {canPlay && !isGameOver && !isMyTurn && currentCalledNumber && hasCurrentCalledToMark && (
        <button
          type="button"
          onClick={() => {
            const target = card.find(c => c.number === currentCalledNumber);
            if (target) handleCellClick(target);
          }}
          className="bingo-board-stamp mt-2.5 inline-flex items-center space-x-2 bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white font-black text-xs sm:text-sm px-4 py-2 rounded-2xl shadow-[0_3px_0_#9f1239] active:translate-y-0.5 transition-all cursor-pointer animate-pulse"
        >
          <Stamp size={16} aria-hidden="true" />
          <span>Mark {currentCalledNumber} now</span>
        </button>
      )}

      {canPlay && !isGameOver && unmarkedCalledCount > 0 && (
        <p className="bingo-board-mark-reminder" role="status">
          {unmarkedCalledCount} called {unmarkedCalledCount === 1 ? 'number' : 'numbers'} left to mark · tap gold cells
        </p>
      )}

      {/* B-I-N-G-O 3D Chunky Toy Blocks */}
      <div className="bingo-board-progress flex items-center justify-center space-x-2 sm:space-x-3 mt-3" aria-hidden="true">
        {bingoLetters.map((item, idx) => {
          const isComplete = completedCount > idx;
          return (
            <div
              key={item.letter}
              data-complete={isComplete}
              className={`relative w-11 h-11 sm:w-14 sm:h-14 rounded-2xl border-3 border-[#0b2c4d] flex items-center justify-center text-xl sm:text-2xl font-black transition-all transform ${
                isComplete
                  ? `bg-gradient-to-b ${item.bgActive} text-white shadow-[0_4px_0_#072847] scale-105 -translate-y-1 animate-pop`
                  : 'bg-white/90 text-slate-300 shadow-[0_2px_0_#cbd5e1] opacity-75'
              }`}
              style={{
                color: isComplete ? '#ffffff' : item.color,
              }}
            >
              {/* Glossy top highlight */}
              <div className="absolute inset-x-1.5 top-1 h-2 rounded-t-xl bg-white/35 pointer-events-none" />
              
              <span className="drop-shadow-sm z-1">{item.letter}</span>
              
              {isComplete && (
                <span className="absolute -top-2.5 -right-1 text-xs select-none animate-bounce z-2">
                  ⭐
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Lines Completed Tracker Pill */}
      <div role="status" aria-live="polite" className="bingo-board-count text-[11px] sm:text-xs font-black text-[#072847] mt-2 tracking-wide uppercase flex items-center justify-center space-x-1.5 bg-white/95 px-4 py-1.5 rounded-full border-2 border-[#0b2c4d] shadow-[0_2px_0_#072847]">
        <Trophy size={15} aria-hidden="true" />
        <span>
          {isGameOver || completedCount >= 5
            ? `${completedCount} ${completedCount === 1 ? 'line' : 'lines'} completed${isGameOver ? ' · Round complete' : ''}`
            : `${completedCount} of 5 lines completed${completedCount === 4 ? ' · One more to win' : ''}`}
        </span>
        {completedCount >= 5 ? <span>🎉 BINGO!</span> : null}
      </div>
    </div>
  );
});
