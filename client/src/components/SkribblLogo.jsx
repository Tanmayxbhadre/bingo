import React from 'react';
import './brand.css';

export function SkribblLogo({ size = 'large', tone = 'light' }) {
  return (
    <span className={`trybingo-brand trybingo-brand--${size}${tone === 'dark' ? ' trybingo-brand--on-light' : ''}`} role="img" aria-label="TryBingo">
      <svg className="trybingo-brand-mark" aria-hidden="true" viewBox="0 0 40 40" fill="none">
        <rect x="1" y="3" width="38" height="36" rx="11" fill="#100c20"/>
        <rect x="1" y="1" width="38" height="35" rx="11" fill="#ffdc70" stroke="#171125" strokeWidth="2"/>
        <rect x="8" y="7" width="7" height="7" rx="2" fill="#292048"/>
        <rect x="17" y="7" width="7" height="7" rx="2" fill="#fff8eb"/>
        <rect x="26" y="7" width="6" height="7" rx="2" fill="#fff8eb"/>
        <rect x="8" y="16" width="7" height="7" rx="2" fill="#fff8eb"/>
        <rect x="17" y="16" width="7" height="7" rx="2" fill="#292048"/>
        <rect x="26" y="16" width="6" height="7" rx="2" fill="#fff8eb"/>
        <rect x="8" y="25" width="7" height="6" rx="2" fill="#fff8eb"/>
        <rect x="17" y="25" width="7" height="6" rx="2" fill="#fff8eb"/>
        <rect x="26" y="25" width="6" height="6" rx="2" fill="#292048"/>
        <path d="M10 9l20 20" stroke="#ff7895" strokeWidth="2.2" strokeLinecap="round"/>
      </svg>
      <span className="trybingo-brand-word">try<span>bingo</span><i>.</i></span>
    </span>
  );
}
