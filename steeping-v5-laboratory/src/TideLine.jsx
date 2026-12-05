import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useIsPhone } from './useIsPhone';

// THE TIDE LINE (Build Plan §6.2)
// On phones, the sound and pause controls gather behind one small button at the bottom right,
// so they no longer sit over what the visitor is reading. Pressing it opens the controls as a
// sheet; Escape or Close puts them away. While the visitor scrolls, the button steps aside, and
// it returns after 1.2 seconds of stillness. On wider screens nothing changes.
//
// The sheet itself is the `.tide-sheet` wrapper in App.jsx around the timer and sound controls.
// This component owns the button and the open state, which it shares through
// <html data-tide="open|closed">, so App's large component never re-renders on scroll.

// True while the visitor is scrolling (any scroll container), false after `delay` ms of stillness.
function useScrolling(delay = 1200) {
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    let t;
    const onScroll = () => {
      setScrolling(true);
      clearTimeout(t);
      t = setTimeout(() => setScrolling(false), delay);
    };
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => { document.removeEventListener('scroll', onScroll, { capture: true }); clearTimeout(t); };
  }, [delay]);
  return scrolling;
}

const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function TideLine() {
  const isPhone = useIsPhone();
  const scrolling = useScrolling();
  const [openRequested, setOpen] = useState(false);
  const open = openRequested && isPhone; // turning a phone to a wider screen puts the sheet away
  const [timer, setTimer] = useState({ activeTimer: null, timeLeft: 0 });
  const [pauseComplete, setPauseComplete] = useState(false);
  const pillRef = useRef(null);
  const wasOpen = useRef(false);

  // Share the state with the stylesheet before the first paint, so the sheet never flashes open.
  // On wider screens the attribute is removed entirely.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!isPhone) { delete root.dataset.tide; return undefined; }
    root.dataset.tide = open ? 'open' : 'closed';
    return () => { delete root.dataset.tide; };
  }, [isPhone, open]);

  // The pause timer keeps its countdown on the button while the sheet is closed. When a pause
  // finishes, the bowl sounds and the words "Pause complete" appear for ten seconds, so the
  // ending also reaches visitors who have sound off or who do not hear it.
  useEffect(() => {
    let clear;
    const onTimer = (e) => {
      const d = e.detail || { activeTimer: null, timeLeft: 0 };
      setTimer(d);
      if (d.activeTimer && d.timeLeft === 0) {
        setPauseComplete(true);
        clearTimeout(clear);
        clear = setTimeout(() => setPauseComplete(false), 10000);
      } else if (d.activeTimer) {
        setPauseComplete(false);
      }
    };
    window.addEventListener('global-timer-state', onTimer);
    return () => { window.removeEventListener('global-timer-state', onTimer); clearTimeout(clear); };
  }, []);

  // Open: focus moves to the sheet's Close button. Close: focus returns to the Tide Line.
  useEffect(() => {
    if (!isPhone) return undefined;
    if (open) {
      setTimeout(() => document.querySelector('.tide-sheet-close')?.focus(), 0);
      const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
      const onClose = () => setOpen(false);
      // Focus leaving the sheet (Tab past its last control) puts the sheet away.
      const onFocusIn = (e) => { if (!document.getElementById('tide-sheet')?.contains(e.target)) setOpen(false); };
      window.addEventListener('keydown', onKey);
      window.addEventListener('tide-close', onClose);
      document.addEventListener('focusin', onFocusIn);
      wasOpen.current = true;
      return () => {
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('tide-close', onClose);
        document.removeEventListener('focusin', onFocusIn);
      };
    }
    if (wasOpen.current) { pillRef.current?.focus(); wasOpen.current = false; }
    return undefined;
  }, [open, isPhone]);

  const completeNote = pauseComplete ? <div className="sr-only" role="status">Pause complete.</div> : null;
  if (!isPhone || open) return completeNote;

  const counting = Boolean(timer.activeTimer) && timer.timeLeft > 0;
  const text = pauseComplete ? 'Pause complete' : counting ? formatTime(timer.timeLeft) : 'Sound';
  return (
    <>
    {completeNote}
    <button
      ref={pillRef}
      type="button"
      className={`tide-line${scrolling && !counting ? ' tide-line--receded' : ''}`}
      aria-label={pauseComplete ? 'Pause complete. Sound and pause controls.' : counting ? `Sound and pause controls. Pause timer: ${formatTime(timer.timeLeft)} left.` : 'Sound and pause controls'}
      aria-expanded={false}
      aria-controls="tide-sheet"
      onClick={() => setOpen(true)}
    >
      <span aria-hidden="true" className="tide-line-glyph">∴</span>
      <span aria-hidden="true" className="tide-line-text">{text}</span>
    </button>
    </>
  );
}

// Rendered inside the sheet on phones: names the sheet and offers the way out.
export function TideSheetHeader() {
  return (
    <div className="tide-sheet-header">
      <span className="tide-sheet-title">Sound and pause</span>
      <button type="button" className="tide-sheet-close" onClick={() => window.dispatchEvent(new Event('tide-close'))}>
        [ CLOSE ] <span className="tide-sheet-hint">· Esc</span>
      </button>
    </div>
  );
}
