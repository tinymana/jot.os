import { useEffect, useRef } from 'react';
// Imported (not referenced by path) so Vite bundles them with correct URLs on any host/sub-path.
import emeraldSrc from '../assets/splash-emerald.webp';
import neonSrc from '../assets/splash-neon.webp';
import orbitSrc from '../assets/splash-orbit.webp';

export type SplashStyle = 'lock' | 'neon' | 'orbit' | 'emerald' | 'off';
import { HAS_LOCK_ART } from './LockScreen';
/** The lock screen becomes the default as soon as its art file is in src/assets; until then, Neon. */
export const DEFAULT_SPLASH: SplashStyle = HAS_LOCK_ART ? 'lock' : 'neon';

const ART: Record<Exclude<SplashStyle, 'off' | 'lock'>, { src: string; bg: string }> = {
  neon: { src: neonSrc, bg: 'linear-gradient(180deg, #011236 0%, #01205a 60%, #011540 100%)' },
  orbit: { src: orbitSrc, bg: '#000' },
  emerald: { src: emeraldSrc, bg: 'radial-gradient(120% 80% at 50% 45%, #0b3a26, #021409 75%)' },
};

/** Boot splash (supplied concept art). Always skippable: tap, click, Enter, Space or Escape. */
export function Splash({ style, onDone }: { style: Exclude<SplashStyle, 'off' | 'lock'>; onDone: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); onDone(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);
  const art = ART[style] ?? ART.neon;
  return (
    <button ref={ref} className="boot" style={{ background: art.bg }} onClick={onDone} aria-label="JotOS — The Investor's Republic. In Gold We Trust. Press Enter or tap to begin.">
      <img src={art.src} alt="" data-splash style={{ width: '100%', height: '100%', objectFit: 'contain', animation: 'boot-glow 1.2s var(--ease) both' }} draggable={false} />
    </button>
  );
}
