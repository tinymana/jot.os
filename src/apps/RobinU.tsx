import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  COMPANY_BY_TICKER, dayChange, FOUNDING, formatPenn, formatPct, INDUSTRIES, listedDefs, UNIVERSE, nextEarningsTick, ORDER_ERROR_TEXT,
  playerNetWorth, previewOrder, SECTOR_ORDER, SECTORS, TIERS, type CompanyDef, type Execution, type Sector, type Side, type Tier,
} from '../engine';
import { idemKey, useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { LineChart, type Point } from '../ui/Chart';
import { AppHeader, Change, CompanyBadge, Money, Segmented, Sheet, timeAgo } from '../ui/common';
import { formatCountdown } from '../engine';
import { Icon } from '../ui/Icons';

/** Robin U: a parody of modern commission-free broker apps (black canvas, one big number, a scrubbable line). Original code, art and name. */
export const RH_UP = '#1ed36f';
export const RH_DOWN = '#ff5a3c';

export const robinTheme = {
  '--app-bg': '#000', '--app-ink': '#ffffff', '--app-accent': RH_UP, '--app-accent-ink': '#000',
  '--app-card': '#0e0e10', '--app-card-2': '#1c1c1f', '--app-line': 'rgba(255,255,255,0.09)',
  '--app-muted': '#8e8e93', '--sheet-bg': '#0b0b0c', '--up': RH_UP, '--down': RH_DOWN, '--rh': RH_UP,
} as CSSProperties;

/** The whole screen takes the colour of the day: green when up, orange-red when down. */
const tone = (up: boolean) => ({ '--rh': up ? RH_UP : RH_DOWN, '--app-accent': up ? RH_UP : RH_DOWN } as CSSProperties);

export default function RobinU({ sub }: AppProps) {
  const { state } = useGame();
  const [view, arg] = sub;
  return (
    <div className="app-scroll rh" style={robinTheme}>
      {view === 'stock' && arg && COMPANY_BY_TICKER[arg] && state.market.companies[arg] ? <StockDetail ticker={arg} />
        : view === 'stock' && arg && (COMPANY_BY_TICKER[arg] || state.player?.positions[arg]) ? <ListingPending ticker={arg} />
        : view === 'activity' ? <Activity />
          : view === 'markets' ? <Markets initialSector={(arg as Sector) in SECTORS ? (arg as Sector) : 'all'} />
            : view === 'found' ? <FoundCompany />
            : <Portfolio />}
    </div>
  );
}

function Delta({ abs, pct, when }: { abs: number; pct: number; when: string }) {
  const up = abs >= 0;
  return (
    <div className="rh-delta num">
      <span aria-hidden="true">{up ? '▲' : '▼'} </span>{formatPenn(Math.abs(abs))} ({formatPct(Math.abs(pct), 2, false)})
      <span className="sr-only">{up ? ' up' : ' down'}</span><span className="when">{when}</span>
    </div>
  );
}

function RangeBar<T extends string>({ value, options, onChange, label }: { value: T; options: T[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="rh-ranges" role="tablist" aria-label={label}>
      {options.map((o) => <button key={o} role="tab" aria-selected={value === o} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}

const scrubLabel = (t: number) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

type PRange = '1D' | '1W' | '1M' | 'ALL';

function Portfolio() {
  const { state, now } = useGame();
  const nav = useNav();
  const p = state.player!;
  const nw = playerNetWorth(state);
  const [q, setQ] = useState('');
  const [range, setRange] = useState<PRange>('1D');
  const [scrub, setScrub] = useState<Point | null>(null);
  const positions = Object.values(p.positions);
  const todayPnl = positions.reduce((s, pos) => s + pos.qty * dayChange(state.market, pos.ticker).abs, 0);
  const dayMs = state.config.tickMs * state.config.ticksPerDay;
  const points: Point[] = useMemo(() => {
    const all = [...p.equityHistory, { t: state.market.lastTickAt, v: nw.total }].filter((x, i, a) => i === 0 || x.t > a[i - 1].t);
    const span = range === '1D' ? dayMs : range === '1W' ? dayMs * 7 : range === '1M' ? dayMs * 31 : Infinity;
    const pts = all.filter((x) => x.t >= state.market.lastTickAt - span);
    return pts.length > 1 ? pts : all.slice(-2);
  }, [p.equityHistory, range, state.market.lastTickAt, nw.total, dayMs]);
  const base = range === 'ALL' ? state.config.startingCash : range === '1D' ? nw.total - todayPnl : (points[0]?.v ?? nw.total);
  const shown = scrub?.v ?? nw.total;
  const change = shown - base;
  const listed = listedDefs(state.market);
  const movers = useMemo(() => listed.filter((c) => c.tier === 'mega' || c.tier === 'large').map((c) => ({ c, ch: dayChange(state.market, c.ticker).pct })).sort((a, b) => b.ch - a.ch), [state.market.tick, listed.length]); // eslint-disable-line
  const results = q ? searchListings(listed, q).slice(0, 25) : [];
  const stale = now - state.market.lastTickAt > state.config.tickMs * 3;
  const when = scrub ? scrubLabel(scrub.t) : range === '1D' ? 'Today' : range === '1W' ? 'Past week' : range === '1M' ? 'Past month' : 'This round';

  return (
    <div style={tone(change >= 0)}>
      <div className="rh-top">
        <span className="rh-brand" aria-hidden="true"><RobinMark /> Robin U</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="rh-icon-btn" onClick={() => nav.go('/app/robinu/markets')} aria-label="Search and browse markets"><Icon name="search" size={20} /></button>
          <button className="rh-icon-btn" onClick={() => nav.go('/app/robinu/activity')}>History</button>
        </div>
      </div>
      <div className="rh-hero">
        <h1 className="rh-label" tabIndex={-1} data-autofocus>Investing</h1>
        <div className="rh-big num" aria-live="polite">{formatPenn(shown)}</div>
        <Delta abs={change} pct={base ? change / base : 0} when={when} />
      </div>
      <LineChart bare points={points} label={`Net worth, ${when}`} baseline={base} height={190} onScrub={setScrub} upColor={RH_UP} downColor={RH_DOWN} />
      <RangeBar label="Chart range" value={range} onChange={setRange} options={['1D', '1W', '1M', 'ALL'] as PRange[]} />
      <div className="rh-line"><span>Buying power</span><span className="num">{formatPenn(nw.cash)}</span></div>
      {stale && <div className="note" style={{ padding: '8px 20px', color: RH_DOWN }}>⚠ Market data delayed · last update {timeAgo(state.market.lastTickAt, now)}</div>}

      <h2 className="rh-h2">Stocks</h2>
      {positions.length === 0 ? (
        <div className="note" style={{ padding: '0 20px' }}>You don&rsquo;t own any stocks yet. Search below, browse a sector, or read the Jottonia Times for ideas.</div>
      ) : (
        <ul className="rh-list">{positions.map((pos) => <StockRow key={pos.ticker} ticker={pos.ticker} sub={`${pos.qty.toLocaleString()} ${pos.qty === 1 ? 'share' : 'shares'}`} />)}</ul>
      )}

      <OpenOrders />

      <CitizenCompanies />

      <h2 className="rh-h2">Watchlist</h2>
      {p.watchlist.length === 0 ? <div className="note" style={{ padding: '0 20px' }}>Tap ☆ on any stock to follow it here.</div> : (
        <ul className="rh-list">{p.watchlist.map((t) => <StockRow key={t} ticker={t} />)}</ul>
      )}

      <h2 className="rh-h2">Top movers</h2>
      <div className="rh-movers">
        {[...movers.slice(0, 3), ...movers.slice(-3).reverse()].map(({ c, ch }) => (
          <button key={c.ticker} className="rh-mover" style={tone(ch >= 0)} onClick={() => nav.go(`/app/robinu/stock/${c.ticker}`)} aria-label={`${c.name}, ${formatPct(ch)} today`}>
            <span className="t1">{c.ticker}</span>
            <span className="note" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
            <span className="rh-mover-pct num">{ch >= 0 ? '▲' : '▼'} {formatPct(Math.abs(ch), 2, false)}</span>
          </button>
        ))}
      </div>

      <h2 className="rh-h2">Jottonia Exchange</h2>
      <div style={{ padding: '0 20px' }}>
        <div className="note" style={{ marginBottom: 8 }}>{listed.length.toLocaleString()} listings across 11 sectors</div>
        <label className="sr-only" htmlFor="stock-search">Search stocks</label>
        <div style={{ position: 'relative', marginBottom: 10 }}>
          <Icon name="search" size={18} style={{ position: 'absolute', left: 12, top: 14, opacity: 0.6 }} />
          <input id="stock-search" className="input rh-search" style={{ paddingLeft: 38 }} placeholder="Search ticker, company, industry or sector" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {q ? (
        <>
          <ul className="rh-list">{results.map((c) => <StockRow key={c.ticker} ticker={c.ticker} />)}</ul>
          {results.length === 0 && <div className="empty">No listings match &ldquo;{q}&rdquo;.</div>}
        </>
      ) : <div style={{ padding: '0 20px' }}><SectorGrid /></div>}
      <div style={{ padding: '12px 20px 0' }}>
        <button className="rh-cta ghost" onClick={() => nav.go('/app/robinu/markets')}>Browse all listings</button>
      </div>
      <p className="note" style={{ padding: '18px 20px 0' }}>Robin U is a fictional brokerage in a game and a parody, not affiliated with any real company. Spenn has no real-world value; nothing here is investment advice.</p>
    </div>
  );
}

/** Original Robin U mark: a little robin in a mortarboard. */
function RobinMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" style={{ verticalAlign: '-5px' }}>
      <circle cx="12" cy="14" r="7" fill="var(--rh)" />
      <circle cx="10" cy="12.5" r="1.1" fill="#000" />
      <path d="M17.5 13.2l3.2 1.1-3.2 1.1z" fill="#ffb02e" />
      <path d="M4 6.5L12 3l8 3.5L12 10z" fill="#fff" />
      <path d="M18.5 7v3.4" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function searchListings(listed: CompanyDef[], q: string): CompanyDef[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return listed;
  const exact = listed.filter((c) => c.ticker.toLowerCase() === needle);
  const rest = listed.filter((c) => c.ticker.toLowerCase() !== needle
    && `${c.ticker} ${c.name} ${c.industry} ${SECTORS[c.sector].label}`.toLowerCase().includes(needle));
  return [...exact, ...rest];
}

/** Equal-weighted day change of each sector (a simple sector index). */
function useSectorStats() {
  const { state } = useGame();
  return useMemo(() => {
    const acc = new Map<Sector, { n: number; sum: number; up: number }>();
    for (const c of listedDefs(state.market)) {
      const ch = dayChange(state.market, c.ticker).pct;
      const a = acc.get(c.sector) ?? { n: 0, sum: 0, up: 0 };
      a.n++; a.sum += ch; if (ch > 0) a.up++;
      acc.set(c.sector, a);
    }
    return SECTOR_ORDER.filter((s) => acc.has(s)).map((s) => { const a = acc.get(s)!; return { sector: s, n: a.n, avg: a.sum / a.n, up: a.up }; });
  }, [state.market.tick, Object.keys(state.market.companies).length]); // eslint-disable-line
}

function SectorGrid() {
  const nav = useNav();
  const stats = useSectorStats();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} aria-label="Sector indices, equal-weighted change today">
      {stats.map((st) => (
        <button key={st.sector} className="card" style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', padding: '10px 12px' }}
          onClick={() => nav.go(`/app/robinu/markets/${st.sector}`)}
          aria-label={`${SECTORS[st.sector].label}: ${st.n} companies, ${formatPct(st.avg)} today`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <strong style={{ fontSize: '0.92em' }}><span aria-hidden="true" style={{ color: SECTORS[st.sector].color }}>● </span>{SECTORS[st.sector].short}</strong>
            <Change pct={st.avg} />
          </div>
          <div className="note">{st.n.toLocaleString()} companies · {st.up} up</div>
        </button>
      ))}
    </div>
  );
}

type SortKey = 'cap' | 'gainers' | 'losers' | 'pe' | 'dividend' | 'name';
const PAGE = 40;

function Markets({ initialSector }: { initialSector: Sector | 'all' }) {
  const { state } = useGame();
  const [sector, setSector] = useState<Sector | 'all'>(initialSector);
  const [tier, setTier] = useState<Tier | 'all'>('all');
  const [industry, setIndustry] = useState('all');
  const [sort, setSort] = useState<SortKey>('cap');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const listed = listedDefs(state.market);
  const industries = useMemo(() => [...new Set(listed.filter((c) => sector === 'all' || c.sector === sector).map((c) => c.industry))].sort(), [sector, listed.length]); // eslint-disable-line
  const rows = useMemo(() => {
    const m = state.market;
    const base = searchListings(listed, q).filter((c) => m.companies[c.ticker] && (sector === 'all' || c.sector === sector) && (tier === 'all' || c.tier === tier) && (industry === 'all' || c.industry === industry));
    const cap = (c: CompanyDef) => m.companies[c.ticker].price * c.sharesOutstanding;
    const pe = (c: CompanyDef) => { const eps = m.companies[c.ticker].eps ?? c.fundamentals.eps; return eps > 0 ? m.companies[c.ticker].price / eps : Infinity; };
    const ch = (c: CompanyDef) => dayChange(m, c.ticker).pct;
    const sorted = [...base];
    switch (sort) {
      case 'cap': sorted.sort((a, b) => cap(b) - cap(a)); break;
      case 'gainers': sorted.sort((a, b) => ch(b) - ch(a)); break;
      case 'losers': sorted.sort((a, b) => ch(a) - ch(b)); break;
      case 'pe': sorted.sort((a, b) => pe(a) - pe(b)); break;
      case 'dividend': sorted.sort((a, b) => b.dividendPerDay - a.dividendPerDay); break;
      case 'name': sorted.sort((a, b) => a.name.localeCompare(b.name)); break;
    }
    return sorted;
  }, [state.market.tick, listed.length, sector, tier, industry, sort, q]); // eslint-disable-line

  return (
    <>
      <AppHeader back title="Markets" />
      <div className="section" style={{ marginTop: 0 }}>
        <label className="sr-only" htmlFor="screener-search">Search listings</label>
        <input id="screener-search" className="input" placeholder={`Search ${listed.length.toLocaleString()} listings`} value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} />
        <div className="chips" role="tablist" aria-label="Sector" style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '10px 0 4px' }}>
          {(['all', ...SECTOR_ORDER] as const).map((sct) => (
            <button key={sct} role="tab" className="chip" aria-selected={sector === sct} onClick={() => { setSector(sct); setIndustry('all'); setShown(PAGE); }}>
              {sct === 'all' ? 'All sectors' : SECTORS[sct].short}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginTop: 6 }}>
          <label className="note">Size
            <select className="input" value={tier} onChange={(e) => { setTier(e.target.value as Tier | 'all'); setShown(PAGE); }}>
              <option value="all">All sizes</option>
              {(Object.keys(TIERS) as Tier[]).map((t) => <option key={t} value={t}>{TIERS[t].label}</option>)}
            </select>
          </label>
          <label className="note">Industry
            <select className="input" value={industry} onChange={(e) => { setIndustry(e.target.value); setShown(PAGE); }}>
              <option value="all">All</option>
              {industries.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </label>
          <label className="note">Sort by
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="cap">Market cap</option>
              <option value="gainers">Top gainers</option>
              <option value="losers">Top losers</option>
              <option value="pe">Lowest P/E</option>
              <option value="dividend">Dividend</option>
              <option value="name">Name</option>
            </select>
          </label>
        </div>
        <div className="note" style={{ marginTop: 8 }} aria-live="polite">{rows.length.toLocaleString()} {rows.length === 1 ? 'company' : 'companies'}</div>
      </div>
      <div className="section" style={{ marginTop: 0 }}>
        <ul className="list">{rows.slice(0, shown).map((c) => <StockRow key={c.ticker} ticker={c.ticker} detail />)}</ul>
        {rows.length === 0 && <div className="empty">No listings match these filters.</div>}
        {rows.length > shown && <button className="btn secondary" style={{ width: '100%', marginTop: 10 }} onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more</button>}
      </div>
    </>
  );
}

function StockRow({ ticker, sub, detail }: { ticker: string; sub?: string; detail?: boolean }) {
  const { state } = useGame();
  const nav = useNav();
  const c = COMPANY_BY_TICKER[ticker];
  const cm = state.market.companies[ticker];
  if (!c || !cm) return null;
  const ch = dayChange(state.market, ticker);
  const up = ch.abs >= 0;
  const spark = cm.raw.length > 1 ? cm.raw.slice(-60).map((v, i) => ({ t: i, v })) : [];
  return (
    <li>
      <button className="rh-row" onClick={() => nav.go(`/app/robinu/stock/${ticker}`)} aria-label={`${c.name}, ${formatPenn(cm.price)}, ${formatPct(ch.pct)} today${sub ? `, ${sub}` : ''}`}>
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="t1" style={{ display: 'block' }}>{c.ticker}</span>
          <span className="t2" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub ?? (detail ? `${c.name} · ${c.industry}` : c.name)}</span>
        </span>
        <span style={{ width: 70 }} aria-hidden="true">{spark.length > 1 && <LineChart bare compact points={spark} label="" height={30} baseline={cm.dayOpen} upColor={RH_UP} downColor={RH_DOWN} />}</span>
        <span className="rh-pill num" style={{ background: up ? RH_UP : RH_DOWN }}>{formatPenn(cm.price)}</span>
      </button>
    </li>
  );
}

type Range = '1H' | '4H' | '1D' | '1W';

function StockDetail({ ticker }: { ticker: string }) {
  const { state, now, actions } = useGame();
  const nav = useNav();
  const c = COMPANY_BY_TICKER[ticker];
  const cm = state.market.companies[ticker];
  const p = state.player!;
  const [range, setRange] = useState<Range>('1D');
  const [scrub, setScrub] = useState<Point | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [tradeMenu, setTradeMenu] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [more, setMore] = useState(false);
  const myAlerts = (p.priceAlerts ?? []).filter((a) => a.ticker === ticker);
  const ch = dayChange(state.market, ticker);
  const pos = p.positions[ticker];
  const halted = state.market.tick < cm.haltedUntilTick;
  const stale = now - state.market.lastTickAt > state.config.tickMs * 3;
  const watching = p.watchlist.includes(ticker);
  useEffect(() => { actions.track?.(ticker); }, [ticker]); // eslint-disable-line

  const points: Point[] = useMemo(() => {
    const tpd = state.config.ticksPerDay;
    if (range === '1H') return cm.raw.slice(-60).map((v, i, a) => ({ v, t: cm.rawT[cm.rawT.length - a.length + i] }));
    if (range === '4H') return cm.raw.map((v, i) => ({ v, t: cm.rawT[i] }));
    const n = range === '1D' ? tpd / state.config.candleTicks : (tpd * 7) / state.config.candleTicks;
    const cs = cm.candles.slice(-n).map((cd) => ({ t: cd.t, v: cd.c }));
    return cs.length ? [...cs, { t: state.market.lastTickAt, v: cm.price }] : cm.raw.map((v, i) => ({ v, t: cm.rawT[i] }));
  }, [range, state.market.tick, ticker, cm.raw.length, cm.candles.length]); // eslint-disable-line

  const base = range === '1D' ? cm.dayOpen : (points[0]?.v ?? cm.dayOpen);
  const shown = scrub?.v ?? cm.price;
  const change = shown - base;
  const when = scrub ? scrubLabel(scrub.t) : range === '1D' ? 'Today' : range === '1W' ? 'Past week' : `Past ${range === '1H' ? 'hour' : '4 hours'}`;
  const earningsTick = state.remote?.earnings[ticker] ?? nextEarningsTick(state.seed, state.config, ticker, state.market.tick);
  const earningsAt = state.market.lastTickAt + (earningsTick - state.market.tick) * state.config.tickMs;
  const related = state.news.filter((a) => a.tickers.includes(ticker)).slice(0, 5);
  const marketCap = cm.price * c.sharesOutstanding;
  const eps = cm.eps ?? c.fundamentals.eps;
  const epsRatio = c.fundamentals.eps ? eps / c.fundamentals.eps : 1;
  const revenue = Math.round(c.fundamentals.revenue * (epsRatio > 0 ? Math.sqrt(epsRatio) : 1));
  const nw = playerNetWorth(state);
  const posValue = pos ? pos.qty * cm.price : 0;

  return (
    <div style={tone(change >= 0)}>
      <div className="rh-top">
        <button className="rh-icon-btn" onClick={() => nav.back()} aria-label="Back"><Icon name="back" size={24} /></button>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="rh-icon-btn" onClick={() => setAlertOpen(true)} aria-label={`Price alerts for ${ticker}${myAlerts.length ? `, ${myAlerts.length} set` : ''}`}><Icon name="bell" size={20} />{myAlerts.length ? myAlerts.length : ''}</button>
          <button className="rh-icon-btn" aria-pressed={watching} onClick={() => actions.toggleWatch(ticker)} aria-label={watching ? `Remove ${ticker} from watchlist` : `Add ${ticker} to watchlist`}>
            <span style={{ fontSize: '1.3em', color: watching ? 'var(--rh)' : undefined }}>{watching ? '★' : '☆'}</span>
          </button>
        </div>
      </div>
      <div className="rh-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CompanyBadge ticker={c.ticker} color={c.color} size={40} industry={c.industry} />
          <div style={{ minWidth: 0 }}>
            <div className="rh-label">{c.ticker}</div>
            <h1 className="rh-name" tabIndex={-1} data-autofocus>{c.name}</h1>
          </div>
        </div>
        {c.founder && <div className="rh-founder">Citizen-founded by <strong>{c.founder.name}</strong>{c.founder.id === state.player?.id || state.remote?.playerCompanies?.some((x) => x.ticker === c.ticker && x.isMine) ? ' (you)' : ''}</div>}
        <div className="rh-big num" aria-live="polite">{formatPenn(shown)}</div>
        <Delta abs={change} pct={base ? change / base : 0} when={when} />
        {(halted || stale) && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            {halted && <span className="pill denied">Trading halted</span>}
            {stale && <span className="pill rumor">Market data delayed</span>}
          </div>
        )}
      </div>
      <LineChart bare points={points} label={`${c.ticker} price, ${when}`} baseline={base} height={200} onScrub={setScrub} upColor={RH_UP} downColor={RH_DOWN} />
      <RangeBar label="Chart range" value={range} onChange={setRange} options={['1H', '4H', '1D', '1W'] as Range[]} />
      <div className="note" style={{ padding: '6px 20px 0' }}>Market time: 1 market day = {state.config.ticksPerDay.toLocaleString()} ticks{state.config.tickMs !== 60_000 ? ' (accelerated in this demo)' : ''}.</div>

      {pos && (
        <>
          <h2 className="rh-h2">Your position</h2>
          <div className="rh-pos">
            <div><dt>Your market value</dt><dd className="num rh-pos-big">{formatPenn(posValue)}</dd></div>
            <div><dt>Your average cost</dt><dd className="num rh-pos-big">{formatPenn(Math.round(pos.costBasis / pos.qty))}</dd></div>
          </div>
          <dl className="rh-stats one">
            <div><dt>Shares</dt><dd className="num">{pos.qty.toLocaleString()}</dd></div>
            <div><dt>Today&rsquo;s return</dt><dd className="num"><Change pct={ch.pct} abs={pos.qty * ch.abs} /></dd></div>
            <div><dt>Total return</dt><dd className="num"><Change pct={posValue / pos.costBasis - 1} abs={posValue - pos.costBasis} /></dd></div>
            <div><dt>Portfolio diversity</dt><dd className="num">{formatPct(nw.total ? posValue / nw.total : 0, 1, false)}</dd></div>
          </dl>
        </>
      )}

      <OpenOrders ticker={ticker} />
      {state.remote?.playerCompanies?.some((x) => x.ticker === ticker && x.isMine) && <FounderDesk ticker={ticker} />}

      <h2 className="rh-h2">About</h2>
      <div style={{ padding: '0 20px' }}>
        <p style={{ margin: '0 0 6px', lineHeight: 1.5 }}>
          {more ? c.profile : `${c.profile.slice(0, 150)}${c.profile.length > 150 ? '…' : ''}`}{' '}
          {c.profile.length > 150 && <button className="rh-link" onClick={() => setMore(!more)}>{more ? 'Show less' : 'Show more'}</button>}
        </p>
        <p className="note" style={{ fontStyle: 'italic', margin: 0 }}>&ldquo;{c.tagline}&rdquo;</p>
      </div>
      <dl className="rh-stats">
        <div><dt>CEO</dt><dd>{c.ceo}</dd></div>
        <div><dt>Founded</dt><dd>{c.founded}</dd></div>
        <div><dt>Sector</dt><dd>{SECTORS[c.sector].short}</dd></div>
        <div><dt>Industry</dt><dd style={{ textAlign: 'right' }}>{c.industry}</dd></div>
        <div><dt>Size</dt><dd>{TIERS[c.tier].label}</dd></div>
        <div><dt>Shares out</dt><dd className="num">{formatCount(c.sharesOutstanding)}</dd></div>
      </dl>

      <h2 className="rh-h2">Key statistics</h2>
      <dl className="rh-stats">
        <div><dt>Market cap</dt><dd className="num">{formatPenn(marketCap, { compact: true })}</dd></div>
        <div><dt>P/E ratio</dt><dd className="num">{eps > 0 ? (cm.price / eps).toFixed(1) : '—'}</dd></div>
        <div><dt>Open</dt><dd className="num">{formatPenn(cm.dayOpen)}</dd></div>
        <div><dt>Dividend/day</dt><dd className="num">{c.dividendPerDay ? formatPct(c.dividendPerDay, 2, false) : '—'}</dd></div>
        <div><dt>Today&rsquo;s high</dt><dd className="num">{formatPenn(cm.dayHigh)}</dd></div>
        <div><dt>Today&rsquo;s low</dt><dd className="num">{formatPenn(cm.dayLow)}</dd></div>
        <div><dt>Volatility</dt><dd>{c.volPerDay >= 0.03 ? 'High' : c.volPerDay >= 0.02 ? 'Medium' : 'Low'}</dd></div>
        <div><dt>Next earnings</dt><dd>{new Date(earningsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</dd></div>
      </dl>

      <h2 className="rh-h2">Fundamentals</h2>
      <dl className="rh-stats">
        <div><dt>EPS (annual)</dt><dd className="num">{formatPenn(eps)}</dd></div>
        <div><dt>Revenue</dt><dd className="num">{formatPenn(revenue, { compact: true })}</dd></div>
        <div><dt>Net margin</dt><dd className="num">{formatPct(eps < 0 ? -Math.abs(c.fundamentals.netMargin) : Math.abs(c.fundamentals.netMargin), 1, false)}</dd></div>
        <div><dt>Debt/equity</dt><dd className="num">{c.fundamentals.debtToEquity.toFixed(2)}</dd></div>
        <div><dt>Reports</dt><dd>{c.earningsEveryDays === 7 ? 'Weekly' : `Every ${c.earningsEveryDays / 7} wks`}</dd></div>
        <div><dt>Status</dt><dd>{eps > 0 ? 'Profitable' : 'Loss-making'}</dd></div>
      </dl>
      <div className="note" style={{ padding: '6px 20px 0' }}>EPS updates with each earnings report. Fictional figures for a fictional company.</div>

      <h2 className="rh-h2">News</h2>
      {related.length === 0 ? <div className="note" style={{ padding: '0 20px' }}>No recent coverage.</div> : (
        <ul className="rh-list">{related.map((a) => (
          <li key={a.id}><button className="rh-row" onClick={() => nav.go(`/app/times/article/${a.id}`)}>
            <span className="grow">
              <span className="t2" style={{ display: 'block', fontWeight: 700 }}>Jottonia Times <span style={{ fontWeight: 400 }}>· {timeAgo(a.at, now)}</span>{a.label === 'rumor' ? ' · RUMOR' : ''}</span>
              <span className="t1" style={{ display: 'block', whiteSpace: 'normal', marginTop: 2 }}>{a.headline}</span>
            </span>
          </button></li>
        ))}</ul>
      )}

      <div className="rh-bottom">
        <button className="rh-cta" onClick={() => (pos ? setTradeMenu(true) : setSide('buy'))} disabled={halted}>{halted ? 'Trading halted' : pos ? 'Trade' : 'Buy'}</button>
      </div>
      {tradeMenu && (
        <Sheet onClose={() => setTradeMenu(false)} label={`Trade ${ticker}`}>
          <div style={{ display: 'grid', gap: 10, ...robinTheme, ...tone(change >= 0) }}>
            <button className="rh-cta" onClick={() => { setTradeMenu(false); setSide('buy'); }}>Buy</button>
            <button className="rh-cta ghost" onClick={() => { setTradeMenu(false); setSide('sell'); }}>Sell</button>
          </div>
        </Sheet>
      )}
      {side && <OrderSheet ticker={ticker} initialSide={side} onClose={() => setSide(null)} />}
      {alertOpen && <AlertSheet ticker={ticker} onClose={() => setAlertOpen(false)} />}
    </div>
  );
}

function OpenOrders({ ticker }: { ticker?: string }) {
  const { state, actions } = useGame();
  const nav = useNav();
  const orders = (state.player?.limitOrders ?? []).filter((o) => !ticker || o.ticker === ticker);
  if (!orders.length) return null;
  return (
    <>
      <h2 className="rh-h2">{ticker ? 'Your orders' : 'Open orders'}</h2>
      <ul className="rh-list">{orders.map((o) => {
        const label = o.kind === 'stop' ? `Stop loss · sell ${o.qty.toLocaleString()} at ${formatPenn(o.price)}` : `Limit ${o.side} ${o.qty.toLocaleString()} at ${formatPenn(o.price)}`;
        return (
          <li key={o.id} className="rh-row" style={{ cursor: 'default' }}>
            <span className="grow" style={{ minWidth: 0 }}>
              {!ticker ? <button className="rh-link" onClick={() => nav.go(`/app/robinu/stock/${o.ticker}`)}>{o.ticker}</button> : null}
              <span className="t2" style={{ display: 'block' }}>{label}</span>
            </span>
            <button className="rh-cta ghost" style={{ width: 'auto', padding: '7px 14px', fontSize: '0.85em' }} onClick={() => actions.cancelLimitOrder(o.id)} aria-label={`Cancel ${label} for ${o.ticker}`}>Cancel</button>
          </li>
        );
      })}</ul>
    </>
  );
}

function CitizenCompanies() {
  const { state, mode } = useGame();
  const nav = useNav();
  const rows = state.remote?.playerCompanies ?? [];
  const mine = rows.find((r) => r.isMine);
  return (
    <>
      <h2 className="rh-h2">Citizen companies</h2>
      {mode !== 'online' ? (
        <div className="note" style={{ padding: '0 20px' }}>Citizens can found their own companies in the online Republic. Sign in or play as a guest to start one.</div>
      ) : (
        <>
          {rows.length === 0
            ? <div className="note" style={{ padding: '0 20px' }}>No citizen companies yet this round. Be the first.</div>
            : <ul className="rh-list">{rows.filter((r) => state.market.companies[r.ticker]).map((r) => <StockRow key={r.ticker} ticker={r.ticker} sub={`${r.name} · by ${r.isMine ? 'you' : r.founderName}`} />)}</ul>}
          <div style={{ padding: '12px 20px 0' }}>
            {mine
              ? <button className="rh-cta ghost" onClick={() => nav.go(`/app/robinu/stock/${mine.ticker}`)}>Your company: {mine.name}</button>
              : <button className="rh-cta ghost" onClick={() => nav.go('/app/robinu/found')}>Start a company · {formatPenn(FOUNDING.fee + FOUNDING.stake, { whole: true })}</button>}
          </div>
        </>
      )}
    </>
  );
}

const FOUND_ERR: Record<string, string> = {
  bad_name: 'Names need 3–28 letters, numbers, spaces or & . \' -', bad_ticker: 'Tickers are 3–4 capital letters.', ticker_taken: 'That ticker is taken.',
  name_taken: 'A company with that name already exists.', one_per_round: 'You can found one company per round.', exchange_full: 'The Exchange is full this round (50 citizen companies).',
  round_ending: 'The round ends within a day — wait for the next one.', insufficient_funds: 'You need Ꞩ250,000 in buying power.', online_only: 'Citizen companies are online only.',
  bad_sector: 'Pick a sector.', no_citizen: 'Finish your Citizen ID first.',
};

function suggestTicker(name: string) {
  const w = name.toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
  const letters = w.join('');
  if (!letters) return '';
  const cons = letters[0] + letters.slice(1).replace(/[AEIOU]/g, '');
  return (w.length > 1 ? w.map((x) => x[0]).join('') + cons.slice(1) : cons).slice(0, 4).padEnd(3, letters[1] ?? 'X');
}

function FoundCompany() {
  const { state, actions, mode } = useGame();
  const nav = useNav();
  const [name, setName] = useState('');
  const [ticker, setTicker] = useState('');
  const [tickerTouched, setTickerTouched] = useState(false);
  const [sector, setSector] = useState<Sector>('technology');
  const [industry, setIndustry] = useState(INDUSTRIES.find((i) => i.sector === 'technology')!.name);
  const [tagline, setTagline] = useState('');
  const [dividend, setDividend] = useState<'none' | 'low' | 'high'>('none');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = (tickerTouched ? ticker : suggestTicker(name)).toUpperCase();
  const nameClean = name.trim();
  const clientErr = nameClean.length < 3 ? 'bad_name' : !/^[A-Za-z0-9 &.'-]+$/.test(nameClean) ? 'bad_name' : !/^[A-Z]{3,4}$/.test(t) ? 'bad_ticker'
    : COMPANY_BY_TICKER[t] ? 'ticker_taken' : UNIVERSE.some((u) => u.name.toLowerCase() === nameClean.toLowerCase()) ? 'name_taken' : null;
  const cash = playerNetWorth(state).cash;
  const cost = FOUNDING.fee + FOUNDING.stake;
  if (mode !== 'online') return <><AppHeader back title="Start a company" /><div className="empty">Citizen companies are part of the online Republic.</div></>;
  return (
    <>
      <div className="rh-top"><button className="rh-icon-btn" onClick={() => nav.back()} aria-label="Back"><Icon name="back" size={24} /></button></div>
      <div className="rh-hero">
        <h1 className="rh-order-title" style={{ margin: '0 0 4px' }} tabIndex={-1} data-autofocus>Start a company</h1>
        <p className="note" style={{ margin: 0 }}>Incorporate, list on the Jottonia Exchange, and let every citizen trade your stock. It closes when the round ends.</p>
      </div>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (clientErr || busy) return;
        setBusy(true); setErr(null);
        const r = await actions.foundCompany({ name: nameClean, ticker: t, sector, industry, tagline: tagline.trim(), dividend }).catch((x: Error) => ({ ok: false, error: x.message }));
        setBusy(false);
        if (r.ok) nav.replace(`/app/robinu/stock/${t}`); // the form is done: Back from the new listing returns to Robin U
        else setErr(FOUND_ERR[r.error ?? ''] ?? r.error ?? 'Something went wrong.');
      }}>
        <div className="rh-field"><label htmlFor="co-name">Company name</label>
          <input id="co-name" className="rh-text" maxLength={28} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bullion Biscuits" autoComplete="off" /></div>
        <div className="rh-field"><label htmlFor="co-ticker">Ticker</label>
          <input id="co-ticker" className="rh-text num" maxLength={4} value={t} onChange={(e) => { setTickerTouched(true); setTicker(e.target.value.toUpperCase().replace(/[^A-Z]/g, '')); }} placeholder="BBIS" autoComplete="off" style={{ textTransform: 'uppercase', maxWidth: 110 }} /></div>
        <div className="rh-field"><label htmlFor="co-sector">Sector</label>
          <select id="co-sector" className="rh-select" value={sector} onChange={(e) => { const sct = e.target.value as Sector; setSector(sct); setIndustry(INDUSTRIES.find((i) => i.sector === sct)!.name); }}>
            {SECTOR_ORDER.map((x) => <option key={x} value={x}>{SECTORS[x].label}</option>)}
          </select></div>
        <div className="rh-field"><label htmlFor="co-industry">Industry</label>
          <select id="co-industry" className="rh-select" value={industry} onChange={(e) => setIndustry(e.target.value)}>
            {INDUSTRIES.filter((i) => i.sector === sector).map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
          </select></div>
        <div className="rh-field"><label htmlFor="co-tag">Slogan</label>
          <input id="co-tag" className="rh-text" maxLength={80} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Optional" autoComplete="off" /></div>
        <div className="rh-field"><span id="co-div">Dividend</span>
          <div role="radiogroup" aria-labelledby="co-div" className="rh-chips" style={{ padding: 0, width: '60%' }}>
            {(['none', 'low', 'high'] as const).map((d) => <button key={d} type="button" role="radio" aria-checked={dividend === d} className={dividend === d ? 'on' : ''} onClick={() => setDividend(d)}>{d === 'none' ? 'None' : d === 'low' ? 'Low' : 'High'}</button>)}
          </div></div>
        <dl className="rh-stats one" style={{ marginTop: 10 }}>
          <div><dt>Registration fee (non-refundable)</dt><dd className="num">{formatPenn(FOUNDING.fee, { whole: true })}</dd></div>
          <div><dt>Your founder shares</dt><dd className="num">{(FOUNDING.stake / FOUNDING.ipoPrice).toLocaleString()} at {formatPenn(FOUNDING.ipoPrice)}</dd></div>
          <div><dt>Total from buying power</dt><dd className="num">{formatPenn(cost, { whole: true })}</dd></div>
        </dl>
        <p className="note" style={{ padding: '10px 20px 0', lineHeight: 1.5 }}>
          Your company is a small, thinly traded stock moved by the same market as everyone else. Once a day you can pay {formatPenn(FOUNDING.launchCost, { whole: true })} to announce a product — it might be a hit or a flop. If the price sinks to Ꞩ1 the company goes bust and its shares are worthless. One company per citizen per round.
        </p>
        {(err || (nameClean && clientErr)) && <p role="alert" className="note" style={{ color: RH_DOWN, padding: '0 20px' }}>{err ?? FOUND_ERR[clientErr!]}</p>}
        <div style={{ padding: '14px 20px' }}>
          <button className="rh-cta" type="submit" disabled={!!clientErr || busy || cash < cost}>{busy ? 'Incorporating…' : cash < cost ? 'Not enough buying power' : `Found ${t || 'company'} · ${formatPenn(cost, { whole: true })}`}</button>
        </div>
      </form>
    </>
  );
}

function FounderDesk({ ticker }: { ticker: string }) {
  const { state, actions } = useGame();
  const row = state.remote?.playerCompanies?.find((x) => x.ticker === ticker);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!row) return null;
  const tpd = state.config.ticksPerDay;
  const readyIn = row.lastLaunchTick == null ? 0 : Math.max(0, tpd - (state.market.tick - Number(row.lastLaunchTick)));
  const readyMs = readyIn * state.config.tickMs;
  const cash = playerNetWorth(state).cash;
  return (
    <>
      <h2 className="rh-h2">Founder desk</h2>
      <div style={{ padding: '0 20px' }}>
        <p className="note" style={{ marginTop: 0 }}>Announce a product to move your stock. The market decides whether it&rsquo;s a hit or a flop — you won&rsquo;t know until the Times reports it.</p>
        <button className="rh-cta" disabled={busy || readyIn > 0 || cash < FOUNDING.launchCost} onClick={async () => {
          setBusy(true); setMsg(null);
          const r = await actions.companyAction(ticker, 'launch').catch((x: Error) => ({ ok: false, error: x.message }));
          setBusy(false);
          setMsg(r.ok ? { ok: true, text: 'Announced! Watch the Jottonia Times in the next minute.' } : { ok: false, text: r.error === 'cooldown' ? 'One announcement per market day.' : r.error === 'insufficient_funds' ? 'Not enough buying power.' : r.error ?? 'Could not announce.' });
        }}>{busy ? 'Announcing…' : readyIn > 0 ? `Next announcement in ${formatCountdown(readyMs)}` : `Announce a product · ${formatPenn(FOUNDING.launchCost, { whole: true })}`}</button>
        {msg && <p role="status" className="note" style={{ color: msg.ok ? RH_UP : RH_DOWN }}>{msg.text}</p>}
        <div className="rh-field" style={{ padding: '14px 0' }}>
          <span id="div-pol">Dividend policy</span>
          <div role="radiogroup" aria-labelledby="div-pol" className="rh-chips" style={{ padding: 0, width: '60%' }}>
            {(['none', 'low', 'high'] as const).map((d) => <button key={d} type="button" role="radio" aria-checked={row.dividend === d} className={row.dividend === d ? 'on' : ''}
              onClick={() => actions.setDividend(ticker, d)}>{d === 'none' ? 'None' : d === 'low' ? 'Low' : 'High'}</button>)}
          </div>
        </div>
        <p className="note" style={{ margin: 0 }}>Dividends pay every shareholder daily and drop the price by the same amount (that&rsquo;s how dividends work). Changes apply from the next market minute.</p>
      </div>
    </>
  );
}

const formatCount = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n.toLocaleString();

/** Full-screen order ticket: edit → review → swipe up to submit → filled. */
function OrderSheet({ ticker, initialSide, onClose }: { ticker: string; initialSide: Side; onClose: () => void }) {
  const { state, actions } = useGame();
  const [busy, setBusy] = useState(false);
  const [side] = useState<Side>(initialSide);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [qtyText, setQtyText] = useState('');
  const [otype, setOtype] = useState<'market' | 'limit' | 'stop'>('market');
  const [priceText, setPriceText] = useState('');
  const [placed, setPlaced] = useState<string | null>(null);
  const [done, setDone] = useState<Execution | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => idemKey('order'));
  const dlg = useRef<HTMLDivElement>(null);
  const qty = /^\d+$/.test(qtyText) ? Number(qtyText) : 0;
  const pv = previewOrder(state, { ticker, side, qty: qty || 1 })!;
  const owned = state.player!.positions[ticker]?.qty ?? 0;
  const cash = playerNetWorth(state).cash;
  const verb = side === 'buy' ? 'Buy' : 'Sell';
  const limitPrice = /^\d+(\.\d{0,2})?$/.test(priceText) ? Math.round(Number(priceText) * 100) : 0;
  const standing = otype !== 'market';
  const errs = !qty ? ['invalid_quantity' as const] : standing ? (limitPrice > 0 ? [] : ['invalid_quantity' as const]) : pv.errors;
  const LIMIT_ERR: Record<string, string> = {
    too_many: 'You can have up to 20 open orders.', no_shares: 'You need to own this stock to place a sell order.', invalid_price: 'Enter a price above zero.',
    stop_buy: 'Stop orders can only sell.', invalid_quantity: 'Check the number of shares.', unknown_ticker: 'That company is not listed.',
  };

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    (dlg.current?.querySelector('[data-autofocus]') as HTMLElement | null)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (step === 'review' && !done) setStep('edit'); else onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [onClose, step, done]);

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    if (standing) {
      try {
        const r = await actions.addLimitOrder({ ticker, side, kind: otype === 'stop' ? 'stop' : 'limit', qty, price: limitPrice });
        if (r.ok) setPlaced(otype === 'stop' ? `Stop-loss set: sell ${qty.toLocaleString()} ${ticker} if the price falls to ${formatPenn(limitPrice)}.` : `Limit order placed: ${side} ${qty.toLocaleString()} ${ticker} at ${formatPenn(limitPrice)} or ${side === 'buy' ? 'lower' : 'higher'}.`);
        else { setError(LIMIT_ERR[r.error ?? ''] ?? r.error ?? 'Could not place the order.'); setStep('edit'); }
      } catch (e) { setError(`Couldn't reach Robin U: ${(e as Error).message}.`); } finally { setBusy(false); }
      return;
    }
    try {
      const r = await actions.placeOrder({ ticker, side, qty, idempotencyKey: key, expectedTick: pv.quote.tick });
      if (r.ok) setDone(r.execution);
      else { setError(ORDER_ERROR_TEXT[r.error] ?? r.error); setStep('edit'); }
    } catch (e) {
      setError(`Couldn't reach Robin U: ${(e as Error).message}. Your order was not placed.`);
    } finally { setBusy(false); }
  };

  const host = typeof document !== 'undefined' ? document.querySelector('[data-app="robinu"]') : null;
  const ticket = (
    <div className="rh-order" role="dialog" aria-modal="true" aria-label={placed ? 'Order placed' : done ? 'Order filled' : `${verb} ${ticker}`} ref={dlg} style={{ ...robinTheme, ...tone(side === 'buy') }}>
      {placed ? (
        <div className="rh-order-body" style={{ display: 'grid', placeItems: 'center', textAlign: 'center', padding: '0 24px' }}>
          <div>
            <div className="rh-check" aria-hidden="true"><Icon name="check" size={40} weight={3} /></div>
            <h2 style={{ margin: '18px 0 6px', fontSize: '1.6em' }}>Order placed</h2>
            <p style={{ margin: 0, lineHeight: 1.5 }}>{placed}</p>
            <p className="note">Good until the round ends. Robin U checks it every market tick; cancel any time from the stock page.</p>
          </div>
          <div style={{ alignSelf: 'end', width: '100%' }}><button className="rh-cta" data-autofocus onClick={onClose}>Done</button></div>
        </div>
      ) : done ? (
        <div className="rh-order-body" style={{ display: 'grid', placeItems: 'center', textAlign: 'center', padding: '0 24px' }}>
          <div>
            <div className="rh-check" aria-hidden="true"><Icon name="check" size={40} weight={3} /></div>
            <h2 style={{ margin: '18px 0 6px', fontSize: '1.6em' }}>Order filled</h2>
            <p style={{ margin: 0, lineHeight: 1.5 }}>You {done.side === 'buy' ? 'bought' : 'sold'} {done.qty.toLocaleString()} {done.qty === 1 ? 'share' : 'shares'} of {ticker} at <strong className="num">{formatPenn(done.price)}</strong>.</p>
            <p className="note">Fee {formatPenn(done.fee)} · {done.side === 'buy' ? 'Total cost' : 'Credit'} {formatPenn(Math.abs(done.net))}{done.realizedPnl !== undefined ? ` · Realised ${formatPenn(done.realizedPnl, { sign: true })}` : ''}</p>
          </div>
          <div style={{ alignSelf: 'end', width: '100%' }}><button className="rh-cta" data-autofocus onClick={onClose}>Done</button></div>
        </div>
      ) : (
        <>
          <div className="rh-top">
            <button className="rh-icon-btn" onClick={step === 'review' ? () => setStep('edit') : onClose} aria-label={step === 'review' ? 'Edit order' : 'Close'}>
              <Icon name={step === 'review' ? 'back' : 'close'} size={22} />
            </button>
          </div>
          <div className="rh-order-body">
            <h2 className="rh-order-title">{verb} {ticker}</h2>
            <div className="rh-field">
              <label htmlFor="otype">Order type</label>
              {step === 'edit' ? (
                <select id="otype" className="rh-select" value={otype} onChange={(e) => setOtype(e.target.value as typeof otype)}>
                  <option value="market">Market order</option>
                  <option value="limit">Limit order</option>
                  {side === 'sell' && <option value="stop">Stop loss</option>}
                </select>
              ) : <span className="rh-muted-strong">{otype === 'market' ? 'Market order' : otype === 'limit' ? 'Limit order' : 'Stop loss'}</span>}
            </div>
            {standing && (
              <div className="rh-field">
                <label htmlFor="lprice">{otype === 'stop' ? 'Stop price' : 'Limit price'}</label>
                {step === 'edit'
                  ? <input id="lprice" className="rh-qty num" inputMode="decimal" placeholder={(pv.quote.mid / 100).toFixed(2)} autoComplete="off" value={priceText}
                    onChange={(e) => setPriceText(e.target.value.replace(/[^\d.]/g, '').slice(0, 12))} />
                  : <span className="rh-qty num" style={{ width: 'auto' }}>{formatPenn(limitPrice)}</span>}
              </div>
            )}
            <div className="rh-field">
              <label htmlFor="qty">Shares</label>
              {step === 'edit'
                ? <input id="qty" data-autofocus className="rh-qty num" inputMode="numeric" placeholder="0" autoComplete="off" value={qtyText}
                  onChange={(e) => setQtyText(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !errs.length) setStep('review'); }} />
                : <span className="rh-qty num" style={{ width: 'auto' }}>{qty.toLocaleString()}</span>}
            </div>
            <div className="rh-field"><span style={{ color: 'var(--rh)' }}>Market price</span><span className="num">{formatPenn(pv.quote.mid)}</span></div>
            {step === 'edit' && (
              <div className="rh-chips">
                {[1, 10, 100].map((n) => <button key={n} onClick={() => setQtyText(String(n))}>{n}</button>)}
                <button onClick={() => setQtyText(String(side === 'buy' ? pv.maxAffordable : owned))} disabled={(side === 'buy' ? pv.maxAffordable : owned) < 1}>Max</button>
              </div>
            )}
            <div className="rh-field total"><span>{side === 'buy' ? 'Estimated cost' : 'Estimated credit'}</span><span className="num">{!qty ? formatPenn(0) : standing && limitPrice ? `≈ ${formatPenn(limitPrice * qty)}` : formatPenn(Math.abs(pv.net))}</span></div>
            {step === 'review' && (
              <div style={{ padding: '14px 20px' }}>
                <p style={{ margin: '0 0 10px', lineHeight: 1.5 }}>
                  {otype === 'market'
                    ? <>You are placing a market order to {side} {qty.toLocaleString()} {qty === 1 ? 'share' : 'shares'} of {ticker}. It fills at the dealer&rsquo;s price on market tick #{pv.quote.tick}; if the market ticks first you&rsquo;ll be asked to review the new price.</>
                    : otype === 'limit'
                      ? <>Robin U will {side} {qty.toLocaleString()} {ticker} when it can fill at {formatPenn(limitPrice)} or {side === 'buy' ? 'less' : 'more'} per share (spread, slippage and the fee included in the fill price check). Good until the round ends. {side === 'buy' ? 'Cash isn’t reserved: if you can’t afford it when it triggers, it’s cancelled.' : ''}</>
                      : <>If the bid falls to {formatPenn(limitPrice)} or lower, Robin U sells {qty.toLocaleString()} {ticker} at the market price — which can be lower than your stop in a fast fall. Good until the round ends.</>}
                </p>
                {!standing && <dl className="rh-stats one" style={{ padding: 0 }}>
                  <div><dt>Bid / ask</dt><dd className="num">{formatPenn(pv.quote.bid)} / {formatPenn(pv.quote.ask)}</dd></div>
                  <div><dt>Est. price per share</dt><dd className="num">{formatPenn(pv.price)}</dd></div>
                  <div><dt>Size slippage</dt><dd className="num">{pv.slippageBps.toFixed(1)} bps</dd></div>
                  <div><dt>Fee</dt><dd className="num">{formatPenn(pv.fee)}</dd></div>
                </dl>}
              </div>
            )}
            {qty > 0 && ((!standing && pv.errors.length > 0) || error) && (
              <div role="alert" className="note" style={{ color: RH_DOWN, padding: '10px 20px' }}>{error ?? ORDER_ERROR_TEXT[pv.errors[0]]}</div>
            )}
          </div>
          <div className="rh-order-foot">
            {step === 'edit' ? (
              <>
                <div className="note" style={{ textAlign: 'center', marginBottom: 10 }}>
                  {side === 'buy' ? `${formatPenn(cash)} buying power available` : `${owned.toLocaleString()} ${owned === 1 ? 'share' : 'shares'} available`}
                </div>
                <button className="rh-cta" onClick={() => setStep('review')} disabled={errs.length > 0}>Review order</button>
              </>
            ) : <SwipeToSubmit busy={busy} disabled={!standing && pv.errors.length > 0} onSubmit={submit} />}
          </div>
        </>
      )}
    </div>
  );
  // Rendered into the app window (not the scrolling page) so it always fills the screen.
  return host ? createPortal(ticket, host) : ticket;
}

/** Swipe up (touch/mouse) or press Enter/Space (keyboard) to submit. */
function SwipeToSubmit({ onSubmit, busy, disabled }: { onSubmit: () => void; busy: boolean; disabled: boolean }) {
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const THRESHOLD = -70;
  return (
    <div className="rh-swipe">
      <button className="rh-swipe-knob" data-autofocus disabled={busy || disabled}
        style={{ transform: `translateY(${dy}px)`, transition: start.current == null ? undefined : 'none' }}
        aria-label="Submit order. Swipe up, or press Enter."
        onPointerDown={(e) => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current != null) setDy(Math.min(0, Math.max(-96, e.clientY - start.current))); }}
        onPointerUp={() => { const fire = dy <= THRESHOLD; start.current = null; setDy(0); if (fire) onSubmit(); }}
        onPointerCancel={() => { start.current = null; setDy(0); }}
        onClick={(e) => { if (e.detail === 0) onSubmit(); }}>
        <Icon name="up" size={26} weight={3} />
      </button>
      <div className="rh-swipe-label">{busy ? 'Submitting…' : 'Swipe up to submit'}</div>
    </div>
  );
}

function AlertSheet({ ticker, onClose }: { ticker: string; onClose: () => void }) {
  const { state, actions } = useGame();
  const price = state.market.companies[ticker]?.price ?? 0;
  const [op, setOp] = useState<'above' | 'below'>('above');
  const [text, setText] = useState((price / 100).toFixed(2));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const alerts = (state.player?.priceAlerts ?? []).filter((a) => a.ticker === ticker);
  const minor = Math.round(Number(text.replace(/[^\d.]/g, '')) * 100);
  const valid = Number.isSafeInteger(minor) && minor > 0;
  const ERR: Record<string, string> = { too_many: 'You can have up to 10 alerts. Remove one first.', invalid_price: 'Enter a price above zero.', unknown_ticker: 'Unknown stock.' };
  return (
    <Sheet onClose={onClose} label={`Price alerts for ${ticker}`}>
      <div style={robinTheme}>
        <h2 style={{ margin: '0 0 4px' }}>Price alert · {ticker}</h2>
        <p className="note" style={{ marginTop: 0 }}>Now {formatPenn(price)}. We&rsquo;ll notify you once when the price crosses your level, then the alert clears.</p>
        <Segmented label="Alert direction" value={op} onChange={setOp} options={[{ value: 'above', label: 'Rises to' }, { value: 'below', label: 'Falls to' }]} />
        <label htmlFor="alert-price" style={{ display: 'block', fontWeight: 600, margin: '14px 0 6px' }}>Price (P)</label>
        <input id="alert-price" className="input num" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
        <button className="btn" style={{ marginTop: 12 }} disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          try {
            const r = await actions.addAlert(ticker, op, minor);
            setMsg(r.ok ? { ok: true, text: `Alert set: ${ticker} ${op === 'above' ? '≥' : '≤'} ${formatPenn(minor)}` } : { ok: false, text: ERR[r.error ?? ''] ?? 'Could not set that alert.' });
          } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
        }}>Set alert</button>
        {alerts.length > 0 && (
          <>
            <h3 className="section-title" style={{ marginTop: 18 }}>Active alerts</h3>
            <ul className="list">
              {alerts.map((a) => (
                <li key={a.id} className="row" style={{ cursor: 'default' }}>
                  <Icon name="bell" size={18} />
                  <span className="grow">{a.op === 'above' ? 'Rises to' : 'Falls to'} <strong className="num">{formatPenn(a.price)}</strong></span>
                  <button className="btn small secondary" onClick={() => actions.removeAlert(a.id)} aria-label={`Remove alert at ${formatPenn(a.price)}`}>Remove</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Activity() {
  const { state, now } = useGame();
  const p = state.player!;
  const divs = state.ledger.txs.filter((t) => t.kind === 'dividend').reverse();
  const [tab, setTab] = useState<'trades' | 'dividends'>('trades');
  return (
    <>
      <AppHeader back title="History" />
      <div className="section" style={{ marginTop: 0 }}>
        <Segmented label="History type" value={tab} onChange={setTab} options={[{ value: 'trades', label: `Trades (${p.executions.length})` }, { value: 'dividends', label: `Dividends (${divs.length})` }]} />
      </div>
      <div className="section">
        {tab === 'trades' ? (p.executions.length === 0 ? <div className="empty">No trades this season.</div> : (
          <ul className="list">{p.executions.map((e) => (
            <li key={e.id} className="row" style={{ cursor: 'default' }}>
              <span className={`pill ${e.side === 'buy' ? 'confirmed' : 'denied'}`}>{e.side.toUpperCase()}</span>
              <span className="grow"><span className="t1" style={{ display: 'block' }}>{e.qty.toLocaleString()} {e.ticker} @ {formatPenn(e.price)}</span><span className="t2" style={{ display: 'block' }}>{timeAgo(e.at, now)} · fee {formatPenn(e.fee)}{e.realizedPnl !== undefined ? ` · P/L ${formatPenn(e.realizedPnl, { sign: true })}` : ''}</span></span>
              <Money v={e.net} sign className={e.net >= 0 ? 'up' : ''} />
            </li>
          ))}</ul>
        )) : (divs.length === 0 ? <div className="empty">No dividends yet. Dividend payers distribute once per market day.</div> : (
          <ul className="list">{divs.map((t) => (
            <li key={t.id} className="row" style={{ cursor: 'default' }}>
              <Icon name="coin" />
              <span className="grow"><span className="t1" style={{ display: 'block' }}>{t.memo}</span><span className="t2" style={{ display: 'block' }}>{timeAgo(t.at, now)}</span></span>
              <Money v={t.entries.find((x) => x.account.startsWith('cash:'))!.amount} sign className="up" />
            </li>
          ))}</ul>
        ))}
      </div>
    </>
  );
}

/** A citizen company founded moments ago: shares are already in the founder's portfolio, but trading (and the first
 * quote) only start with the next market tick. */
function ListingPending({ ticker }: { ticker: string }) {
  const { state } = useGame();
  const nav = useNav();
  const c = COMPANY_BY_TICKER[ticker];
  const pos = state.player?.positions[ticker];
  return (
    <>
      <div className="rh-top"><button className="rh-icon-btn" onClick={() => nav.back()} aria-label="Back"><Icon name="back" size={24} /></button></div>
      <div className="rh-hero">
        <h1 className="rh-order-title" style={{ margin: '0 0 4px' }} tabIndex={-1} data-autofocus>{c?.name ?? ticker}</h1>
        <p className="note" style={{ margin: 0 }}>{ticker} · Listing on the Jottonia Exchange…</p>
      </div>
      <div className="section">
        <div className="card" role="status">
          <strong>Your IPO is being processed.</strong>
          <p className="note">Trading opens at the next market tick (within about a minute). This page will switch to the live chart on its own.</p>
          {pos && <p className="note">You hold <strong>{pos.qty.toLocaleString()}</strong> founder shares.</p>}
        </div>
      </div>
    </>
  );
}
