import React, { useRef } from 'react';
import './chat-ux.css';
import { useGame } from '../context/GameContext.jsx';
import { sounds } from '../services/soundEffects.js';

const REACTION_LIST = [
  { emoji: '🔥', label: 'Fire' },
  { emoji: '🎉', label: 'Party' },
  { emoji: '🎯', label: 'Bullseye' },
  { emoji: '😎', label: 'Cool' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '😱', label: 'Shocked' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '⭐', label: 'Star' },
  { emoji: '💥', label: 'Boom' },
  { emoji: '🥳', label: 'Celebrate' },
];

export function EmojiReactionTray() {
  const { sendReaction, connected } = useGame();

  const reactionAt = useRef(0);

  const handleReact = (emoji) => {
    if (!connected || Date.now() - reactionAt.current < 600) return;
    reactionAt.current = Date.now();
    sounds.playReaction();
    sendReaction(emoji);
  };

  return (
    <div className="bingo-emoji-tray flex items-center justify-center py-1" role="group" aria-label="Emoji reactions">
      <div className="bingo-emoji-tray-scroll bg-white border-3 border-[#0b2c4d] rounded-2xl p-1.5 shadow-[0_4px_0_#08233d] flex items-center space-x-1 sm:space-x-1.5 overflow-x-auto max-w-full">
        <span className="text-[10px] font-black uppercase text-slate-600 pl-1 pr-0.5 select-none hidden sm:inline-block">
          React:
        </span>
        {REACTION_LIST.map(({ emoji, label }) => (
          <button
            key={emoji}
            type="button"
            disabled={!connected}
            onClick={() => handleReact(emoji)}
            title={label}
            aria-label={`Send ${label} reaction`}
            className="w-11 h-11 shrink-0 rounded-xl bg-slate-100 hover:bg-yellow-200 active:bg-yellow-300 border-2 border-slate-300 hover:border-[#0b2c4d] flex items-center justify-center text-lg sm:text-xl transition-colors active:bg-yellow-300 cursor-pointer shadow-sm select-none"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

