import { Icon, PennEmblem } from '../ui/Icons';

/** Original skyline silhouette for the title screen (navy/gold direction). */
function Skyline() {
  const towers = [
    [0, 62, 18], [20, 48, 14], [36, 70, 20], [58, 40, 12], [72, 78, 16], [90, 55, 22], [114, 66, 14],
    [130, 30, 10], [142, 84, 18], [162, 52, 16], [180, 74, 12], [194, 44, 20], [216, 96, 22], [240, 60, 16],
    [258, 120, 20], [280, 72, 14], [296, 58, 18], [316, 90, 16], [334, 46, 14], [350, 68, 20],
  ];
  return (
    <svg viewBox="0 0 370 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b2d5a" /><stop offset="1" stopColor="#070d22" /></linearGradient>
        <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7c56a" stopOpacity="0.55" /><stop offset="1" stopColor="#f7c56a" stopOpacity="0" /></linearGradient>
      </defs>
      <path d="M0 150 Q60 120 120 140 T240 130 T370 140 V160 H0Z" fill="#2a2450" opacity="0.8" />
      <g fill="#0c1430">
        {towers.map(([x, h, w], i) => <rect key={i} x={x} y={160 - h} width={w} height={h} />)}
        <path d="M262 40 l6 -14 6 14 z" />
      </g>
      <g fill="#ffd27a">
        {towers.flatMap(([x, h, w], i) => Array.from({ length: Math.floor(h / 9) }).map((_, j) =>
          ((i * 7 + j * 3) % 4 !== 0) ? <rect key={`${i}-${j}`} x={x + 3 + ((j * 5) % Math.max(2, w - 6))} y={160 - h + 5 + j * 9} width="2" height="3" opacity={0.55 + ((i + j) % 3) * 0.15} /> : null))}
      </g>
      <rect x="0" y="160" width="370" height="100" fill="url(#water)" />
      <rect x="40" y="160" width="290" height="70" fill="url(#glow)" opacity="0.5" />
      <g stroke="#ffd27a" strokeOpacity="0.35">
        {Array.from({ length: 14 }).map((_, i) => <line key={i} x1={60 + i * 18} x2={72 + i * 18} y1={168 + (i % 5) * 9} y2={168 + (i % 5) * 9} />)}
      </g>
      <g transform="translate(250 196)" fill="#e9ecf5">
        <path d="M0 10 h70 l-8 9 h-56z" /><path d="M14 10 v-7 h34 l8 7z" opacity="0.85" />
      </g>
    </svg>
  );
}

const FEATURES = [
  { icon: 'trend', label: 'Trade Stocks' },
  { icon: 'crown', label: 'Build Your Fortune' },
  { icon: 'building', label: 'Own Luxury Assets' },
  { icon: 'people', label: 'Compete Weekly' },
  { icon: 'laurel', label: 'Earn Lasting Fame' },
];

export function Title({ onCitizen }: { onCitizen: () => void }) {
  return (
    <div className="title">
      <div className="title-bg"><Skyline /></div>
      <PennEmblem size={64} />
      <div className="eyebrow">THE REPUBLIC OF</div>
      <div className="republic" role="heading" aria-level={2}>JOTTONIA</div>
      <h1 className="logo">JotOS</h1>
      <div className="tag">THE INVESTOR&rsquo;S REPUBLIC</div>
      <div className="rule" />
      <div className="motto">In Gold We Trust</div>
      <div className="features" role="list">
        {FEATURES.map((f) => (
          <div key={f.label} role="listitem"><Icon name={f.icon} size={26} weight={1.5} style={{ color: 'var(--gold-400)' }} />{f.label}</div>
        ))}
      </div>
      <div className="cta">
        <span className="demo-flag" style={{ alignSelf: 'center' }}>Local demo · noncompetitive</span>
        <button className="btn-gold" onClick={onCitizen}>Become a Citizen</button>
        <button className="btn-ghost" disabled aria-describedby="signin-note">Sign In</button>
        <span id="signin-note" className="note" style={{ color: 'var(--ink-2)' }}>Online accounts &amp; multiplayer arrive in Phase 2.</span>
      </div>
      <div className="studio">A TINY MANA STUDIOS GAME</div>
    </div>
  );
}
