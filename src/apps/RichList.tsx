import { useEffect, useState, type CSSProperties } from 'react';
import { ACHIEVEMENTS, formatCountdown, formatPenn, formatPct, rank, type LeaderRow } from '../engine';
import { useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { Avatar } from '../ui/Avatar';
import { AppHeader, Segmented } from '../ui/common';
import { Icon } from '../ui/Icons';

const theme = {
  '--app-bg': 'linear-gradient(180deg,#2a1f08,#0b0904 45%)', '--app-accent': '#ecc976', '--app-muted': '#b5a27a',
  '--app-card': 'rgba(236,201,118,0.07)', '--app-card-2': 'rgba(236,201,118,0.16)', '--app-line': 'rgba(236,201,118,0.14)',
} as CSSProperties;

type Tab = 'week' | 'friends' | 'records' | 'archive';
type Metric = 'netWorth' | 'returnPct' | 'fame';

export default function RichList({ sub }: AppProps) {
  const { state, now, actions } = useGame();
  const nav = useNav();
  const tab: Tab = (['friends', 'records', 'archive'] as const).find((t) => t === sub[0]) ?? 'week';
  useEffect(() => { actions.markTutorial('rich_list').catch(() => {}); }, []); // eslint-disable-line
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title="Rich List" sub={<p className="note" style={{ padding: '0 18px', margin: '-6px 0 0' }}>Season {state.season.id} · ends in {formatCountdown(state.season.endMs - now)}</p>} />
      <div className="section">
        <Segmented label="Rich List view" value={tab} onChange={(v) => nav.go(v === 'week' ? '/app/richlist' : `/app/richlist/${v}`)}
          options={[{ value: 'week', label: 'This Week' }, { value: 'friends', label: 'Friends' }, { value: 'records', label: 'Records' }, { value: 'archive', label: 'Hall' }]} />
      </div>
      {tab === 'week' && <Weekly />}
      {tab === 'friends' && <Friends />}
      {tab === 'records' && <Records />}
      {tab === 'archive' && <Archive />}
    </div>
  );
}

function Board({ rows, metric }: { rows: LeaderRow[]; metric: Metric }) {
  const fmt = (r: LeaderRow) => metric === 'netWorth' ? formatPenn(r.netWorth, { compact: true }) : metric === 'returnPct' ? formatPct(r.returnPct) : `★ ${r.fame.toLocaleString()}`;
  return (
    <ol className="list" style={{ padding: '0 18px' }}>
      {rank(rows, metric).map((r, i) => (
        <li key={r.id} className="row" style={{ cursor: 'default', background: r.isPlayer ? 'var(--app-card-2)' : undefined, borderRadius: r.isPlayer ? 14 : 0, padding: r.isPlayer ? '12px 10px' : undefined }}
          aria-current={r.isPlayer ? 'true' : undefined}>
          <span style={{ width: 26, textAlign: 'center', fontWeight: 800, color: i < 3 ? 'var(--gold-400)' : 'var(--app-muted)' }}>{i === 0 ? <Icon name="crown" size={20} /> : i + 1}</span>
          <Avatar avatar={r.avatar} size={36} />
          <span className="grow">
            <span className="t1" style={{ display: 'block' }}>{r.name}{r.isPlayer && ' (you)'}</span>
            <span className="t2" style={{ display: 'block' }}>{r.isDemo ? <><span className="pill demo" style={{ fontSize: 9, padding: '1px 6px' }}>DEMO RIVAL</span> {r.blurb}</> : r.title}</span>
          </span>
          <span className="num" style={{ fontWeight: 700 }}>{fmt(r)}</span>
        </li>
      ))}
    </ol>
  );
}

function Weekly() {
  const { mode, leaderboard } = useGame();
  const [metric, setMetric] = useState<Metric>('netWorth');
  return (
    <>
      <div className="chips" role="tablist" aria-label="Ranking metric">
        {([['netWorth', 'Net worth'], ['returnPct', 'Return'], ['fame', 'Fame']] as const).map(([v, l]) => (
          <button key={v} role="tab" className="chip" aria-selected={metric === v} onClick={() => setMetric(v)}>{l}</button>
        ))}
      </div>
      <Board rows={leaderboard()} metric={metric} />
      <p className="note" style={{ padding: '0 18px' }}>{mode === 'online'
        ? 'Online season: real citizens, one shared market. Everyone started this week with the same capital; late joiners start fresh when they join — no retroactive returns.'
        : 'Local demo: rivals are simulated citizens following simple strategies; they never move the market. Play online to compete with real citizens.'}</p>
    </>
  );
}

function Friends() {
  const { mode, leaderboard } = useGame();
  return (
    <div className="section">
      <div className="card" style={{ marginBottom: 14 }}>
        <strong>The Yacht Club</strong> <span className="pill demo">PREVIEW</span>
        <p className="note">Private friend leagues with invite codes arrive in Phase 3 and share the global market. {mode === 'online' ? 'For now, here is everyone in this week’s online season.' : 'Here’s a preview using the demo rivals.'}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" disabled value="Invite code: available online" aria-label="Invite code (not available in local demo)" />
          <button className="btn small" disabled>Join</button>
        </div>
      </div>
      <Board rows={mode === 'online' ? leaderboard() : leaderboard().filter((r) => r.isPlayer || ['rv_max', 'rv_duchess', 'rv_yolanda'].includes(r.id))} metric="netWorth" />
    </div>
  );
}

function Records() {
  const { state } = useGame();
  const p = state.player!;
  const best = state.archive.reduce((b, a) => Math.max(b, a.finalNetWorth), p.bestNetWorth);
  const bestRet = state.archive.reduce((b, a) => Math.max(b, a.returnPct), p.bestReturn);
  const bestFame = state.archive.reduce((b, a) => Math.max(b, a.fame), p.fame);
  return (
    <div className="section">
      <dl className="card kv" style={{ margin: '0 0 16px' }}>
        <div><dt>Best net worth</dt><dd className="num">{formatPenn(best, { compact: true })}</dd></div>
        <div><dt>Best weekly return</dt><dd className="num">{formatPct(bestRet)}</dd></div>
        <div><dt>Most fame in a week</dt><dd>★ {bestFame}</dd></div>
        <div><dt>Seasons completed</dt><dd>{state.archive.length}</dd></div>
        <div><dt>Championships</dt><dd>{state.archive.filter((a) => a.trophies.includes('Weekly Champion')).length}</dd></div>
        <div><dt>Trades this week</dt><dd>{p.tradesCount}</dd></div>
      </dl>
      <h2 className="section-title">Lifetime achievements</h2>
      <ul className="list">
        {ACHIEVEMENTS.map((a) => {
          const at = p.achievements[a.id];
          return (
            <li key={a.id} className="row" style={{ cursor: 'default', opacity: at ? 1 : 0.45 }}>
              <span style={{ width: 36, height: 36, borderRadius: 18, display: 'grid', placeItems: 'center', background: at ? 'var(--gold-grad)' : 'var(--app-card)', color: at ? '#1a1306' : 'inherit' }}><Icon name={at ? a.icon : 'lock'} size={18} /></span>
              <span className="grow"><span className="t1" style={{ display: 'block' }}>{a.name}</span><span className="t2" style={{ display: 'block' }}>{a.description}{a.title ? ` · Title: ${a.title}` : ''}</span></span>
              {at && <span className="note">{new Date(at).toLocaleDateString()}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Archive() {
  const { state } = useGame();
  if (state.archive.length === 0) {
    return <div className="empty">No completed seasons yet. When the week closes, your final rank, trophies and possessions are archived here forever.</div>;
  }
  return (
    <div className="section">
      <h2 className="section-title">Hall of Fame · your seasons</h2>
      {state.archive.map((a) => (
        <div key={a.seasonId} className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{a.seasonId}</strong><span>#{a.rankNetWorth} of {a.fieldSize}</span></div>
          <div className="num" style={{ fontSize: '1.3em', fontWeight: 800, color: 'var(--gold-400)' }}>{formatPenn(a.finalNetWorth)}</div>
          <div className="note">{formatPct(a.returnPct)} · ★ {a.fame} fame · {a.trades} trade{a.trades === 1 ? '' : 's'}</div>
          {a.trophies.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>{a.trophies.map((t) => <span key={t} className="pill gold">🏆 {t}</span>)}</div>}
          {a.possessions.length > 0 && <div className="note">Collection: {a.possessions.map((x) => x.name).join(', ')}</div>}
          {a.topHoldings.length > 0 && <div className="note">Top holdings: {a.topHoldings.map((h) => `${h.ticker} (${formatPenn(h.value, { compact: true })})`).join(', ')}</div>}
        </div>
      ))}
    </div>
  );
}
