import React from 'react';
import './brand.css';

export function SkribblLogo({ size = 'large', tone = 'light' }) {
  return (
    <span className={`trybingo-brand trybingo-brand--${size}${tone === 'dark' ? ' trybingo-brand--on-light' : ''}`} role="img" aria-label="TryBingo">
      <img className="trybingo-brand-mark" src="/favicon.svg" alt="" width="36" height="36" />
      <span className="trybingo-brand-word">try<span>bingo</span><i>.</i></span>
    </span>
  );
}
