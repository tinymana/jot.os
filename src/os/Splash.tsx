import { useEffect, useRef } from 'react';

export type SplashStyle = 'orbit' | 'emerald' | 'off';

const ART: Record<Exclude<SplashStyle, 'off'>, { src: string; bg: string }> = {
  orbit: { src: 'art/splash-orbit.webp', bg: '#000' },
  emerald: { src: 'art/splash-emerald.webp', bg: 'radial-gradient(120% 80% at 50% 45%, #0b3a26, #021409 75%)' },
};

/** Boot splash (supplied concept art). Always skippable: tap, click, Enter, Space or Escape. */
export function Splash({ style, onDone }: { style: Exclude<SplashStyle, 'off'>; onDone: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); onDone(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);
  const art = ART[style];
  return (
    <button ref={ref} className="boot" style={{ background: art.bg }} onClick={onDone} aria-label="JotOS — The Investor's Republic. In Gold We Trust. Press Enter or tap to begin.">
      <img src={art.src} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', animation: 'boot-glow 1.2s var(--ease) both' }} draggable={false} />
      <span className="skip" aria-hidden="true">Tap anywhere to begin</span>
    </button>
  );
}
