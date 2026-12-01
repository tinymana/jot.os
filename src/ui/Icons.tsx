import type { ReactNode, SVGProps } from 'react';

/** Original line-icon set (placeholder art, see ASSET_MANIFEST.md). 24×24, currentColor. */
const paths: Record<string, ReactNode> = {
  chart: <><path d="M3 17l5-5 4 3 7-8" /><path d="M15 7h4v4" /></>,
  trend: <><path d="M3 17l6-6 4 4 8-8" /><path d="M17 7h4v4" /></>,
  crown: <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8z" />,
  building: <><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1" /></>,
  people: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c2.8-.6 6 1.2 6 5.5" /></>,
  laurel: <><path d="M12 21c-5-2-8-6-8-12M12 21c5-2 8-6 8-12" /><path d="M5 12c1.5 0 2.5 1 3 2M4.5 8.5c1.5 0 2.5 1 3 2M19 12c-1.5 0-2.5 1-3 2M19.5 8.5c-1.5 0-2.5 1-3 2" /><path d="M12 6l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 12l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z" /></>,
  bank: <><path d="M3 10l9-6 9 6" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></>,
  news: <><rect x="3" y="4" width="15" height="16" rx="2" /><path d="M18 8h3v10a2 2 0 01-2 2M7 8h7M7 12h7M7 16h4" /></>,
  bag: <><path d="M5 8h14l-1 13H6L5 8z" /><path d="M9 8V6a3 3 0 016 0v2" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 01-8 0V4z" /><path d="M8 6H4v1a4 4 0 004 4M16 6h4v1a4 4 0 01-4 4M12 13v4M8 21h8M9 17h6" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
  id: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 13h3" /></>,
  coin: <><circle cx="12" cy="12" r="8" /><path d="M10 8h3a2 2 0 010 4h-3V8zM10 12v4M9 10h5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  chain: <><path d="M9 15l-2 2a3 3 0 01-4-4l3-3a3 3 0 014 0" /><path d="M15 9l2-2a3 3 0 014 4l-3 3a3 3 0 01-4 0" /><path d="M9 15l6-6" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  up: <path d="M5 15l7-7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  bell: <><path d="M6 16V11a6 6 0 0112 0v5l2 2H4l2-2z" /><path d="M10 20a2 2 0 004 0" /></>,
  recents: <><rect x="4" y="6" width="12" height="14" rx="2" /><path d="M8 3h10a2 2 0 012 2v12" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 12l4 4 10-10" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  watch: <><circle cx="12" cy="12" r="6" /><path d="M9 3h6l-1 3h-4zM9 21h6l-1-3h-4zM12 9v3l2 1" /></>,
  anchor: <><circle cx="12" cy="5" r="2" /><path d="M12 7v14M5 13a7 7 0 0014 0M8 11h8" /></>,
  rocket: <><path d="M12 3c4 2 6 6 5 11l-5 3-5-3c-1-5 1-9 5-11z" /><circle cx="12" cy="10" r="1.6" /><path d="M7 14l-3 3 3 1M17 14l3 3-3 1" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  leaf: <><path d="M5 19C5 10 11 5 20 4c-1 9-6 15-15 15z" /><path d="M5 19l8-8" /></>,
  diamond: <><path d="M6 4h12l3 5-9 11L3 9z" /><path d="M3 9h18M9 4l3 16 3-16" /></>,
  moon: <path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>,
  spark: <path d="M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />,
  car: <><path d="M3 15l2-5a2 2 0 012-1.5h10A2 2 0 0119 10l2 5v3H3z" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></>,
  ship: <><path d="M3 16l2 4h14l2-4H3z" /><path d="M6 16V11h10l3 5M9 11V7h5v4" /></>,
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></>,
  sound: <path d="M4 9h4l5-4v14l-5-4H4z" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 4M12 17h.01" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, weight = 1.8, ...rest }: { name: string; size?: number; weight?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {paths[name] ?? paths.star}
    </svg>
  );
}

/** The laurel-wreathed Spenn emblem (stroked S) — original vector mark. */
export function PennEmblem({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="gold-e" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8e6ac" /><stop offset="0.5" stopColor="#ddb45e" /><stop offset="1" stopColor="#a87e2c" />
        </linearGradient>
      </defs>
      <g fill="url(#gold-e)">
        {Array.from({ length: 7 }).map((_, i) => {
          const a = (200 + i * 19) * (Math.PI / 180);
          const x = 50 + Math.cos(a) * 36, y = 52 + Math.sin(a) * 36;
          return <ellipse key={`l${i}`} cx={x} cy={y} rx="4" ry="9" transform={`rotate(${200 + i * 19 + 90 - 30} ${x} ${y})`} />;
        })}
        {Array.from({ length: 7 }).map((_, i) => {
          const a = (340 - i * 19) * (Math.PI / 180);
          const x = 50 + Math.cos(a) * 36, y = 52 + Math.sin(a) * 36;
          return <ellipse key={`r${i}`} cx={x} cy={y} rx="4" ry="9" transform={`rotate(${340 - i * 19 + 90 + 30} ${x} ${y})`} />;
        })}
        {/* Ꞩ — a serif S crossed by an oblique stroke (the Spenn sign) */}
        <text x="50" y="69" textAnchor="middle" fontFamily="'Playfair Display', Georgia, 'Times New Roman', serif" fontWeight={700} fontSize={50}>S</text>
        <rect x="47.5" y="25" width="5" height="50" rx="2" transform="rotate(32 50 50)" />
      </g>
    </svg>
  );
}
