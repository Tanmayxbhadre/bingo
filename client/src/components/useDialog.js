import { useEffect, useRef } from 'react';

// Keep focus inside a dialog and restore access to the previous control on close.
export function useDialog(open, onClose, id) {
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  useEffect(() => {
    if (!open) return;
    const dialog = document.getElementById(id);
    if (!dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflowY;
    document.body.style.overflowY = 'hidden';
    const focusable = () => [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')].filter(el => el.getClientRects().length);
    const initial = dialog.querySelector('[data-dialog-initial]') || focusable()[0] || dialog;
    initial.focus({preventScroll:true});
    const containFocus = event => {
      if (!dialog.contains(event.target)) (focusable()[0] || dialog).focus({preventScroll:true});
    };
    const key = event => {
      if (event.key === 'Escape') {
        event.preventDefault(); latestClose.current?.(); return;
      }
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0], last = elements[elements.length - 1];
      if (!first) { event.preventDefault(); dialog.focus(); }
      else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown',key);
    document.addEventListener('focusin',containFocus);
    return () => {
      document.body.style.overflowY = overflow;
      document.removeEventListener('keydown',key);
      document.removeEventListener('focusin',containFocus);
      if (previous?.isConnected) previous.focus({preventScroll:true});
    };
  }, [open,id]);
}
