import { COMPANIES, JOT12, dayChange, formatPenn, playerNetWorth } from '../engine';
import { Change } from '../ui/common';
import { PennEmblem } from '../ui/Icons';
import { useGame } from './game';
import { useNav } from './nav';

/** Desktop-only side panels around the phone. Never required for play. */
export function BriefingPanel() {
  const { state, mode } = useGame();
  const p = state.player;
  const steps = [
    { k: 'read_news', label: 'Read a story in the Jottonia Times' },
    { k: 'trade', label: 'Make a trade on Robin U' },
    { k: 'buy_chain', label: 'Buy a 24-Karat Gold Chain' },
    { k: 'rich_list', label: 'Check the Rich List' },
  ];
  return (
    <aside className="panel" aria-label="Citizen briefing">
      <PennEmblem size={44} />
      <h3>Citizen Briefing</h3>
      <p className="note" style={{ marginTop: 0 }}>Your first day in the Investor&rsquo;s Republic.</p>
      {steps.map((s) => {
        const done = !!p?.tutorial[s.k];
        return <div key={s.k} className={`check ${done ? 'done' : ''}`}><span className="box" aria-hidden="true">{done ? '✓' : ''}</span>{s.label}<span className="sr-only">{done ? ' (done)' : ' (to do)'}</span></div>;
      })}
      {p && <p className="note" style={{ marginTop: 14 }}>Net worth <strong className="num" style={{ color: 'var(--gold-300)' }}>{formatPenn(playerNetWorth(state).total)}</strong> · Fame <strong>{p.fame}</strong></p>}
      {mode === 'online'
        ? <p className="note"><span className="online-flag">Online season</span> One shared market with real citizens. Your progress is saved on the server.</p>
        : <p className="note"><span className="demo-flag">Local demo</span> Progress is saved in this browser only. Rich List rivals are simulated.</p>}
      <p className="note"><a href="../" style={{ color: 'var(--gold-400)' }}>← Back to the JotOS website</a></p>
    </aside>
  );
}

export function TapePanel() {
  const { state } = useGame();
  const nav = useNav();
  return (
    <aside className="panel" aria-label="Market tape">
      <h3>Jot-12 Tape</h3>
      <p className="note" style={{ marginTop: 0 }}>{state.market.lastTickAt ? `Last tick ${new Date(state.market.lastTickAt).toLocaleTimeString()} · every ${Math.round(state.config.tickMs / 1000)}s` : 'Waiting for the market…'}</p>
      <div className="tape">
        {COMPANIES.filter((c) => JOT12.includes(c.ticker) && state.market.companies[c.ticker]).map((c) => {
          const ch = dayChange(state.market, c.ticker);
          return (
            <button key={c.ticker} onClick={() => nav.go(`/app/robinu/stock/${c.ticker}`)} style={{ display: 'contents', cursor: 'pointer', color: 'inherit', background: 'none', border: 0 }} aria-label={`${c.name}, open in Robin U`}>
              <span style={{ fontWeight: 700, textAlign: 'left' }}>{c.ticker}</span>
              <span className="num" style={{ textAlign: 'right' }}>{formatPenn(state.market.companies[c.ticker].price)}</span>
              <Change pct={ch.pct} />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
