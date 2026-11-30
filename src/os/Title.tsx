import { useEffect, useState } from 'react';
import harbourArt from '../assets/lockscreen.webp';
import { Icon, PennEmblem } from '../ui/Icons';
import { prefs, useGame } from './game';

const FEATURES = [
  { icon: 'trend', label: 'Trade Stocks' },
  { icon: 'crown', label: 'Build Your Fortune' },
  { icon: 'building', label: 'Own Luxury Assets' },
  { icon: 'people', label: 'Compete Monthly' },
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
  const [guestBusy, setGuestBusy] = useState(false);
  const goGuest = async () => {
    if (mode !== 'online') { prefs.set('guestIntent', true); switchMode('online', 'signin'); return; }
    if (!online) return;
    setGuestBusy(true);
    const r = await online.signInGuest();
    setGuestBusy(false);
    if (!r.ok) { setStep('email'); setMsg({ ok: false, text: r.message }); }
  };
  // Arrived here from the offline title via "Play as guest": sign in straight away.
  useEffect(() => {
    if (mode === 'online' && online?.status === 'signedOut' && prefs.get('guestIntent', false)) { prefs.set('guestIntent', false); goGuest(); }
  }, [mode, online?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <div className="title">
      <div className="title-bg"><img src={harbourArt} alt="" className="title-art" draggable={false} /></div>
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
          <button className="btn-ghost" onClick={goGuest} disabled={guestBusy}>{guestBusy ? 'Opening the gates…' : 'Play as guest (no email)'}</button>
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
          <span className="note" style={{ color: 'var(--ink-2)' }}>No password needed. New citizens get an account automatically. Spenn is fictional — no real money, ever.</span>
          <button type="button" className="btn-ghost" onClick={goGuest} disabled={guestBusy}>{guestBusy ? 'Opening the gates…' : 'Play as guest instead'}</button>
          <button type="button" className="link-btn" onClick={() => { setStep('menu'); setMsg(null); }}>Back</button>
        </form>
      )}
      <div className="studio">A TINY MANA STUDIOS GAME</div>
    </div>
  );
}
