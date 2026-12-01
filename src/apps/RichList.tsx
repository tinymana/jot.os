import { useEffect, useState, type CSSProperties } from 'react';
import { ACHIEVEMENTS, allTimeLocal, COMPANY_BY_TICKER, DIVISIONS, divisionName, formatCountdown, formatPenn, formatPct, rank, roundLabel, type AllTimeRow, type Division, type LeaderRow, type PublicProfile } from '../engine';
import { prefs, useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { Avatar } from '../ui/Avatar';
import { AppHeader, Segmented } from '../ui/common';
import { Icon } from '../ui/Icons';
import { badgeUrl, Medal, trophyKey } from '../ui/Badge';

const theme = {
  '--app-bg': 'linear-gradient(180deg,#2a1f08,#0b0904 45%)', '--app-accent': '#ecc976', '--app-muted': '#b5a27a',
  '--app-card': 'rgba(236,201,118,0.07)', '--app-card-2': 'rgba(236,201,118,0.16)', '--app-line': 'rgba(236,201,118,0.14)',
} as CSSProperties;

type Tab = 'round' | 'friends' | 'alltime' | 'records' | 'archive';
type Metric = 'netWorth' | 'returnPct' | 'fame';

export default function RichList({ sub }: AppProps) {
  const { state, now, actions } = useGame();
  const nav = useNav();
  if (sub[0] === 'citizen' && sub[1]) return <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}><CitizenProfile id={sub[1]} /></div>;
  const tab: Tab = sub[0] === 'join' ? 'friends' : (['friends', 'alltime', 'records', 'archive'] as const).find((t) => t === sub[0]) ?? 'round';
  useEffect(() => { actions.markTutorial('rich_list').catch(() => {}); }, []); // eslint-disable-line
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title="Rich List" sub={<p className="note" style={{ padding: '0 18px', margin: '-6px 0 0' }}>{roundLabel(state.season)} round · ends in {formatCountdown(state.season.endMs - now)}</p>} />
      <div className="section">
        <Segmented label="Rich List view" value={tab} onChange={(v) => nav.go(v === 'round' ? '/app/richlist' : `/app/richlist/${v}`)}
          options={[{ value: 'round', label: 'Round' }, { value: 'friends', label: 'VIP' }, { value: 'alltime', label: 'All-Time' }, { value: 'records', label: 'Records' }, { value: 'archive', label: 'Hall' }]} />
      </div>
      {tab === 'round' && <RoundBoard />}
      {tab === 'alltime' && <AllTime />}
      {tab === 'friends' && <Friends joinCode={sub[0] === 'join' ? sub[1] : undefined} />}
      {tab === 'records' && <Records />}
      {tab === 'archive' && <><Honours /><Archive /></>}
    </div>
  );
}

function Board({ rows, metric, zones }: { rows: LeaderRow[]; metric: Metric; zones?: { promote: number; relegate: number } }) {
  const nav = useNav();
  const fmt = (r: LeaderRow) => metric === 'netWorth' ? formatPenn(r.netWorth, { compact: true }) : metric === 'returnPct' ? formatPct(r.returnPct) : `★ ${r.fame.toLocaleString()}`;
  const ranked = rank(rows, metric);
  return (
    <ol className="list" style={{ padding: '0 18px' }}>
      {ranked.map((r, i) => {
        const zone = zones && metric === 'netWorth' ? (i < zones.promote ? 'up' : zones.relegate && i >= ranked.length - zones.relegate ? 'down' : null) : null;
        return (
          <li key={r.id}>
            <button className={`row board-row${zone ? ` zone-${zone}` : ''}`} onClick={() => nav.go(`/app/richlist/citizen/${r.id}`)}
              style={{ background: r.isPlayer ? 'var(--app-card-2)' : undefined, borderRadius: r.isPlayer ? 14 : 0, padding: r.isPlayer ? '12px 10px' : undefined }}
              aria-current={r.isPlayer ? 'true' : undefined}
              aria-label={`#${i + 1} ${r.name}${r.isPlayer ? ' (you)' : ''}, ${fmt(r)}${zone === 'up' ? ', promotion zone' : zone === 'down' ? ', relegation zone' : ''}. View Citizen ID`}>
              <span style={{ width: 26, textAlign: 'center', fontWeight: 800, color: i < 3 ? 'var(--gold-400)' : 'var(--app-muted)' }}>{i === 0 ? <Icon name="crown" size={20} /> : i + 1}</span>
              <Avatar avatar={r.avatar} size={36} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="t1" style={{ display: 'block' }}>{r.name}{r.isPlayer && ' (you)'}</span>
                <span className="t2" style={{ display: 'block' }}>{r.isDemo ? <><span className="pill demo" style={{ fontSize: 9, padding: '1px 6px' }}>DEMO RIVAL</span> {r.blurb}</> : r.title}</span>
              </span>
              {zone && <span className={`zone-tag ${zone}`} aria-hidden="true">{zone === 'up' ? '▲' : '▼'}</span>}
              <span className="num" style={{ fontWeight: 700 }}>{fmt(r)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const TIER_COLORS = ['#c98b4a', '#c7ced9', '#ecc976', '#9fe3ff', '#ff8fd8'];

function DivisionBadge({ tier, size = 'md' }: { tier: number; size?: 'sm' | 'md' }) {
  const pill = <span className={`div-badge ${size}`} style={{ '--tier': TIER_COLORS[tier] ?? TIER_COLORS[0] } as CSSProperties}>{divisionName(tier)}</span>;
  const crest = badgeUrl(`division-${tier}`);
  return crest ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Medal k={`division-${tier}`} size={size === 'sm' ? 20 : 36} />{pill}</span> : pill;
}

function DivisionCard({ d }: { d: Division }) {
  const { now, state } = useGame();
  const toNext = d.myRank > d.promote && d.promote ? d.rows[d.promote - 1] : null;
  const me = d.rows.find((r) => r.isPlayer);
  return (
    <div className="section" style={{ marginTop: 0 }}>
      <div className="card div-card" style={{ '--tier': TIER_COLORS[d.tier] ?? TIER_COLORS[0] } as CSSProperties}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <DivisionBadge tier={d.tier} />
          <span className="note">ends in {formatCountdown(state.season.endMs - now)}</span>
        </div>
        <div className="div-rank"><span className="num">#{d.myRank || '—'}</span> <span className="note">of {d.size} in your division</span></div>
        <div className="div-ladder" aria-label={`Division ladder: ${DIVISIONS.join(', ')}`}>
          {DIVISIONS.map((n, i) => <span key={n} className={i === d.tier ? 'on' : i < d.tier ? 'done' : ''} title={n} />)}
        </div>
        <p className="note" style={{ margin: '8px 0 0' }}>
          {d.promote ? <>Top <strong>{d.promote}</strong> move up{d.tier >= DIVISIONS.length - 1 ? ' (you’re in the top division)' : ` to ${divisionName(d.tier + 1)}`}</> : 'Promotion needs at least 2 citizens'}
          {d.relegate ? <> · bottom <strong>{d.relegate}</strong> drop{d.tier === 0 ? ' (Bronze can’t drop)' : ` to ${divisionName(d.tier - 1)}`}</> : null}. Sit a round out and you slip one division.
        </p>
        {toNext && me && <p className="note" style={{ margin: '6px 0 0' }}>{formatPenn(Math.max(0, toNext.netWorth - me.netWorth), { compact: true })} behind the promotion zone.</p>}
      </div>
    </div>
  );
}

function RoundBoard() {
  const { mode, leaderboard, division } = useGame();
  const [metric, setMetric] = useState<Metric>('netWorth');
  const d = division();
  const [view, setView] = useState<'division' | 'everyone'>('division');
  const showDivision = !!d && view === 'division';
  return (
    <>
      {d && <DivisionCard d={d} />}
      {d && mode === 'online' && (
        <div className="section" style={{ marginTop: 0 }}>
          <Segmented label="Board" value={view} onChange={setView} options={[{ value: 'division', label: 'My division' }, { value: 'everyone', label: 'Everyone' }]} />
        </div>
      )}
      <div className="chips" role="tablist" aria-label="Ranking metric">
        {([['netWorth', 'Net worth'], ['returnPct', 'Return'], ['fame', 'Fame']] as const).map(([v, l]) => (
          <button key={v} role="tab" className="chip" aria-selected={metric === v} onClick={() => setMetric(v)}>{l}</button>
        ))}
      </div>
      <Board rows={showDivision ? d!.rows : leaderboard()} metric={metric} zones={showDivision || (d && mode !== 'online') ? { promote: d!.promote, relegate: d!.relegate } : undefined} />
      <p className="note" style={{ padding: '0 18px' }}>{mode === 'online'
        ? 'Online round: real citizens, one shared market. Everyone started this round with the same capital; late joiners start fresh when they join. Tap anyone to see their Citizen ID.'
        : 'Local demo: your division is you plus simulated rivals following simple strategies; they never move the market. Play online to compete with real citizens.'}</p>
    </>
  );
}

function CitizenProfile({ id }: { id: string }) {
  const { actions, state } = useGame();
  const nav = useNav();
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setP(undefined);
    actions.getProfile(id).then((x) => { if (alive) setP(x); }).catch(() => { if (alive) setP(null); });
    return () => { alive = false; };
  }, [id, state.market.tick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (p === undefined) return <><AppHeader back title="Citizen ID" /><div className="empty">Looking up the citizen register…</div></>;
  if (p === null) return <><AppHeader back title="Citizen ID" /><div className="empty">No citizen found.</div></>;
  const trophies = Object.entries(p.trophies).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <AppHeader back title="Citizen ID" />
      <div className="section" style={{ marginTop: 0 }}>
        <div className="card citizen-card">
          <Avatar avatar={p.avatar} size={72} />
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)' }}>{p.name}{p.isPlayer ? ' (you)' : ''}</h2>
            <div className="note">{p.isDemo ? <span className="pill demo">DEMO RIVAL</span> : p.title ?? 'Citizen'}{p.citizenNo ? ` · No. ${p.citizenNo}` : ''}</div>
            <div style={{ marginTop: 8 }}><DivisionBadge tier={p.divisionTier} size="sm" /></div>
          </div>
        </div>
        {p.blurb && <p className="note" style={{ margin: '8px 2px 0' }}>{p.blurb}</p>}
      </div>

      <div className="section">
        <h2 className="section-title">This round</h2>
        <dl className="card kv" style={{ margin: 0 }}>
          <div><dt>Net worth</dt><dd className="num">{formatPenn(p.round.netWorth, { compact: true })}</dd></div>
          <div><dt>Return</dt><dd className={`num ${p.round.returnPct >= 0 ? 'up' : 'down'}`}>{formatPct(p.round.returnPct)}</dd></div>
          <div><dt>Rank</dt><dd className="num">{p.round.rank ? `#${p.round.rank} of ${p.round.field}` : '—'}</dd></div>
          <div><dt>Fame</dt><dd className="num">★ {p.round.fame.toLocaleString()}</dd></div>
          {!p.isDemo && <div><dt>Trades</dt><dd className="num">{p.round.trades}</dd></div>}
          {p.bestTrade && <div><dt>Best trade</dt><dd className="num up">{p.bestTrade.ticker} {formatPenn(p.bestTrade.pnl, { sign: true, compact: true })}</dd></div>}
        </dl>
      </div>

      <div className="section">
        <h2 className="section-title">Showing off</h2>
        {p.equipped.length === 0 ? <div className="note">Nothing equipped this round. Modest — or saving up.</div> : (
          <ul className="list">{p.equipped.map((e) => (
            <li key={e.itemId + e.slot} className="row" style={{ cursor: 'default' }}><span className="pill">{e.slot || 'item'}</span><span className="grow">{e.name}</span></li>
          ))}</ul>
        )}
      </div>

      <div className="section">
        <h2 className="section-title">Biggest holdings</h2>
        {p.topHoldings.length === 0 ? <div className="note">No stocks right now.</div> : (
          <ul className="list">{p.topHoldings.map((h) => (
            <li key={h.ticker}><button className="row" onClick={() => nav.go(`/app/robinu/stock/${h.ticker}`)}>
              <strong>{h.ticker}</strong><span className="grow note" style={{ marginLeft: 8 }}>{COMPANY_BY_TICKER[h.ticker]?.name}</span>
              <span className="num">{formatPct(h.weight, 0, false)} of net worth</span>
            </button></li>
          ))}</ul>
        )}
      </div>

      <div className="section">
        <h2 className="section-title">Hall of Fame</h2>
        {p.allTime && <p style={{ margin: '0 0 8px' }}>All-Time: <strong className={`num ${p.allTime.total >= 0 ? 'up' : 'down'}`}>{formatPenn(p.allTime.total, { sign: true, compact: true })}</strong> <span className="note">over {p.allTime.rounds} finished {p.allTime.rounds === 1 ? 'round' : 'rounds'} + this one</span></p>}
        {trophies.length === 0 ? <div className="note">No trophies yet.</div> : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{trophies.map(([t, n]) => <span key={t} className="pill confirmed" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Medal k={trophyKey(t)} size={20} />{t}{n > 1 ? ` ×${n}` : ''}</span>)}</div>
        )}
        {!p.isDemo && <p className="note">{p.achievements} achievements · titles: {p.titles.join(', ') || 'Citizen'}</p>}
      </div>
    </>
  );
}

const PENDING_INVITE = 'pendingInvite';

function inviteLink(code: string) {
  return `${window.location.origin}${window.location.pathname}#/app/richlist/join/${code}`;
}

function Friends({ joinCode }: { joinCode?: string }) {
  const { mode, leaderboard, state, actions } = useGame();
  const leagues = state.remote?.leagues ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState(() => (joinCode ?? prefs.get<string>(PENDING_INVITE, '')).toUpperCase());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const active = leagues.find((l) => l.id === sel) ?? leagues[0];
  const ERR: Record<string, string> = {
    not_found: 'No VIP List has that pass. Check the code and try again.', full: 'That VIP List is full (50 members).',
    too_many: 'You can be on up to 10 VIP Lists.', invalid_name: 'VIP List names need 3–30 characters.', no_citizen: 'Finish your Citizen ID first.',
  };
  const run = async (fn: () => Promise<{ ok: boolean; error?: string; league?: { id: string; name: string } }>, okText: (n: string) => string) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      if (r.ok && r.league) { setSel(r.league.id); setMsg({ ok: true, text: okText(r.league.name) }); prefs.set(PENDING_INVITE, ''); setCode(''); }
      else setMsg({ ok: false, text: ERR[r.error ?? ''] ?? 'Something went wrong.' });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };

  if (mode !== 'online') {
    return (
      <div className="section">
        <div className="card" style={{ marginBottom: 14 }}>
          <strong>VIP Lists</strong> <span className="pill demo">ONLINE ONLY</span>
          <p className="note">Start your own VIP List, send VIP passes to your friends and see who&rsquo;s really running Jottonia. Sign in or play as a guest from the title screen to go online. Here&rsquo;s a preview with the demo rivals.</p>
        </div>
        <Board rows={leaderboard().filter((r) => r.isPlayer || ['rv_max', 'rv_duchess', 'rv_yolanda'].includes(r.id))} metric="netWorth" />
      </div>
    );
  }

  return (
    <div className="section">
      {leagues.length > 0 && active && (
        <>
          {leagues.length > 1 && (
            <div className="chips" role="tablist" aria-label="Your VIP Lists" style={{ padding: 0, marginBottom: 10 }}>
              {leagues.map((l) => <button key={l.id} role="tab" className="chip" aria-selected={l.id === active.id} onClick={() => setSel(l.id)}>{l.name}</button>)}
            </div>
          )}
          <div className="card" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: '1.1em' }}>{active.name}</strong>
              <span className="note">{active.members.length} VIP{active.members.length === 1 ? '' : 's'}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
              <span className="note">VIP pass</span>
              <strong className="num" style={{ letterSpacing: '0.2em', fontSize: '1.2em', color: 'var(--gold-400)' }} aria-label={`VIP pass ${active.inviteCode.split('').join(' ')}`}>{active.inviteCode}</strong>
              <button className="btn small" onClick={async () => {
                const link = inviteLink(active.inviteCode);
                const text = `You're on my JotOS VIP List "${active.name}" — VIP pass ${active.inviteCode}`;
                try {
                  if (navigator.share) await navigator.share({ title: 'Your JotOS VIP pass', text, url: link });
                  else { await navigator.clipboard.writeText(`${text}\n${link}`); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
                } catch { /* share cancelled */ }
              }}>{copied ? 'Copied!' : 'Send VIP pass'}</button>
            </div>
          </div>
          <ol className="list" style={{ padding: 0 }}>
            {active.members.map((m, i) => (
              <li key={m.id} className="row" style={{ cursor: 'default', background: m.isPlayer ? 'var(--app-card-2)' : undefined, borderRadius: m.isPlayer ? 14 : 0, padding: m.isPlayer ? '12px 10px' : undefined }} aria-current={m.isPlayer ? 'true' : undefined}>
                <span style={{ width: 26, textAlign: 'center', fontWeight: 800, color: i < 3 ? 'var(--gold-400)' : 'var(--app-muted)' }}>{i === 0 ? <Icon name="crown" size={20} /> : i + 1}</span>
                <Avatar avatar={m.avatar} size={36} />
                <span className="grow">
                  <span className="t1" style={{ display: 'block' }}>{m.name}{m.isPlayer && ' (you)'}</span>
                  <span className="t2" style={{ display: 'block' }}>{m.playing ? `${formatPct(m.returnPct)} · ★ ${m.fame}` : 'Hasn’t played this round yet'}</span>
                </span>
                <span className="num" style={{ fontWeight: 700 }}>{formatPenn(m.netWorth, { compact: true })}</span>
              </li>
            ))}
          </ol>
          <button className="btn small secondary" style={{ marginTop: 8 }} disabled={busy} onClick={async () => {
            if (!window.confirm(`Leave the VIP List ${active.name}?`)) return;
            await actions.leaveLeague(active.id); setSel(null);
          }}>Leave VIP List</button>
          <p className="note">VIP Lists share the global market. Everyone starts each round with the same capital — joining mid-round never gives you anyone else&rsquo;s returns.</p>
        </>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <strong>Get on a VIP List</strong>
        <form style={{ display: 'flex', gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); run(() => actions.joinLeague(code), (n) => `You're on the list — welcome to ${n}!`); }}>
          <label htmlFor="league-code" className="sr-only">VIP pass code</label>
          <input id="league-code" className="input num" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="ABC123" autoCapitalize="characters" autoComplete="off" style={{ letterSpacing: '0.2em' }} />
          <button className="btn small" type="submit" disabled={busy || code.length !== 6}>Get in</button>
        </form>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <strong>Start a VIP List</strong>
        <form style={{ display: 'flex', gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); run(() => actions.createLeague(name), (n) => `${n} is ready — send VIP passes to your friends.`); setName(''); }}>
          <label htmlFor="league-name" className="sr-only">VIP List name</label>
          <input id="league-name" className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="The Yacht Club" />
          <button className="btn small" type="submit" disabled={busy || name.trim().length < 3}>Create</button>
        </form>
      </div>
      {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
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
        <div><dt>Best round return</dt><dd className="num">{formatPct(bestRet)}</dd></div>
        <div><dt>Most fame in a round</dt><dd>★ {bestFame}</dd></div>
        <div><dt>Rounds completed</dt><dd>{state.archive.length}</dd></div>
        <div><dt>Championships</dt><dd>{state.archive.filter((a) => a.trophies.includes('Round Champion') || a.trophies.includes('Weekly Champion')).length}</dd></div>
        <div><dt>Trades this round</dt><dd>{p.tradesCount}</dd></div>
      </dl>
      <h2 className="section-title">Lifetime achievements</h2>
      <ul className="list">
        {ACHIEVEMENTS.map((a) => {
          const at = p.achievements[a.id];
          return (
            <li key={a.id} className="row" style={{ cursor: 'default', opacity: at ? 1 : 0.6 }}>
              {badgeUrl(`ach-${a.id}`)
                ? <Medal k={`ach-${a.id}`} size={44} dim={!at} />
                : <span style={{ width: 36, height: 36, borderRadius: 18, display: 'grid', placeItems: 'center', background: at ? 'var(--gold-grad)' : 'var(--app-card)', color: at ? '#1a1306' : 'inherit' }}><Icon name={at ? a.icon : 'lock'} size={18} /></span>}
              <span className="grow"><span className="t1" style={{ display: 'block' }}>{a.name}</span><span className="t2" style={{ display: 'block' }}>{a.description}{a.title ? ` · Title: ${a.title}` : ''}</span></span>
              {at && <span className="note">{new Date(at).toLocaleDateString()}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AllTime() {
  const { state, mode } = useGame();
  const data = mode === 'online' ? state.remote?.allTime : { rows: allTimeLocal(state), me: null };
  const rows = data?.rows ?? [];
  const me = data?.me;
  const Row = ({ r }: { r: AllTimeRow }) => (
    <li className="row" style={{ cursor: 'default', background: r.isPlayer ? 'var(--app-card-2)' : undefined, borderRadius: r.isPlayer ? 14 : 0, padding: r.isPlayer ? '12px 10px' : undefined }} aria-current={r.isPlayer ? 'true' : undefined}>
      <span style={{ width: 30, textAlign: 'center', fontWeight: 800, color: r.rank <= 3 ? 'var(--gold-400)' : 'var(--app-muted)' }}>{r.rank === 1 ? <Icon name="crown" size={20} /> : r.rank}</span>
      <Avatar avatar={r.avatar} size={36} />
      <span className="grow">
        <span className="t1" style={{ display: 'block' }}>{r.name}{r.isPlayer && ' (you)'}</span>
        <span className="t2" style={{ display: 'block' }}>{r.rounds} round{r.rounds === 1 ? '' : 's'} · best {formatPenn(r.best, { compact: true, sign: true })} · this round {formatPenn(r.live, { compact: true, sign: true })}</span>
      </span>
      <span className={`num ${r.total >= 0 ? 'up' : 'down'}`} style={{ fontWeight: 800 }}>{formatPenn(r.total, { compact: true, sign: true })}</span>
    </li>
  );
  return (
    <div className="section">
      <div className="card" style={{ marginBottom: 12, textAlign: 'center' }}>
        <p className="recap-eyebrow" style={{ margin: 0 }}>THE REPUBLIC'S</p>
        <h2 style={{ margin: '4px 0', fontFamily: 'var(--font-serif)', fontSize: '1.5em', color: 'var(--gold-300)' }}>Top 100 All-Time BallerJottonians</h2>
        <p className="note" style={{ margin: 0 }}>Every Ꞩ gained or lost, added up across every monthly round — including this round so far.</p>
      </div>
      {rows.length === 0 ? <div className="empty">No ballers yet. Finish a round in the black to make the list.</div> : (
        <ol className="list" style={{ padding: 0 }}>{rows.map((r) => <Row key={r.id} r={r} />)}</ol>
      )}
      {me && !rows.some((r) => r.isPlayer) && (<><p className="note" style={{ textAlign: 'center' }}>…</p><ol className="list" style={{ padding: 0 }}><Row r={me} /></ol></>)}
      {mode !== 'online' && <p className="note">Offline demo: only your own all-time total. Play online to rank against every citizen.</p>}
    </div>
  );
}

function Honours() {
  const { state } = useGame();
  const all = state.remote?.awards ?? state.awards ?? [];
  if (all.length === 0) return null;
  return (
    <div className="section">
      <h2 className="section-title">Round honours</h2>
      {all.slice(0, 4).map((s) => (
        <div key={s.seasonId} className="card" style={{ marginBottom: 10 }}>
          <strong>{s.endMs ? `${roundLabel({ endMs: s.endMs })} round` : s.seasonId}</strong>
          <ul className="list" style={{ marginTop: 4 }}>
            {s.awards.map((a) => (
              <li key={a.id} className="row" style={{ cursor: 'default', padding: '8px 0' }}>
                <Icon name="trophy" size={18} style={{ color: 'var(--gold-400)' }} />
                <span className="grow"><span className="t1" style={{ display: 'block' }}>{a.title}</span><span className="t2" style={{ display: 'block' }}>{a.winnerName}{a.isPlayer ? ' (you)' : ''}</span></span>
                <span className="num">{a.id === 'famous' ? `★ ${a.value.toLocaleString()}` : a.id === 'active' ? `${a.value} trades` : formatPenn(a.value, { compact: true })}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Archive() {
  const { state } = useGame();
  if (state.archive.length === 0) {
    return <div className="empty">No completed rounds yet. When the round closes, your final rank, trophies and possessions are archived here forever.</div>;
  }
  return (
    <div className="section">
      <h2 className="section-title">Hall of Fame · your rounds</h2>
      {state.archive.map((a) => (
        <div key={a.seasonId} className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{roundLabel(a)} round</strong><span>#{a.rankNetWorth} of {a.fieldSize}</span></div>
          <div className="num" style={{ fontSize: '1.3em', fontWeight: 800, color: 'var(--gold-400)' }}>{formatPenn(a.finalNetWorth)}</div>
          <div className="note">{formatPct(a.returnPct)} · ★ {a.fame} fame · {a.trades} trade{a.trades === 1 ? '' : 's'}</div>
          {a.trophies.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>{a.trophies.map((t) => <span key={t} className="pill gold" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Medal k={trophyKey(t)} size={20} />{t}</span>)}</div>}
          {a.possessions.length > 0 && <div className="note">Collection: {a.possessions.map((x) => x.name).join(', ')}</div>}
          {a.topHoldings.length > 0 && <div className="note">Top holdings: {a.topHoldings.map((h) => `${h.ticker} (${formatPenn(h.value, { compact: true })})`).join(', ')}</div>}
        </div>
      ))}
    </div>
  );
}
