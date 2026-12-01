import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { COMPANY_BY_TICKER, formatPenn, listedDefs, playerNetWorth, RUMOR_RULES, RUMOR_TEMPLATES, type NewsArticle } from '../engine';
import { useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { AppHeader, timeAgo } from '../ui/common';

const theme = {
  '--app-bg': '#07101f', '--app-accent': '#5b8cff', '--app-accent-ink': '#fff', '--app-muted': '#8fa3c7',
  '--app-card': 'rgba(91,140,255,0.08)', '--app-card-2': 'rgba(91,140,255,0.16)', '--app-line': 'rgba(255,255,255,0.08)', '--sheet-bg': '#0c1830',
} as CSSProperties;

const ERR: Record<string, string> = {
  daily_limit: `You can spread ${RUMOR_RULES.perDay} rumours per market day.`, ticker_cooldown: 'Someone just spread a rumour about that stock — give it an hour.',
  insufficient_funds: 'Not enough buying power.', unknown_ticker: 'Pick a listed company.', online_only: 'Jotter is part of the online Republic.', no_citizen: 'Finish your Citizen ID first.',
};

export default function Jotter(_: AppProps) {
  const { mode, state, actions, now } = useGame();
  const nav = useNav();
  const [feed, setFeed] = useState<{ posts: NewsArticle[]; myToday: number } | null>(null);
  const [q, setQ] = useState('');
  const [ticker, setTicker] = useState<string | null>(null);
  const [tpl, setTpl] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = () => actions.jotterFeed().then(setFeed).catch(() => {});
  useEffect(() => { load(); }, [state.market.tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const listed = listedDefs(state.market);
  const matches = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    return listed.filter((c) => c.ticker.toLowerCase().startsWith(n) || c.name.toLowerCase().includes(n)).slice(0, 6);
  }, [q, listed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = ticker ? COMPANY_BY_TICKER[ticker] : null;
  const cash = playerNetWorth(state).cash;
  const left = Math.max(0, RUMOR_RULES.perDay - (feed?.myToday ?? 0));
  const preview = (i: number) => RUMOR_TEMPLATES[i].text.replace('{product}', c?.products[0] ?? 'its flagship product');

  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title={<span>Jotter</span>} sub={<p className="note" style={{ padding: '0 18px', margin: '-6px 0 0' }}>Penn Street gossip. Unverified, by definition.</p>} />
      {mode !== 'online' ? (
        <div className="section"><div className="card">Jotter is part of the online Republic: spread rumours that real citizens trade on. Sign in or play as a guest to join in.</div></div>
      ) : (
        <div className="section" style={{ marginTop: 0 }}>
          <div className="card">
            <h2 style={{ margin: '0 0 8px', fontSize: '1.05em' }}>Spread a rumour</h2>
            {c ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span><strong>{c.ticker}</strong> <span className="note">{c.name}</span></span>
                <button className="btn small secondary" onClick={() => { setTicker(null); setQ(''); }}>Change</button>
              </div>
            ) : (
              <>
                <label className="sr-only" htmlFor="jt-q">Company</label>
                <input id="jt-q" className="input" placeholder="Which company? (ticker or name)" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
                {matches.length > 0 && (
                  <ul className="list" style={{ marginTop: 6 }}>{matches.map((m) => (
                    <li key={m.ticker}><button className="row" onClick={() => { setTicker(m.ticker); setMsg(null); }}><strong>{m.ticker}</strong><span className="grow note" style={{ marginLeft: 8 }}>{m.name}</span></button></li>
                  ))}</ul>
                )}
              </>
            )}
            <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
              <legend className="note" style={{ marginBottom: 6 }}>What are people saying?</legend>
              <div style={{ display: 'grid', gap: 6 }}>
                {RUMOR_TEMPLATES.map((t, i) => (
                  <label key={i} className="row" style={{ cursor: 'pointer', padding: '8px 10px', borderRadius: 10, background: tpl === i ? 'var(--app-card-2)' : undefined }}>
                    <input type="radio" name="jt-tpl" checked={tpl === i} onChange={() => setTpl(i)} />
                    <span className="grow">{c ? `${c.name} faces ` : ''}{preview(i)}</span>
                    <span className={t.up ? 'up' : 'down'} aria-label={t.up ? 'bullish' : 'bearish'}>{t.up ? '▲' : '▼'}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="note" style={{ margin: '6px 0 10px' }}>Costs {formatPenn(RUMOR_RULES.cost, { whole: true })}. Rumours nudge the price briefly, then fade within the hour; your name goes on it in the Jottonia Times. {left} of {RUMOR_RULES.perDay} left today.</p>
            {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
            <button className="btn" disabled={!c || busy || left === 0 || cash < RUMOR_RULES.cost} onClick={async () => {
              if (!c) return;
              setBusy(true); setMsg(null);
              const r = await actions.postRumor(c.ticker, tpl).catch((e: Error) => ({ ok: false, error: e.message }));
              setBusy(false);
              if (r.ok) { setMsg({ ok: true, text: 'Posted. It hits the wires within a minute.' }); setTicker(null); setQ(''); load(); }
              else setMsg({ ok: false, text: ERR[r.error ?? ''] ?? r.error ?? 'Could not post.' });
            }}>{busy ? 'Posting…' : `Spread it · ${formatPenn(RUMOR_RULES.cost, { whole: true })}`}</button>
          </div>
        </div>
      )}

      <div className="section">
        <h2 className="section-title">The buzz</h2>
        {!feed || feed.posts.length === 0 ? <div className="note">{mode === 'online' ? 'Quiet on Penn Street. Be the first to stir things up.' : 'Nothing here in the offline demo.'}</div> : (
          <ul className="list">{feed.posts.map((a) => (
            <li key={a.id}><button className="row" onClick={() => nav.go(`/app/times/article/${a.id}`)}>
              <span className="grow">
                <span className="t1" style={{ display: 'block', whiteSpace: 'normal' }}>{a.headline.replace(/^Jotter buzz: /, '')}</span>
                <span className="t2" style={{ display: 'block' }}><span className="pill rumor" style={{ fontSize: 9, padding: '1px 6px' }}>RUMOR</span> {a.tickers[0]} · {timeAgo(a.at, now)}</span>
              </span>
            </button></li>
          ))}</ul>
        )}
      </div>
    </div>
  );
}
