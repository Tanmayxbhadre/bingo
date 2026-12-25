import React from 'react';
import './chat-ux.css';
import { useFloatingReactions } from '../context/GameContext.jsx';

export function FloatingReactions() {
  const floatingReactions = useFloatingReactions();

  if (!floatingReactions || floatingReactions.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-50 overflow-hidden"
      aria-hidden="true"
    >
      {floatingReactions.slice(-6).map((item) => (
        <div
          key={item.id}
          className="absolute bingo-floating-reaction bingo-reaction animate-float-up flex flex-col items-center"
          style={{
            left: `${Math.max(12, Math.min(85, Number(item.xPos) || 50))}%`,
          }}
        >
          <span className="text-4xl sm:text-5xl select-none">
            {item.emoji}
          </span>
          <span
            className="bingo-floating-reaction-name mt-1 px-2 py-0.5 rounded-full text-[10px] font-black text-white shadow-md border border-white/40 tracking-wider whitespace-nowrap"
            style={{ backgroundColor: item.senderColor || '#0084ff' }}
          >
            {item.senderName}
          </span>
        </div>
      ))}
    </div>
  );
}

