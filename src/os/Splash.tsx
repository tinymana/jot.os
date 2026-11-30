import { useEffect, useRef } from 'react';
// Imported (not referenced by path) so Vite bundles them with correct URLs on any host/sub-path.
import emeraldSrc from '../assets/splash-emerald.webp';
import neonSrc from '../assets/splash-neon.webp';
import orbitSrc from '../assets/splash-orbit.webp';

export type SplashStyle = 'neon' | 'orbit' | 'emerald' | 'off';
export const DEFAULT_SPLASH: SplashStyle = 'neon';

const ART: Record<Exclude<SplashStyle, 'off'>, { src: string; bg: string }> = {
  neon: { src: neonSrc, bg: 'linear-gradient(180deg, #011236 0%, #01205a 60%, #011540 100%)' },
  orbit: { src: orbitSrc, bg: '#000' },
  emerald: { src: emeraldSrc, bg: 'radial-gradient(120% 80% at 50% 45%, #0b3a26, #021409 75%)' },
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
  const art = ART[style] ?? ART[DEFAULT_SPLASH as Exclude<SplashStyle, 'off'>];
  return (
    <button ref={ref} className="boot" style={{ background: art.bg }} onClick={onDone} aria-label="JotOS — The Investor's Republic. In Gold We Trust. Press Enter or tap to begin.">
      <img src={art.src} alt="" data-splash style={{ width: '100%', height: '100%', objectFit: 'contain', animation: 'boot-glow 1.2s var(--ease) both' }} draggable={false} />
    </button>
  );
}
