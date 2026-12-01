import { useMemo, useRef, useState } from 'react';
import { formatPenn, type Minor } from '../engine/money';

export interface Point { t: number; v: Minor }

/**
 * Lightweight, dependency-free SVG line chart with a touch/mouse scrubber.
 * Only renders persisted simulation data; never synthesises points.
 */
export function LineChart({
  points, height = 180, label, baseline, compact = false, bare = false, onScrub, upColor, downColor,
}: {
  points: Point[]; height?: number; label: string; baseline?: Minor; compact?: boolean;
  /** Broker style: no fill, no tooltip; the caller shows the scrubbed value via onScrub. */
  bare?: boolean; onScrub?: (p: Point | null) => void; upColor?: string; downColor?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 360;
  const H = height;
  const pad = compact ? 2 : 8;

  const geo = useMemo(() => {
    if (points.length < 2) return null;
    let lo = Infinity, hi = -Infinity;
    for (const p of points) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
    if (baseline !== undefined) { lo = Math.min(lo, baseline); hi = Math.max(hi, baseline); }
    if (hi === lo) { hi += 1; lo -= 1; }
    const x = (i: number) => (i / (points.length - 1)) * W;
    const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2);
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    return { x, y, d, lo, hi };
  }, [points, H, baseline, pad]);

  if (!geo) return <div className="empty" style={{ height: H, display: 'grid', placeItems: 'center' }}>Not enough market history yet.</div>;

  const first = points[0].v, last = points[points.length - 1].v;
  const ref0 = baseline ?? first;
  const up = last >= ref0;
  const color = up ? (upColor ?? 'var(--up)') : (downColor ?? 'var(--down)');
  const gid = `g-${up ? 'u' : 'd'}-${H}`;
  const hp = hover !== null ? points[hover] : null;

  const onMove = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const i = Math.round(((clientX - r.left) / r.width) * (points.length - 1));
    const j = Math.max(0, Math.min(points.length - 1, i));
    setHover(j);
    onScrub?.(points[j]);
  };
  const leave = () => { setHover(null); onScrub?.(null); };

  const change = (last - first) / first;
  return (
    <div className="chart-wrap">
      {hp && !compact && !bare && (
        <div className="chart-tip num" style={{ left: `${(hover! / (points.length - 1)) * 100}%` }}>
          {formatPenn(hp.v)} · {new Date(hp.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
        </div>
      )}
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" height={H}
        role="img" aria-label={`${label}: ${change >= 0 ? 'up' : 'down'} ${(Math.abs(change) * 100).toFixed(2)}% over the period, from ${formatPenn(first)} to ${formatPenn(last)}.`}
        onPointerMove={compact ? undefined : (e) => onMove(e.clientX)}
        onPointerLeave={leave} onPointerCancel={leave} style={bare ? { touchAction: 'pan-y' } : undefined}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={up ? '#33c98f' : '#ff6f6f'} stopOpacity="0.28" />
            <stop offset="1" stopColor={up ? '#33c98f' : '#ff6f6f'} stopOpacity="0" />
          </linearGradient>
        </defs>
        {baseline !== undefined && (
          <line x1="0" x2={W} y1={geo.y(baseline)} y2={geo.y(baseline)} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        )}
        {!bare && <path d={`${geo.d}L${W},${H}L0,${H}Z`} fill={`url(#${gid})`} />}
        <path d={geo.d} fill="none" stroke={color} strokeWidth={compact ? 1.6 : bare ? 2.2 : 2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hp && !compact && (
          <>
            <line x1={geo.x(hover!)} x2={geo.x(hover!)} y1="0" y2={H} stroke="currentColor" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
            <circle cx={geo.x(hover!)} cy={geo.y(hp.v)} r={bare ? 5 : 4} fill={color} stroke={bare ? '#000' : undefined} strokeWidth={bare ? 2 : undefined} vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
    </div>
  );
}
