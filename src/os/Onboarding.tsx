import { useState } from 'react';
import { formatPenn, sanitizeName } from '../engine';
import { Avatar, AVATAR_COLORS, AVATAR_GLYPHS } from '../ui/Avatar';
import { PennEmblem } from '../ui/Icons';
import { useGame } from './game';

export function Onboarding({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { state, actions, mode } = useGame();
  const [step, setStep] = useState<'profile' | 'issued'>('profile');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [glyph, setGlyph] = useState('crown');
  const [color, setColor] = useState(AVATAR_COLORS[0]);
  const valid = sanitizeName(name) !== null;

  if (step === 'issued' && state.player) {
    const p = state.player;
    return (
      <div className="onboard" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ textAlign: 'center' }}><PennEmblem size={56} /></div>
        <h2 style={{ textAlign: 'center' }}>Welcome, Citizen.</h2>
        <div className="id-card" aria-label="Your Citizen ID">
          <div className="rep">REPUBLIC OF JOTTONIA · CITIZEN ID</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 12 }}>
            <Avatar avatar={p.avatar} size={64} />
            <div>
              <div className="name">{p.displayName}</div>
              <div className="meta">No. {p.citizenNo}</div>
              <div className="meta">Title: {p.activeTitle}</div>
            </div>
          </div>
        </div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="note">The Treasury has deposited your starting grant</div>
          <div style={{ fontSize: 34, fontWeight: 800, color: 'var(--gold-400)', margin: '6px 0' }} className="num">{formatPenn(state.config.startingCash, { whole: true })}</div>
          <div className="note">Read the news, trade on Robin U, buy something ridiculous on Jotazon, climb the Rich List. Each round lasts a month: at midnight on the 1st (Los Angeles time) everyone starts equal again — and your Ꞩ gained or lost counts toward the All-Time BallerJottonians.</div>
        </div>
        {mode === 'online'
          ? <p className="note" style={{ textAlign: 'center' }}><span className="online-flag">Online season</span><br />You&rsquo;re in the shared market with real citizens. Spenn is fictional and has no real-world value.</p>
          : <p className="note" style={{ textAlign: 'center' }}>This is a <strong>local, noncompetitive demo</strong>. Spenn is fictional and has no real-world value. Rivals on the Rich List are simulated.</p>}
        <button className="btn-gold" onClick={onDone}>Enter Jottonia</button>
      </div>
    );
  }

  return (
    <form className="onboard" onSubmit={async (e) => {
      e.preventDefault();
      if (!valid || busy) return;
      setBusy(true); setErr(null);
      try {
        const r = await actions.register(name, { glyph, color });
        if (r.ok) setStep('issued');
        else setErr(r.error === 'name_taken' ? 'Another citizen already uses that name. Try another.' : 'Please choose a different name (2–20 characters).');
      } catch (ex) {
        setErr(`Couldn't reach the Republic: ${(ex as Error).message}`);
      } finally { setBusy(false); }
    }}>
      <button type="button" className="back-btn" onClick={onCancel}>‹ Back</button>
      <div className="eyebrow" style={{ color: 'var(--gold-400)', letterSpacing: '0.2em', fontSize: 12, marginTop: 8 }}>CITIZENSHIP APPLICATION</div>
      <h2>Who are you going to be?</h2>
      <p className="note">Choose a display name and a look. Both can be changed later in Citizen ID.</p>
      <label htmlFor="cname" style={{ display: 'block', fontWeight: 600, margin: '18px 0 6px' }}>Display name</label>
      <input id="cname" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="nickname"
        placeholder="e.g. Baron von Bullion" aria-describedby="cname-hint" autoFocus />
      <div id="cname-hint" className="note" style={{ marginTop: 6 }}>2–20 characters. Visible to friends in a future online season.</div>
      <div style={{ fontWeight: 600, margin: '20px 0 4px' }} id="emblem-label">Emblem</div>
      <div className="avatar-grid" role="group" aria-labelledby="emblem-label">
        {AVATAR_GLYPHS.map((g) => (
          <button type="button" key={g} aria-pressed={g === glyph} aria-label={g} onClick={() => setGlyph(g)}>
            <Avatar avatar={{ glyph: g, color }} size={60} />
          </button>
        ))}
      </div>
      <div style={{ fontWeight: 600, margin: '0 0 8px' }} id="color-label">Colour</div>
      <div className="swatches" role="group" aria-labelledby="color-label">
        {AVATAR_COLORS.map((c) => <button type="button" key={c} aria-pressed={c === color} aria-label={`Colour ${c}`} style={{ background: c }} onClick={() => setColor(c)} />)}
      </div>
      {err && <p role="alert" className="note" style={{ color: 'var(--down)' }}>{err}</p>}
      <button className="btn-gold" type="submit" disabled={!valid || busy} style={{ width: '100%', opacity: valid ? 1 : 0.5 }}>{busy ? 'Issuing…' : 'Issue my Citizen ID'}</button>
    </form>
  );
}
