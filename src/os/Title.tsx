import { useEffect, useRef, useState } from 'react';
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
  const [step, setStep] = useState<'menu' | 'signin' | 'signup'>(mode === 'online' && (intent === 'signin' || intent === 'signup') ? intent : 'menu');
  const [email, setEmail] = useState('');
  const [phase, setPhase] = useState<'email' | 'pin'>('email');
  const [confirmPin, setConfirmPin] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const goOnline = (to: 'signin' | 'signup') => { setMsg(null); setPhase('email'); setConfirmPin(null); if (mode === 'online') setStep(to); else switchMode('online', to); };
  const goDemo = () => (mode === 'local' ? onLocalDemo() : switchMode('local', 'demo'));
  const [guestBusy, setGuestBusy] = useState(false);
  const goGuest = async () => {
    if (mode !== 'online') { prefs.set('guestIntent', true); switchMode('online', 'signin'); return; }
    if (!online) return;
    setGuestBusy(true);
    const r = await online.signInGuest();
    setGuestBusy(false);
    if (!r.ok) { setStep('signin'); setMsg({ ok: false, text: r.message }); }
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
          <button className="btn-gold" onClick={() => goOnline('signup')}>Become a Citizen</button>
          <button className="btn-ghost" onClick={() => goOnline('signin')}>Sign In</button>
          <button className="btn-ghost" onClick={goGuest} disabled={guestBusy}>{guestBusy ? 'Opening the gates…' : 'Play as guest (no email)'}</button>
          <button className="link-btn" onClick={goDemo}>or try the offline demo (noncompetitive)</button>
        </div>
      ) : (
        <div className="cta">
          {phase === 'email' ? (
            <form className="cta" style={{ width: '100%', padding: 0 }} onSubmit={(e) => { e.preventDefault(); if (validEmail) { setPhase('pin'); setMsg(null); } }}>
              <h2 className="pin-title">{step === 'signup' ? 'Become a citizen' : 'Welcome back'}</h2>
              <label htmlFor="email" style={{ textAlign: 'left', fontWeight: 600 }}>Email</label>
              <input id="email" className="input title-input" type="email" autoComplete="email" inputMode="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
              {msg && <div role="status" className="note" style={{ color: msg.ok ? 'var(--gold-300)' : 'var(--down)', textAlign: 'left' }}>{msg.text}</div>}
              <button className="btn-gold" type="submit" disabled={!validEmail}>Continue</button>
              <button type="button" className="link-btn" onClick={() => { setStep(step === 'signup' ? 'signin' : 'signup'); setMsg(null); }}>
                {step === 'signup' ? 'Already a citizen? Sign in' : 'New here? Become a citizen'}
              </button>
              <span className="note" style={{ color: 'var(--ink-2)' }}>No emails, no links — your email plus a 6-digit passcode, like your phone. Spenn is fictional: no real money, ever.</span>
              <button type="button" className="btn-ghost" onClick={goGuest} disabled={guestBusy}>{guestBusy ? 'Opening the gates…' : 'Play as guest instead'}</button>
              <button type="button" className="link-btn" onClick={() => { setStep('menu'); setMsg(null); }}>Back</button>
            </form>
          ) : (
            <PinPad
              key={`${step}-${confirmPin === null ? 'a' : 'b'}-${attempt}`}
              title={step === 'signin' ? 'Enter Passcode' : confirmPin === null ? 'Create a Passcode' : 'Confirm Passcode'}
              subtitle={email.trim()}
              busy={sending}
              error={msg && !msg.ok ? msg.text : null}
              onCancel={() => { setPhase('email'); setConfirmPin(null); setMsg(null); }}
              onComplete={async (code) => {
                if (!online) return;
                if (step === 'signup' && confirmPin === null) { setConfirmPin(code); setMsg(null); return; }
                if (step === 'signup' && confirmPin !== code) { setConfirmPin(null); setMsg({ ok: false, text: 'Passcodes didn’t match. Try again.' }); setAttempt((n) => n + 1); return; }
                setSending(true);
                const r = step === 'signup' ? await online.pinSignUp(email, code) : await online.pinSignIn(email, code);
                setSending(false);
                setMsg({ ok: r.ok, text: r.message });
                if (!r.ok) { setConfirmPin(null); setAttempt((n) => n + 1); }
              }}
              footer={step === 'signin' ? 'Forgot your passcode? Ask the game’s owner during the beta.' : 'You’ll use this passcode to sign in on any device.'}
            />
          )}
        </div>
      )}
      <div className="studio">A TINY MANA STUDIOS GAME · <span className="beta-pill">FRIENDS BETA</span></div>
    </div>
  );
}

/** Phone-style passcode screen: six dots and a round keypad. Physical keyboards work too (digits, Backspace, Escape). */
export function PinPad({ title, subtitle, onComplete, onCancel, busy, error, footer }: {
  title: string; subtitle?: string; onComplete: (code: string) => void; onCancel: () => void; busy?: boolean; error?: string | null; footer?: string;
}) {
  const [code, setCode] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = box.current?.closest('.title') as HTMLElement | null;
    if (!host) return;
    host.scrollTop = 0;
    const prev = host.style.overflowY;
    host.style.overflowY = 'hidden';
    return () => { host.style.overflowY = prev; };
  }, []);
  const press = (d: string) => {
    if (busy) return;
    setCode((c) => {
      if (c.length >= 6) return c;
      const next = c + d;
      if (next.length === 6) setTimeout(() => onComplete(next), 120);
      return next;
    });
  };
  const back = () => !busy && setCode((c) => c.slice(0, -1));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const keys: [string, string][] = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ']];
  return (
    <div className="pinpad" role="group" aria-label={title} ref={box}>
      <h2 className="pin-title" tabIndex={-1} data-autofocus>{title}</h2>
      {subtitle && <div className="pin-sub">{subtitle}</div>}
      <div className={`pin-dots${error ? ' shake' : ''}`} aria-live="polite" aria-label={`${code.length} of 6 digits entered`}>
        {Array.from({ length: 6 }, (_, i) => <span key={i} className={i < code.length ? 'on' : ''} />)}
      </div>
      <div className="pin-msg" role="status">{busy ? 'Checking…' : error ?? '\u00a0'}</div>
      <div className="pin-keys">
        {keys.map(([d, l]) => (
          <button key={d} type="button" className="pin-key" onClick={() => press(d)} aria-label={d} disabled={busy}>
            <span className="d">{d}</span><span className="l">{l}</span>
          </button>
        ))}
        <button type="button" className="pin-key text" onClick={onCancel}>Cancel</button>
        <button type="button" className="pin-key" onClick={() => press('0')} aria-label="0" disabled={busy}><span className="d">0</span></button>
        <button type="button" className="pin-key text" onClick={back} aria-label="Delete" disabled={busy || !code.length}>Delete</button>
      </div>
      {footer && <p className="pin-foot">{footer}</p>}
    </div>
  );
}
