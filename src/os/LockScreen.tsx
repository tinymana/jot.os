import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Icon } from '../ui/Icons';

/**
 * JotOS lock screen (start screen). Swipe up to unlock — or tap, or press Enter / Space / ↑.
 * Uses the supplied lock-screen art if `src/assets/lockscreen.(webp|png|jpg)` exists; otherwise an original
 * CSS/SVG rendition of the same scene (harbour skyline at dusk, gold "J" app icon, lock + "Swipe up to unlock").
 */
const art = Object.values(import.meta.glob('../assets/lockscreen.{webp,png,jpg,jpeg}', { eager: true, import: 'default' }))[0] as string | undefined;

export const HAS_LOCK_ART = !!art;

function FallbackScene() {
  return (
    <div className="lock-fallback" aria-hidden="true">
      <div className="lock-icon-j">J</div>
      <div className="lock-word"><span className="w">Jot</span><span className="g">OS</span></div>
      <div className="lock-sub">JOTTONIA</div>
      <svg className="lock-skyline" viewBox="0 0 370 200" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="lk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f39a4c" stopOpacity="0.9" /><stop offset="1" stopColor="#f39a4c" stopOpacity="0" /></linearGradient>
          <linearGradient id="lk-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a3a78" /><stop offset="1" stopColor="#0a1030" /></linearGradient>
        </defs>
        <rect x="0" y="40" width="370" height="60" fill="url(#lk-sky)" />
        <path d="M0 96 Q80 70 150 88 T300 84 T370 90 V100 H0Z" fill="#3b2a58" />
        <g fill="#0d1636">
          {[[200, 40, 14], [218, 62, 16], [238, 48, 12], [254, 86, 18], [276, 120, 22], [302, 70, 16], [322, 92, 14], [340, 56, 18]].map(([x, h, w], i) => <rect key={i} x={x} y={100 - h} width={w} height={h} />)}
          <path d="M283 -20 l4 -14 4 14z" transform="translate(0 0)" />
        </g>
        <g fill="#ffcf6e">
          {Array.from({ length: 60 }).map((_, i) => <rect key={i} x={202 + (i * 37) % 150} y={30 + (i * 13) % 64} width="2" height="3" opacity={0.5 + (i % 3) * 0.2} />)}
        </g>
        <rect x="0" y="100" width="370" height="100" fill="url(#lk-sea)" />
        <g stroke="#ffcf6e" strokeOpacity="0.4">{Array.from({ length: 16 }).map((_, i) => <line key={i} x1={190 + (i % 8) * 20} x2={202 + (i % 8) * 20} y1={108 + Math.floor(i / 8) * 10 + (i % 3) * 4} y2={108 + Math.floor(i / 8) * 10 + (i % 3) * 4} />)}</g>
        <g transform="translate(250 128)" fill="#eef1f8"><path d="M0 10 h80 l-9 9 h-64z" /><path d="M16 10 v-7 h38 l9 7z" opacity="0.85" /></g>
      </svg>
    </div>
  );
}

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ y: number; t: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const unlock = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onUnlock, 260);
  };

  useEffect(() => {
    ref.current?.focus();
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    const onKey = (e: KeyboardEvent) => {
      if (['Enter', ' ', 'ArrowUp', 'Escape'].includes(e.key)) { e.preventDefault(); unlock(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.clearInterval(id); window.removeEventListener('keydown', onKey); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: RPointerEvent) => { start.current = { y: e.clientY, t: performance.now() }; (e.target as Element).setPointerCapture?.(e.pointerId); };
  const move = (e: RPointerEvent) => { if (start.current) setDy(Math.min(0, e.clientY - start.current.y)); };
  const up = (e: RPointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dist = s.y - e.clientY;
    const h = ref.current?.clientHeight ?? 800;
    const velocity = dist / Math.max(1, performance.now() - s.t);
    // a tap (tiny movement) also unlocks; a swipe must travel far enough or fast enough
    if (Math.abs(dist) < 8 || dist > h * 0.18 || velocity > 0.6) unlock();
    else setDy(0);
  };

  const translate = leaving ? '-100%' : `${dy}px`;
  return (
    <div ref={ref} className="lock" role="button" tabIndex={0}
      aria-label="JotOS lock screen. Swipe up, tap, or press Enter to unlock."
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDy(0); }}
      style={{ transform: `translateY(${translate})`, transition: start.current ? 'none' : 'transform 260ms var(--ease), opacity 260ms', opacity: leaving ? 0 : 1 - Math.min(0.4, -dy / 1200) }}>
      {art ? <img src={art} alt="" className="lock-art" draggable={false} data-splash /> : <FallbackScene />}
      {art && (
        <div className="lock-art-ui" aria-hidden="true">
          <div className="lock-big-time">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')}</div>
          <div className="lock-date">{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <div className="lock-art-hint">Swipe up to unlock</div>
        </div>
      )}
      {!art && (
        <div className="lock-ui" aria-hidden="true">
          <div className="lock-time">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')}</div>
          <div className="lock-badge"><Icon name="lock" size={30} /></div>
          <div className="lock-hint">Swipe up to unlock</div>
          <div className="lock-bar" />
        </div>
      )}
    </div>
  );
}
