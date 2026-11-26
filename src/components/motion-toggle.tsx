'use client';
import { useEffect, useState } from 'react';

/** "Calm mode": a manual switch on top of the operating system's reduced-motion setting. */
export function MotionToggle() {
  const [calm, setCalm] = useState(false);
  useEffect(() => { setCalm(document.documentElement.dataset.calm === '1'); }, []);
  function toggle() {
    const next = !calm;
    setCalm(next);
    if (next) document.documentElement.dataset.calm = '1'; else delete document.documentElement.dataset.calm;
    try { localStorage.setItem('ocw-calm', next ? '1' : '0'); } catch { /* private mode: just stays for this visit */ }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={calm} className="text-sm font-bold text-bark underline decoration-dotted underline-offset-4 hover:text-pine min-h-[44px] px-2">
      {calm ? 'Calm mode is on · turn the sparkle back on' : 'Prefer less motion? Turn on calm mode'}
    </button>
  );
}
