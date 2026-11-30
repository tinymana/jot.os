import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  COMPANY_BY_TICKER, dayChange, formatPenn, formatPct, listedDefs, nextEarningsTick, ORDER_ERROR_TEXT,
  playerNetWorth, previewOrder, SECTOR_ORDER, SECTORS, TIERS, type CompanyDef, type Execution, type Sector, type Side, type Tier,
} from '../engine';
import { idemKey, useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { LineChart, type Point } from '../ui/Chart';
import { AppHeader, Change, CompanyBadge, Money, Segmented, Sheet, timeAgo } from '../ui/common';
import { Icon } from '../ui/Icons';

export const robinTheme = {
  '--app-bg': '#07110d', '--app-ink': '#eef7f2', '--app-accent': '#2fd59b', '--app-accent-ink': '#04140d',
  '--app-card': 'rgba(255,255,255,0.05)', '--app-card-2': 'rgba(255,255,255,0.1)', '--app-line': 'rgba(255,255,255,0.08)',
  '--app-muted': '#86a196', '--sheet-bg': '#0f1c17',
} as CSSProperties;

export default function RobinU({ sub }: AppProps) {
  const { state } = useGame();
  const [view, arg] = sub;
  return (
    <div className="app-scroll" style={robinTheme}>
      {view === 'stock' && arg && COMPANY_BY_TICKER[arg] && state.market.companies[arg] ? <StockDetail ticker={arg} />
        : view === 'activity' ? <Activity />
          : view === 'markets' ? <Markets initialSector={(arg as Sector) in SECTORS ? (arg as Sector) : 'all'} />
            : <Portfolio />}
    </div>
  );
}

function Portfolio() {
  const { state, now } = useGame();
  const nav = useNav();
  const p = state.player!;
  const nw = playerNetWorth(state);
  const [q, setQ] = useState('');
  const positions = Object.values(p.positions);
  const todayPnl = positions.reduce((s, pos) => s + pos.qty * dayChange(state.market, pos.ticker).abs, 0);
  const points: Point[] = p.equityHistory.length > 1 ? p.equityHistory : [];
  // Only companies actually listed in this market (online, the server lists new companies via IPO).
  const listed = listedDefs(state.market);
  const movers = useMemo(() => listed.filter((c) => c.tier === 'mega' || c.tier === 'large').map((c) => ({ c, ch: dayChange(state.market, c.ticker).pct })).sort((a, b) => b.ch - a.ch), [state.market.tick, listed.length]); // eslint-disable-line
  const results = q ? searchListings(listed, q).slice(0, 25) : [];
  const stale = now - state.market.lastTickAt > state.config.tickMs * 3;

  return (
    <>
      <AppHeader title="Robin U" right={<button className="btn small secondary" onClick={() => nav.go('/app/robinu/activity')}>History</button>} />
      <div className="section" style={{ marginTop: 0 }}>
        <div className="note">Net worth this season</div>
        <div style={{ fontSize: '2.1em', fontWeight: 800, letterSpacing: '-0.02em' }} className="num">{formatPenn(nw.total)}</div>
        <Change pct={nw.total / state.config.startingCash - 1} abs={nw.total - state.config.startingCash} />
        <span className="note"> since season start</span>
        <div style={{ marginTop: 12 }}>
          <LineChart points={points} label="Net worth this season" baseline={state.config.startingCash} height={150} />
        </div>
        <div className="note" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{stale ? '⚠ Market data delayed' : `Updated ${timeAgo(state.market.lastTickAt, now)}`}</span>
          <span>Fame is not counted as money</span>
        </div>
      </div>

      <div className="section">
        <div className="card kv" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
          <div><dt>Buying power</dt><dd><Money v={nw.cash} compact /></dd></div>
          <div><dt>Investments</dt><dd><Money v={nw.securities} compact /></dd></div>
          <div><dt>Today</dt><dd><Change pct={nw.securities ? todayPnl / nw.securities : 0} /></dd></div>
        </div>
      </div>

      <div className="section">
        <h2 className="section-title">Holdings</h2>
        {positions.length === 0 ? (
          <div className="card empty">You don&rsquo;t own any stocks yet. Pick a company below — or read the Jottonia Times for ideas.</div>
        ) : (
          <ul className="list">
            {positions.map((pos) => {
              const c = COMPANY_BY_TICKER[pos.ticker];
              const value = pos.qty * state.market.companies[pos.ticker].price;
              const ret = value / pos.costBasis - 1;
              return (
                <li key={pos.ticker}>
                  <button className="row" onClick={() => nav.go(`/app/robinu/stock/${pos.ticker}`)}>
                    <CompanyBadge ticker={c.ticker} color={c.color} />
                    <span className="grow"><span className="t1" style={{ display: 'block' }}>{c.ticker}</span><span className="t2" style={{ display: 'block' }}>{pos.qty.toLocaleString()} shares</span></span>
                    <span style={{ textAlign: 'right' }}><Money v={value} /><br /><Change pct={ret} className="t2" /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="section">
        <h2 className="section-title">Today&rsquo;s movers</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {[...movers.slice(0, 2), ...movers.slice(-2).reverse()].map(({ c, ch }) => (
            <button key={c.ticker} className="card" style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit' }} onClick={() => nav.go(`/app/robinu/stock/${c.ticker}`)}>
              <strong>{c.ticker}</strong> <Change pct={ch} />
              <div className="note" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <h2 className="section-title">Watchlist</h2>
        {p.watchlist.length === 0 ? <div className="note">Tap ☆ on any stock to watch it.</div> : (
          <ul className="list">{p.watchlist.map((t) => <StockRow key={t} ticker={t} />)}</ul>
        )}
      </div>

      <div className="section">
        <h2 className="section-title">Jottonia Exchange · {listed.length.toLocaleString()} listings</h2>
        <label className="sr-only" htmlFor="stock-search">Search stocks</label>
        <div style={{ position: 'relative', marginBottom: 6 }}>
          <Icon name="search" size={18} style={{ position: 'absolute', left: 12, top: 14, opacity: 0.6 }} />
          <input id="stock-search" className="input" style={{ paddingLeft: 38 }} placeholder="Search ticker, company, industry or sector" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {q ? (
          <>
            <ul className="list">{results.map((c) => <StockRow key={c.ticker} ticker={c.ticker} />)}</ul>
            {results.length === 0 && <div className="empty">No listings match &ldquo;{q}&rdquo;.</div>}
          </>
        ) : <SectorGrid />}
        <button className="btn secondary" style={{ width: '100%', marginTop: 10 }} onClick={() => nav.go('/app/robinu/markets')}>Browse all listings</button>
      </div>
      <p className="note" style={{ padding: '0 18px' }}>Robin U is a fictional brokerage in a game. Spenn has no real-world value; nothing here is investment advice.</p>
    </>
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
    const base = searchListings(listed, q).filter((c) => (sector === 'all' || c.sector === sector) && (tier === 'all' || c.tier === tier) && (industry === 'all' || c.industry === industry));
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

function StockRow({ ticker, detail }: { ticker: string; detail?: boolean }) {
  const { state } = useGame();
  const nav = useNav();
  const c = COMPANY_BY_TICKER[ticker];
  const cm = state.market.companies[ticker];
  if (!c || !cm) return null;
  const ch = dayChange(state.market, ticker);
  const spark = cm.raw.length > 1 ? cm.raw.slice(-60).map((v, i) => ({ t: i, v })) : [];
  return (
    <li>
      <button className="row" onClick={() => nav.go(`/app/robinu/stock/${ticker}`)} aria-label={`${c.name}, ${formatPenn(cm.price)}, ${formatPct(ch.pct)} today`}>
        <CompanyBadge ticker={c.ticker} color={c.color} size={36} />
        <span className="grow" style={{ minWidth: 0 }}><span className="t1" style={{ display: 'block' }}>{c.ticker}</span><span className="t2" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{detail ? `${c.name} · ${c.industry}` : c.name}</span></span>
        <span style={{ width: 64 }} aria-hidden="true"><LineChart points={spark} label="" height={28} compact baseline={cm.dayOpen} /></span>
        <span style={{ textAlign: 'right', minWidth: 84 }}><Money v={cm.price} /><br /><Change pct={ch.pct} className="t2" /></span>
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
  const [range, setRange] = useState<Range>('4H');
  const [side, setSide] = useState<Side | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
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
    return [...cm.candles.slice(-n).map((cd) => ({ t: cd.t, v: cd.c })), { t: state.market.lastTickAt, v: cm.price }];
  }, [range, state.market.tick, ticker]); // eslint-disable-line

  const earningsTick = state.remote?.earnings[ticker] ?? nextEarningsTick(state.seed, state.config, ticker, state.market.tick);
  const earningsAt = state.market.lastTickAt + (earningsTick - state.market.tick) * state.config.tickMs;
  const related = state.news.filter((a) => a.tickers.includes(ticker)).slice(0, 5);
  const marketCap = cm.price * c.sharesOutstanding;
  const eps = cm.eps ?? c.fundamentals.eps;
  const epsRatio = c.fundamentals.eps ? eps / c.fundamentals.eps : 1;
  const revenue = Math.round(c.fundamentals.revenue * (epsRatio > 0 ? Math.sqrt(epsRatio) : 1));

  return (
    <>
      <AppHeader back title={<span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><CompanyBadge ticker={c.ticker} color={c.color} size={34} />{c.ticker}</span>}
        right={<div style={{ display: 'flex', gap: 6 }}>
          <button className="btn small secondary" onClick={() => setAlertOpen(true)} aria-label={`Price alerts for ${ticker}${myAlerts.length ? `, ${myAlerts.length} set` : ''}`}><Icon name="bell" size={16} />{myAlerts.length ? ` ${myAlerts.length}` : ''}</button>
          <button className="btn small secondary" aria-pressed={watching} onClick={() => actions.toggleWatch(ticker)}>{watching ? '★ Watching' : '☆ Watch'}</button>
        </div>} />
      <div className="section" style={{ marginTop: 0 }}>
        <div className="note">{c.name} · {SECTORS[c.sector].label} · {c.industry} · {TIERS[c.tier].label}</div>
        <div style={{ fontSize: '2.2em', fontWeight: 800 }} className="num">{formatPenn(cm.price)}</div>
        <Change pct={ch.pct} abs={ch.abs} /> <span className="note">today</span>
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          {halted && <span className="pill denied">Trading halted</span>}
          {stale && <span className="pill rumor">Market data delayed</span>}
          <span className="note">Last tick {new Date(state.market.lastTickAt).toLocaleTimeString()}</span>
        </div>
      </div>
      <div style={{ padding: '0 6px' }}><LineChart points={points} label={`${c.ticker} price, ${range}`} height={190} /></div>
      <div className="section" style={{ marginTop: 8 }}>
        <Segmented label="Chart range" value={range} onChange={setRange}
          options={[{ value: '1H', label: '1H' }, { value: '4H', label: '4H' }, { value: '1D', label: '1D' }, { value: '1W', label: '1W' }]} />
        <div className="note" style={{ marginTop: 6 }}>Ranges are in market time (1 market day = {state.config.ticksPerDay.toLocaleString()} ticks{state.config.tickMs !== 60_000 ? ', accelerated in this demo' : ''}).</div>
      </div>

      {pos && (
        <div className="section">
          <h2 className="section-title">Your position</h2>
          <div className="card kv">
            <div><dt>Shares</dt><dd className="num">{pos.qty.toLocaleString()}</dd></div>
            <div><dt>Market value</dt><dd><Money v={pos.qty * cm.price} /></dd></div>
            <div><dt>Average cost</dt><dd><Money v={Math.round(pos.costBasis / pos.qty)} /></dd></div>
            <div><dt>Total return</dt><dd><Change pct={(pos.qty * cm.price) / pos.costBasis - 1} /></dd></div>
          </div>
        </div>
      )}

      <div className="section">
        <h2 className="section-title">Stats</h2>
        <dl className="card kv" style={{ margin: 0 }}>
          <div><dt>Day open</dt><dd><Money v={cm.dayOpen} /></dd></div>
          <div><dt>Day range</dt><dd className="num">{formatPenn(cm.dayLow)} – {formatPenn(cm.dayHigh)}</dd></div>
          <div><dt>Market cap</dt><dd><Money v={marketCap} compact /></dd></div>
          <div><dt>Dividend (per market day)</dt><dd>{c.dividendPerDay ? formatPct(c.dividendPerDay, 2, false) : 'None'}</dd></div>
          <div><dt>Volatility</dt><dd>{c.volPerDay >= 0.03 ? 'High' : c.volPerDay >= 0.02 ? 'Medium' : 'Low'}</dd></div>
          <div><dt>Next earnings</dt><dd>{new Date(earningsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</dd></div>
        </dl>
      </div>

      <div className="section">
        <h2 className="section-title">Fundamentals</h2>
        <dl className="card kv" style={{ margin: 0 }}>
          <div><dt>P/E ratio</dt><dd className="num">{eps > 0 ? (cm.price / eps).toFixed(1) : 'n/m (loss)'}</dd></div>
          <div><dt>EPS (annual)</dt><dd><Money v={eps} /></dd></div>
          <div><dt>Revenue (annual)</dt><dd><Money v={revenue} compact /></dd></div>
          <div><dt>Net margin</dt><dd className="num">{formatPct(eps < 0 ? -Math.abs(c.fundamentals.netMargin) : Math.abs(c.fundamentals.netMargin), 1, false)}</dd></div>
          <div><dt>Debt / equity</dt><dd className="num">{c.fundamentals.debtToEquity.toFixed(2)}</dd></div>
          <div><dt>Earnings reports</dt><dd>{c.earningsEveryDays === 7 ? 'Weekly' : `Every ${c.earningsEveryDays / 7} weeks`}</dd></div>
        </dl>
        <div className="note" style={{ marginTop: 6 }}>EPS updates with each earnings report. Fictional figures for a fictional company.</div>
      </div>

      <div className="section">
        <h2 className="section-title">About</h2>
        <p style={{ margin: '0 0 6px', fontStyle: 'italic' }}>&ldquo;{c.tagline}&rdquo;</p>
        <p style={{ margin: 0, lineHeight: 1.5, fontSize: '0.92em' }}>{c.profile}</p>
        <p className="note">CEO {c.ceo} · Founded {c.founded} · {c.sharesOutstanding.toLocaleString()} shares outstanding</p>
      </div>

      <div className="section">
        <h2 className="section-title">In the news</h2>
        {related.length === 0 ? <div className="note">No recent coverage.</div> : (
          <ul className="list">{related.map((a) => (
            <li key={a.id}><button className="row" onClick={() => nav.go(`/app/times/article/${a.id}`)}>
              <span className="grow"><span className="t1" style={{ display: 'block', whiteSpace: 'normal' }}>{a.headline}</span><span className="t2" style={{ display: 'block' }}>{a.label === 'rumor' ? 'RUMOR · ' : ''}{timeAgo(a.at, now)}</span></span>
            </button></li>
          ))}</ul>
        )}
      </div>

      <div style={{ position: 'sticky', bottom: 0, padding: '12px 18px', background: 'linear-gradient(180deg, transparent, var(--app-bg) 30%)', boxShadow: '0 90px 0 0 var(--app-bg)' }}>
        <div className="btn-row">
          <button className="btn" onClick={() => setSide('buy')} disabled={halted}>Buy</button>
          <button className="btn secondary" onClick={() => setSide('sell')} disabled={halted || !pos}>Sell</button>
        </div>
      </div>
      {side && <OrderSheet ticker={ticker} initialSide={side} onClose={() => setSide(null)} />}
      {alertOpen && <AlertSheet ticker={ticker} onClose={() => setAlertOpen(false)} />}
    </>
  );
}

function OrderSheet({ ticker, initialSide, onClose }: { ticker: string; initialSide: Side; onClose: () => void }) {
  const { state, actions } = useGame();
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<Side>(initialSide);
  const [qtyText, setQtyText] = useState('10');
  const [done, setDone] = useState<Execution | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => idemKey('order'));
  const qty = /^\d+$/.test(qtyText) ? Number(qtyText) : NaN;
  const pv = previewOrder(state, { ticker, side, qty })!;
  const c = COMPANY_BY_TICKER[ticker];

  if (done) {
    return (
      <Sheet onClose={onClose} label="Order filled">
        <div style={{ textAlign: 'center', padding: '10px 0 4px', ...robinTheme }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: 'var(--up)', color: '#04140d', display: 'grid', placeItems: 'center', margin: '0 auto' }}><Icon name="check" size={34} weight={3} /></div>
          <h2 style={{ margin: '12px 0 4px' }}>Order filled</h2>
          <p style={{ margin: 0 }}>{done.side === 'buy' ? 'Bought' : 'Sold'} {done.qty.toLocaleString()} {ticker} at <strong className="num">{formatPenn(done.price)}</strong></p>
          <p className="note">Fee {formatPenn(done.fee)} · {done.side === 'buy' ? 'Total cost' : 'Proceeds'} {formatPenn(Math.abs(done.net))}{done.realizedPnl !== undefined ? ` · Realised ${formatPenn(done.realizedPnl, { sign: true })}` : ''}</p>
          <button className="btn" onClick={onClose} autoFocus>Done</button>
        </div>
      </Sheet>
    );
  }

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await actions.placeOrder({ ticker, side, qty, idempotencyKey: key, expectedTick: pv.quote.tick });
      if (r.ok) setDone(r.execution);
      else setError(ORDER_ERROR_TEXT[r.error] ?? r.error);
    } catch (e) {
      setError(`Couldn't reach Robin U: ${(e as Error).message}. Your order was not placed.`);
    } finally { setBusy(false); }
  };

  return (
    <Sheet onClose={onClose} label={`${side === 'buy' ? 'Buy' : 'Sell'} ${ticker}`}>
      <div style={robinTheme}>
        <h2 style={{ margin: '0 0 4px' }}>{side === 'buy' ? 'Buy' : 'Sell'} {c.name}</h2>
        <p className="note" style={{ marginTop: 0 }}>Market order · fills instantly at the simulated dealer&rsquo;s price</p>
        <Segmented label="Order side" value={side} onChange={setSide} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
        <label htmlFor="qty" style={{ display: 'block', fontWeight: 600, margin: '14px 0 6px' }}>Shares</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn small secondary" aria-label="Decrease" onClick={() => setQtyText(String(Math.max(1, (qty || 1) - (qty > 100 ? 10 : 1))))}><Icon name="minus" size={18} /></button>
          <input id="qty" className="input num" inputMode="numeric" value={qtyText} onChange={(e) => setQtyText(e.target.value.replace(/[^\d]/g, '').slice(0, 9))} style={{ textAlign: 'center', fontSize: '1.3em', fontWeight: 700 }} />
          <button className="btn small secondary" aria-label="Increase" onClick={() => setQtyText(String((qty || 0) + (qty >= 100 ? 10 : 1)))}><Icon name="plus" size={18} /></button>
          <button className="btn small secondary" onClick={() => setQtyText(String(pv.maxAffordable))} disabled={pv.maxAffordable < 1}>Max</button>
        </div>
        <dl className="card kv" style={{ margin: '14px 0' }}>
          <div><dt>Bid / Ask</dt><dd className="num">{formatPenn(pv.quote.bid)} / {formatPenn(pv.quote.ask)}</dd></div>
          <div><dt>Est. price / share</dt><dd><Money v={pv.price} /></dd></div>
          <div><dt>Size slippage</dt><dd className="num">{pv.slippageBps.toFixed(1)} bps</dd></div>
          <div><dt>Fee</dt><dd><Money v={pv.fee} /></dd></div>
          <div><dt>{side === 'buy' ? 'Estimated total' : 'Estimated proceeds'}</dt><dd style={{ fontSize: '1.15em' }}><Money v={Math.abs(pv.net)} /></dd></div>
          <div><dt>{side === 'buy' ? 'Buying power' : 'Shares owned'}</dt><dd className="num">{side === 'buy' ? formatPenn(playerNetWorth(state).cash) : (state.player!.positions[ticker]?.qty ?? 0).toLocaleString()}</dd></div>
        </dl>
        {(pv.errors.length > 0 || error) && (
          <div role="alert" className="note" style={{ color: 'var(--down)', marginBottom: 10 }}>{error ?? ORDER_ERROR_TEXT[pv.errors[0]]}</div>
        )}
        <button className="btn" onClick={submit} disabled={busy || pv.errors.length > 0}>Confirm {side === 'buy' ? 'purchase' : 'sale'}</button>
        <p className="note">Quote for market tick #{pv.quote.tick}. If the market ticks before you confirm, you&rsquo;ll be asked to review the new price. Large orders move the price against you; a buy-then-sell round trip always costs the spread, slippage and fees.</p>
      </div>
    </Sheet>
  );
}

function AlertSheet({ ticker, onClose }: { ticker: string; onClose: () => void }) {
  const { state, actions } = useGame();
  const price = state.market.companies[ticker].price;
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
