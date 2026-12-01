import { useEffect, useRef, type ReactNode } from 'react';
import { formatPct, formatPenn, type Minor } from '../engine/money';
import { useNav } from '../os/nav';
import { Icon } from './Icons';

export function Money({ v, compact, sign, className = '' }: { v: Minor; compact?: boolean; sign?: boolean; className?: string }) {
  return <span className={`num ${className}`}>{formatPenn(v, { compact, sign })}</span>;
}

export function Change({ pct, abs, className = '' }: { pct: number; abs?: Minor; className?: string }) {
  const cls = pct > 0.00005 ? 'up' : pct < -0.00005 ? 'down' : 'flat';
  const arrow = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '•';
  return (
    <span className={`num ${cls} ${className}`}>
      <span aria-hidden="true">{arrow} </span>
      {abs !== undefined && <>{formatPenn(abs, { sign: true })} </>}
      {abs !== undefined ? `(${formatPct(pct)})` : formatPct(pct)}
      <span className="sr-only">{cls === 'up' ? ' gain' : cls === 'down' ? ' loss' : ' unchanged'}</span>
    </span>
  );
}

export function AppHeader({ title, back, right, sub }: { title: ReactNode; back?: boolean | string; right?: ReactNode; sub?: ReactNode }) {
  const nav = useNav();
  return (
    <>
      {back && (
        <div style={{ padding: '0 10px' }}>
          <button className="back-btn" onClick={() => nav.back()}><Icon name="back" size={20} />{typeof back === 'string' ? back : 'Back'}</button>
        </div>
      )}
      <header className="app-header">
        <h1 tabIndex={-1} data-autofocus>{title}</h1>
        {right}
      </header>
      {sub}
    </>
  );
}

export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [onClose]);
  return (
    <>
      <div className="overlay" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={onClose} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
        <div className="grabber" />
        {children}
      </div>
    </>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function timeAgo(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Company logos from src/assets/logos/<TICKER>.(png|webp) or industry emblems from src/assets/logos/industry/<slug>.png (docs/ART_LIST.md). */
const LOGOS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/logos/**/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.replace(/^.*assets\/logos\//, '').replace(/\.[a-z]+$/, ''), url]),
);
export const industrySlug = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function CompanyBadge({ ticker, color, size = 40, industry }: { ticker: string; color: string; size?: number; industry?: string }) {
  const logo = LOGOS[ticker] ?? (industry ? LOGOS[`industry/${industrySlug(industry)}`] : undefined);
  if (logo) return <img src={logo} alt="" aria-hidden="true" loading="lazy" width={size} height={size} style={{ width: size, height: size, borderRadius: size * 0.28, objectFit: 'cover', flex: 'none' }} />;
  return (
    <span aria-hidden="true" style={{
      width: size, height: size, borderRadius: size * 0.28, flex: 'none', display: 'grid', placeItems: 'center',
      background: `linear-gradient(145deg, ${color}, ${color}99)`, color: '#fff', fontWeight: 800, fontSize: size * 0.28, letterSpacing: '0.02em',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3)',
    }}>{ticker}</span>
  );
}
