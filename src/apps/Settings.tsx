import { useState, type ChangeEvent, type CSSProperties } from 'react';
import { CATALOG_BY_ID, DEMO_TICK_SPEEDS, ECONOMY_VERSION, formatPenn, sanitizeName, type PlayerSettings } from '../engine';
import { prefs, useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { HAS_LOCK_ART } from '../os/LockScreen';
import { DEFAULT_SPLASH, type SplashStyle } from '../os/Splash';
import { ART_WALLPAPERS } from '../os/artWallpapers';
import { clearCustomWallpaper, setCustomWallpaperFromFile, useCustomWallpaper } from '../os/wallpaper';
import { Avatar, AVATAR_COLORS, AVATAR_GLYPHS } from '../ui/Avatar';
import { AppHeader, Segmented, Sheet } from '../ui/common';

const theme = { '--app-bg': '#0d0f16', '--app-muted': '#8b91a3' } as CSSProperties;
const WALLPAPERS = [
  { id: 'gold-coast', name: 'Gold Coast Sunset' }, { id: 'navy-vault', name: 'Navy Vault' }, { id: 'mint', name: 'Mint Condition' },
  { id: 'midnight', name: 'Midnight Yacht' }, { id: 'bullion', name: 'Bullion' },
];

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="row" style={{ cursor: 'pointer' }}>
      <span className="grow"><span className="t1" style={{ display: 'block' }}>{label}</span>{hint && <span className="t2" style={{ display: 'block', whiteSpace: 'normal' }}>{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--gold-500)' }} />
    </label>
  );
}

export default function Settings(_: AppProps) {
  const { state, mode, actions, online } = useGame();
  const nav = useNav();
  const p = state.player!;
  const s = p.settings;
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'season' | null>(null);
  const [splash, setSplash] = useState<SplashStyle>(() => prefs.get<SplashStyle>('splash', DEFAULT_SPLASH));
  const set = <K extends keyof PlayerSettings>(k: K, v: PlayerSettings[K]) => { actions.updateSettings({ [k]: v } as Partial<PlayerSettings>).catch(() => {}); };
  const equipped = p.inventory.filter((i) => i.equipped).map((i) => CATALOG_BY_ID[i.itemId]?.name);
  const customWall = useCustomWallpaper();
  const [wallMsg, setWallMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [wallBusy, setWallBusy] = useState(false);
  const pickWallpaper = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setWallBusy(true);
    const r = await setCustomWallpaperFromFile(f);
    setWallBusy(false);
    setWallMsg(r.ok ? { ok: true, text: 'Your photo is now your wallpaper.' } : { ok: false, text: r.error ?? 'Could not use that photo.' });
    if (r.ok) set('wallpaper', 'custom');
  };

  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title="Citizen ID" />
      <div className="section" style={{ marginTop: 0 }}>
        <div className="id-card">
          <div className="rep">REPUBLIC OF JOTTONIA · CITIZEN ID</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 12, position: 'relative', zIndex: 1 }}>
            <Avatar avatar={p.avatar} size={64} label={`${p.displayName}'s emblem`} />
            <div style={{ minWidth: 0 }}>
              <div className="name">{p.displayName}</div>
              <div className="meta">No. {p.citizenNo} · ★ {p.fame} fame</div>
              <div className="meta">Citizen since {new Date(p.joinedAt).toLocaleDateString()}</div>
            </div>
          </div>
          {equipped.length > 0 && <div className="meta" style={{ marginTop: 10, position: 'relative', zIndex: 1 }}>Wearing: {equipped.join(', ')}</div>}
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn secondary" onClick={() => setEditing(true)}>Edit profile</button>
        </div>
      </div>

      <div className="section">
        <h2 className="section-title">Title</h2>
        <div className="chips" style={{ padding: 0, flexWrap: 'wrap' }}>
          {p.titles.map((t) => <button key={t} className="chip" aria-pressed={p.activeTitle === t} onClick={() => actions.updateProfile({ activeTitle: t })}>{t}</button>)}
        </div>
        <p className="note">Titles are lifetime cosmetic rewards. They never affect money or starting capital.</p>
      </div>

      <div className="section">
        <h2 className="section-title">Appearance &amp; accessibility</h2>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Wallpaper</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 8 }}>
            {WALLPAPERS.map((w) => (
              <button key={w.id} className={`wall-${w.id}`} aria-label={w.name} aria-pressed={s.wallpaper === w.id} onClick={() => set('wallpaper', w.id)}
                style={{ aspectRatio: '0.5', borderRadius: 10, border: s.wallpaper === w.id ? '2px solid var(--gold-400)' : '1px solid var(--line)', cursor: 'pointer' }} />
            ))}
            {ART_WALLPAPERS.map((w) => (
              <button key={w.id} aria-label={w.name} aria-pressed={s.wallpaper === w.id} onClick={() => set('wallpaper', w.id)}
                style={{ aspectRatio: '0.5', borderRadius: 10, background: `#05060f center / cover no-repeat url(${w.url})`, border: s.wallpaper === w.id ? '2px solid var(--gold-400)' : '1px solid var(--line)', cursor: 'pointer' }} />
            ))}
            <label aria-label={customWall ? 'Use your photo as wallpaper' : 'Choose a photo for your wallpaper'}
              style={{ aspectRatio: '0.5', borderRadius: 10, border: s.wallpaper === 'custom' ? '2px solid var(--gold-400)' : '1px dashed var(--gold-600)', cursor: 'pointer',
                display: 'grid', placeItems: 'center', background: customWall ? `center / cover url(${customWall})` : 'rgba(255,255,255,0.05)', color: 'var(--gold-400)', fontSize: 22 }}
              onClick={(e) => { if (customWall) { e.preventDefault(); set('wallpaper', 'custom'); } }}>
              {!customWall && (wallBusy ? '…' : '+')}
              <input type="file" accept="image/*" className="sr-only" data-wallpaper-input onChange={pickWallpaper} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
            <label className="btn small secondary" style={{ cursor: 'pointer' }}>
              {customWall ? 'Change photo…' : 'Use your own photo…'}
              <input type="file" accept="image/*" className="sr-only" onChange={pickWallpaper} />
            </label>
            {customWall && <button className="btn small secondary" onClick={() => { clearCustomWallpaper(); if (s.wallpaper === 'custom') set('wallpaper', 'gold-coast'); setWallMsg(null); }}>Remove photo</button>}
          </div>
          {wallMsg && <p role="status" className="note" style={{ color: wallMsg.ok ? 'var(--up)' : 'var(--down)' }}>{wallMsg.text}</p>}
          <p className="note">Your photo stays on this device — it is never uploaded or shown to other citizens.</p>
          <div style={{ fontWeight: 600, margin: '16px 0 8px' }} id="ts">Text size</div>
          <Segmented label="Text size" value={String(s.textScale)} onChange={(v) => set('textScale', Number(v))}
            options={[{ value: '0.9', label: 'A−' }, { value: '1', label: 'A' }, { value: '1.15', label: 'A+' }, { value: '1.3', label: 'A++' }]} />
          <div style={{ fontWeight: 600, margin: '16px 0 8px' }}>Reduce motion</div>
          <Segmented label="Reduce motion" value={s.reducedMotion} onChange={(v) => set('reducedMotion', v)}
            options={[{ value: 'system', label: 'System' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
          <div style={{ fontWeight: 600, margin: '16px 0 8px' }}>Start screen</div>
          <Segmented label="Boot splash" value={splash} onChange={(v) => { setSplash(v); prefs.set('splash', v); }}
            options={[...(HAS_LOCK_ART ? [{ value: 'lock' as SplashStyle, label: 'Lock' }] : []), { value: 'neon', label: 'Neon' }, { value: 'orbit', label: 'Orbit' }, { value: 'emerald', label: 'Emerald' }, { value: 'off', label: 'Off' }]} />
        </div>
      </div>

      <div className="section">
        <h2 className="section-title">Notifications</h2>
        <div className="card" style={{ paddingTop: 0, paddingBottom: 0 }}>
          <Toggle label="Order fills" checked={s.notifyFills} onChange={(v) => set('notifyFills', v)} />
          <Toggle label="Dividends" checked={s.notifyDividends} onChange={(v) => set('notifyDividends', v)} />
          <Toggle label="Major news" hint="Only for stocks you hold or watch, plus economy-wide stories." checked={s.notifyNews} onChange={(v) => set('notifyNews', v)} />
          <Toggle label="Banners" hint="Show alerts at the top of the screen. Inbox always keeps them." checked={s.banners} onChange={(v) => set('banners', v)} />
          <Toggle label="Daily market brief" hint="One summary of the Jot market each market day." checked={s.notifyBrief !== false} onChange={(v) => set('notifyBrief', v)} />
          <Toggle label="Round ending reminder" hint="One heads-up 24 hours before the monthly reset." checked={s.notifySeason !== false} onChange={(v) => set('notifySeason', v)} />
          <Toggle label="Rank alerts" hint="When you climb, take #1, or enter/leave the promotion or relegation zone. At most one every 30 minutes." checked={s.notifyRank !== false} onChange={(v) => set('notifyRank', v)} />
          <Toggle label="Quiet hours (10pm–8am)" checked={s.quietHours} onChange={(v) => set('quietHours', v)} />
        </div>
        <p className="note">No streaks, no guilt. Every alert reflects a real event in the simulation.</p>
      </div>

      <div className="section">
        <h2 className="section-title">Friends Beta <span className="beta-pill" style={{ marginLeft: 6, verticalAlign: 'middle' }}>BETA</span></h2>
        <p className="note" style={{ marginTop: 0 }}>JotOS is in a Friends Beta: things may change, break or be reset while we tune the game. Spenn stays fictional. Spotted a bug or have an idea? Tell us — it goes straight to the developers.</p>
        <FeedbackButton />
      </div>

      <div className="section">
        <h2 className="section-title">Rules &amp; help</h2>
        {[
          ['How rounds work', 'Each round lasts a calendar month and ends at midnight on the 1st, America/Los_Angeles time (the home screen shows the countdown in your local time). The Ꞩ you gain or lose each round adds up on the Top 100 All-Time BallerJottonians. At the cutoff, everything is valued at the last market prices, results are archived and trophies awarded. Then every citizen starts again with the same Ꞩ1,000,000. Achievements, titles and history are permanent; money, stocks and possessions are not.'],
          ['How prices move', 'Prices change every market tick from a mix of market mood, sector trends, company news, random noise and (bounded) trading pressure. News and price moves come from the same timeline. Earnings dates are published; outcomes are not. No strategy is guaranteed to win.'],
          ['How trades execute', 'Market orders fill instantly against a simulated dealer: buys at the ask, sells at the bid, plus size-based slippage and a 0.1% fee (min Ꞩ1). Big orders move the price against you, so you cannot pump a stock for profit. Trading pauses briefly after extreme moves.'],
          ['How net worth is valued', 'Net worth = cash + shares × current mid price + possessions at resale value − debts. Fame is a separate score and is never money.'],
          ['How fame works', 'Fame comes from possessions you own this season. Duplicates grant half the previous copy. Selling an item removes the fame it granted.'],
          ['Privacy', 'In this local demo, everything stays in this browser. Nothing is sent to a server. Spenn is fictional with no real-world value; there is no cash-out and nothing to buy with real money.'],
        ].map(([q, a]) => (
          <details key={q} className="card" style={{ marginBottom: 8 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{q}</summary>
            <p className="note" style={{ marginBottom: 0 }}>{a}</p>
          </details>
        ))}
      </div>

      {mode === 'online' ? (
      <div className="section">
        <h2 className="section-title">Account</h2>
        <div className="card">
          <p style={{ marginTop: 0 }}>{online?.isGuest && !online.email ? <>Playing as a <strong>guest</strong></> : <>Signed in{online?.email ? <> as <strong>{online.email}</strong></> : null}</>}. You&rsquo;re in the <strong>online season</strong> — one shared market with real citizens, run by the Republic&rsquo;s servers.</p>
          {online?.isGuest && !online.email ? <GuestEmail /> : <ChangePin />}
          <p className="note">Economy {ECONOMY_VERSION} · Starting grant {formatPenn(state.config.startingCash, { whole: true })} · Market tick every {Math.round(state.config.tickMs / 1000)}s</p>
          <button className="btn secondary" onClick={() => setConfirm('reset')}>Sign out</button>
        </div>
      </div>
      ) : (
      <div className="section">
        <h2 className="section-title">Local demo tools</h2>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Market speed</div>
          <Segmented label="Market speed" value={String(state.config.tickMs)} onChange={(v) => actions.setTickMs?.(Number(v))}
            options={DEMO_TICK_SPEEDS.map((d) => ({ value: String(d.tickMs), label: d.label }))} />
          <p className="note">Production proposal: one tick per 60 seconds. Faster speeds are for trying the demo.</p>
          <button className="btn secondary" onClick={() => setConfirm('season')}>End this round now (preview rollover)</button>
          <button className="btn danger" style={{ marginTop: 8 }} onClick={() => setConfirm('reset')}>Erase local data</button>
          <p className="note">Economy {ECONOMY_VERSION} · Starting grant {formatPenn(state.config.startingCash, { whole: true })} · Seed hidden in online play</p>
        </div>
      </div>
      )}
      <div className="section">
        <h2 className="section-title">Credits</h2>
        <div className="card" style={{ textAlign: 'center', border: '1px solid rgba(236,201,118,0.35)' }}>
          <div className="rep" style={{ color: 'var(--gold-400)', letterSpacing: '0.12em' }}>IN HONOUR OF</div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 700, margin: '6px 0 4px' }}>Jahn Otto Andersen</div>
          <div className="note" style={{ marginTop: 0 }}>Creator of the original Jottonia</div>
          <p className="note">JotOS is a love letter to the game that started it all. Thank you for building the Republic we grew up trading in.</p>
          <button className="btn small secondary" onClick={() => nav.go('/app/times/feature/andersen')}>Read “The Man Who Drew the Map” ›</button>
        </div>
      </div>
      <p className="note" style={{ padding: '0 18px', textAlign: 'center' }}>JotOS · A Tiny Mana Studios game · All names provisional</p>

      {editing && <EditProfile onClose={() => setEditing(false)} />}
      {confirm && (
        <Sheet onClose={() => setConfirm(null)} label="Confirm">
          <h2 style={{ marginTop: 0 }}>{confirm === 'reset' ? (mode === 'online' ? 'Sign out?' : 'Erase everything?') : 'End this round now?'}</h2>
          <p className="note">{confirm === 'reset'
            ? (mode === 'online' ? (online?.isGuest && !online.email ? 'You’re playing as a guest without an email. If you sign out, this citizen can’t be recovered — add your email first to keep it.' : 'Your citizen and portfolio stay safe on the server. Sign back in any time with your email and passcode.') : 'This deletes your citizen, history and the local market from this browser. It cannot be undone.')
            : 'Demo only: closes the current round immediately, archives your results and starts a fresh round with equal capital. The next round still ends at the real month-end cutoff.'}</p>
          <button className={`btn ${confirm === 'reset' ? 'danger' : ''}`} onClick={() => {
            if (confirm === 'reset') { actions.reset(); window.location.hash = '/'; } else actions.forceEndSeason?.();
            setConfirm(null);
          }}>{confirm === 'reset' ? (mode === 'online' ? 'Sign out' : 'Erase local data') : 'End round'}</button>
          <button className="btn secondary" style={{ marginTop: 8 }} onClick={() => setConfirm(null)}>Cancel</button>
        </Sheet>
      )}
    </div>
  );
}

const APP_VERSION = `${import.meta.env.VITE_COMMIT ?? 'dev'} · economy ${ECONOMY_VERSION}`;

function FeedbackButton() {
  const { actions, mode, state } = useGame();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'bug' | 'idea' | 'other'>('bug');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ERR: Record<string, string> = { rate_limited: 'Thanks — that’s a lot of feedback for one hour! Try again a bit later.', bad_length: 'Write a few words (up to 2,000 characters).' };
  return (
    <>
      <button className="btn" onClick={() => { setOpen(true); setMsg(null); }}>Send feedback</button>
      {msg?.ok && <p role="status" className="note" style={{ color: 'var(--up)' }}>{msg.text}</p>}
      {open && (
        <Sheet onClose={() => setOpen(false)} label="Send feedback">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim().length < 3) return;
            setBusy(true);
            const r = await actions.sendFeedback(kind, text.trim(), {
              route: window.location.hash, mode, version: APP_VERSION, tick: state.market.tick, round: state.season.id,
              ua: navigator.userAgent, viewport: `${window.innerWidth}x${window.innerHeight}`, citizen: state.player?.displayName ?? null,
            }).catch((err: Error) => ({ ok: false, error: err.message }));
            setBusy(false);
            if (r.ok) { setOpen(false); setText(''); setMsg({ ok: true, text: 'Thanks! Your feedback reached the developers.' }); }
            else setMsg({ ok: false, text: ERR[r.error ?? ''] ?? `Couldn’t send: ${r.error ?? 'unknown error'}` });
          }}>
            <h2 style={{ marginTop: 0 }}>Send feedback</h2>
            <Segmented label="Feedback type" value={kind} onChange={setKind} options={[{ value: 'bug', label: 'Bug' }, { value: 'idea', label: 'Idea' }, { value: 'other', label: 'Other' }]} />
            <label htmlFor="fb-text" style={{ display: 'block', fontWeight: 600, margin: '14px 0 6px' }}>{kind === 'bug' ? 'What happened? What did you expect?' : kind === 'idea' ? 'What would make JotOS better?' : 'Tell us anything'}</label>
            <textarea id="fb-text" className="input" rows={6} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} autoFocus style={{ resize: 'vertical', fontFamily: 'inherit' }} />
            <p className="note">We attach the screen you were on, your device type and the game version — never your email.</p>
            {msg && !msg.ok && <p role="alert" className="note" style={{ color: 'var(--down)' }}>{msg.text}</p>}
            <button className="btn" type="submit" disabled={busy || text.trim().length < 3}>{busy ? 'Sending…' : 'Send'}</button>
          </form>
        </Sheet>
      )}
    </>
  );
}

const PIN_RE = /^\d{6}$/;
const pinProps = { type: 'password', inputMode: 'numeric', maxLength: 6, placeholder: '6-digit passcode' } as const;

function GuestEmail() {
  const { online } = useGame();
  const [addr, setAddr] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr.trim()) && PIN_RE.test(pin);
  return (
    <form style={{ margin: '4px 0 12px' }} onSubmit={async (e) => {
      e.preventDefault();
      if (!valid || !online) return;
      setBusy(true);
      const r = await online.addEmail(addr, pin);
      setBusy(false);
      setMsg({ ok: r.ok, text: r.message });
    }}>
      <p className="note" style={{ marginTop: 0 }}>Guest accounts live in this browser. Add an email and a 6-digit passcode to keep your citizen and sign in on any device. No emails are sent.</p>
      <label htmlFor="guest-email" className="sr-only">Email</label>
      <input id="guest-email" className="input" type="email" autoComplete="email" placeholder="you@example.com" value={addr} onChange={(e) => setAddr(e.target.value)} style={{ marginBottom: 8 }} />
      <label htmlFor="guest-pin" className="sr-only">6-digit passcode</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input id="guest-pin" className="input num" {...pinProps} autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        <button className="btn small" type="submit" disabled={!valid || busy}>{busy ? '…' : 'Keep my account'}</button>
      </div>
      {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
    </form>
  );
}

function ChangePin() {
  const { online } = useGame();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!online?.email) return null;
  if (!open) return (
    <div style={{ marginBottom: 10 }}>
      <button className="btn small secondary" onClick={() => { setOpen(true); setMsg(null); }}>Change passcode</button>
      {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
    </div>
  );
  return (
    <form style={{ margin: '4px 0 12px', display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={async (e) => {
      e.preventDefault();
      if (!PIN_RE.test(pin)) return;
      setBusy(true);
      const r = await online.changePin(pin);
      setBusy(false);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) { setPin(''); setOpen(false); }
    }}>
      <label htmlFor="new-pin" className="sr-only">New 6-digit passcode</label>
      <input id="new-pin" className="input num" {...pinProps} placeholder="New 6-digit passcode" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ flex: 1 }} autoFocus />
      <button className="btn small" type="submit" disabled={!PIN_RE.test(pin) || busy}>{busy ? '…' : 'Save'}</button>
      <button className="btn small secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
      {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)', width: '100%' }}>{msg.text}</p>}
    </form>
  );
}

function EditProfile({ onClose }: { onClose: () => void }) {
  const { state, actions } = useGame();
  const p = state.player!;
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(p.displayName);
  const [glyph, setGlyph] = useState(p.avatar.glyph);
  const [color, setColor] = useState(p.avatar.color);
  const clean = sanitizeName(name);
  return (
    <Sheet onClose={onClose} label="Edit profile">
      <h2 style={{ marginTop: 0 }}>Edit profile</h2>
      <label htmlFor="ename" style={{ fontWeight: 600 }}>Display name</label>
      <input id="ename" className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} style={{ margin: '6px 0 14px' }} />
      <div className="avatar-grid" role="group" aria-label="Emblem">
        {AVATAR_GLYPHS.map((g) => <button key={g} aria-pressed={g === glyph} aria-label={g} onClick={() => setGlyph(g)}><Avatar avatar={{ glyph: g, color }} size={52} /></button>)}
      </div>
      <div className="swatches" role="group" aria-label="Colour">
        {AVATAR_COLORS.map((c) => <button key={c} aria-pressed={c === color} aria-label={`Colour ${c}`} style={{ background: c }} onClick={() => setColor(c)} />)}
      </div>
      {err && <p role="alert" className="note" style={{ color: 'var(--down)' }}>{err}</p>}
      <button className="btn" disabled={!clean} onClick={async () => {
        const r = await actions.updateProfile({ displayName: clean!, avatar: { glyph, color } });
        if (r.ok) onClose(); else setErr(r.error === 'name_taken' ? 'That name is already taken by another citizen.' : 'Please choose a different name.');
      }}>Save</button>
    </Sheet>
  );
}
