import { useState } from 'react';
import { Icon, PennEmblem } from '../ui/Icons';
import { useGame } from './game';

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

export function Title({ onLocalDemo }: { onLocalDemo: () => void }) {
  const { mode, online, switchMode, intent } = useGame();
  const [step, setStep] = useState<'menu' | 'email'>(mode === 'online' && intent === 'signin' ? 'email' : 'menu');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const goOnline = () => (mode === 'online' ? setStep('email') : switchMode('online', 'signin'));
  const goDemo = () => (mode === 'local' ? onLocalDemo() : switchMode('local', 'demo'));
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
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
      {step === 'menu' ? (
        <div className="cta">
          <button className="btn-gold" onClick={goOnline}>Become a Citizen</button>
          <button className="btn-ghost" onClick={goOnline}>Sign In</button>
          <button className="link-btn" onClick={goDemo}>or try the offline demo (noncompetitive)</button>
        </div>
      ) : (
        <form className="cta" onSubmit={async (e) => {
          e.preventDefault();
          if (!validEmail || !online) return;
          setSending(true);
          const r = await online.sendLink(email);
          setSending(false);
          setMsg({ ok: r.ok, text: r.message });
        }}>
          <label htmlFor="email" style={{ textAlign: 'left', fontWeight: 600 }}>Your email</label>
          <input id="email" className="input" type="email" autoComplete="email" inputMode="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus
            style={{ background: 'rgba(8,12,26,0.7)', color: 'var(--ink)', borderColor: 'var(--gold-600)' }} />
          {msg && <div role="status" className="note" style={{ color: msg.ok ? 'var(--gold-300)' : 'var(--down)', textAlign: 'left' }}>{msg.text}</div>}
          <button className="btn-gold" type="submit" disabled={!validEmail || sending}>{sending ? 'Sending…' : msg?.ok ? 'Send again' : 'Email me a sign-in link'}</button>
          <span className="note" style={{ color: 'var(--ink-2)' }}>No password needed. New citizens get an account automatically. Penn is fictional — no real money, ever.</span>
          <button type="button" className="link-btn" onClick={() => { setStep('menu'); setMsg(null); }}>Back</button>
        </form>
      )}
      <div className="studio">A TINY MANA STUDIOS GAME</div>
    </div>
  );
}
