import { useEffect } from 'react';

// Follow a vertical pull only when the card is already at the scroll boundary.
// Native scrolling, zoom and focus remain available throughout the gesture.
export function useCardBounce(enabled) {
  useEffect(() => {
    if (!enabled) return;
    const card = document.getElementById('room-card-view');
    if (!card) return;
    const media = window.matchMedia('(max-width: 1023px) and (prefers-reduced-motion: no-preference)');
    let start, offset = 0, spring;
    function release() {
      start = null;
      if (!offset) return;
      card.style.removeProperty('translate');
      if (media.matches && card.animate) {
        spring = card.animate([
          { translate: '0 ' + offset + 'px' },
          { translate: '0 ' + (-offset * 0.12) + 'px', offset: 0.65 },
          { translate: '0 0px' }
        ], { duration: 290, easing: 'ease-out' });
      }
      offset = 0;
    }
    function begin(event) {
      release();
      spring?.cancel();
      if (!media.matches || event.touches.length !== 1 ||
          event.target.closest('input, textarea, [role="dialog"], .room-watch')) return;
      const touch = event.touches[0];
      const page = document.scrollingElement;
      start = { x: touch.clientX, y: touch.clientY, top: page.scrollTop <= 0,
        bottom: page.scrollTop + page.clientHeight >= page.scrollHeight - 1 };
    }
    function move(event) {
      if (!start) return;
      if (event.touches.length !== 1 || !media.matches) return release();
      const touch = event.touches[0];
      const dy = touch.clientY - start.y;
      if (Math.abs(touch.clientX - start.x) > Math.max(7, Math.abs(dy))) return release();
      if ((dy > 0 && !start.top) || (dy < 0 && !start.bottom)) return release();
      const distance = Math.max(0, Math.abs(dy) - 7);
      offset = Math.sign(dy) * 15 * distance / (distance + 46);
      card.style.translate = '0 ' + offset + 'px';
    }
    const handlers = { touchstart: begin, touchmove: move, touchend: release, touchcancel: release };
    for (const [type, fn] of Object.entries(handlers)) card.addEventListener(type, fn, { passive: true });
    return () => {
      for (const [type, fn] of Object.entries(handlers)) card.removeEventListener(type, fn);
      spring?.cancel();
      card.style.removeProperty('translate');
    };
  }, [enabled]);
}
