import { useMemo, useState, type CSSProperties } from 'react';
import { cashAccount, DEFAULT_CONFIG, formatPenn, loanHeadroom, roundLabel, playerNetWorth, reconcile, type LedgerTx } from '../engine';
import { useGame } from '../os/game';
import type { AppProps } from '../os/registry';
import { AppHeader, Money } from '../ui/common';
import { Icon, PennEmblem } from '../ui/Icons';

const theme = {
  '--app-bg': 'linear-gradient(180deg,#0e1836,#070b18 40%)', '--app-accent': '#ecc976', '--app-muted': '#8f97b0',
} as CSSProperties;

const KIND_LABEL: Record<LedgerTx['kind'], string> = {
  grant: 'Treasury grant', trade_buy: 'Robin U · buy', trade_sell: 'Robin U · sell', fee: 'Fee', dividend: 'Dividend',
  purchase: 'Purchase', resale: 'Resale', season_close: 'Round close', rent: 'Jotbnb rent', company_fee: 'Company fee',
  loan: 'Bank loan', interest: 'Loan interest', rumor: 'Jotter rumour', auction: "Jotheby's",
};
const KIND_ICON: Record<LedgerTx['kind'], string> = {
  grant: 'bank', trade_buy: 'chart', trade_sell: 'chart', fee: 'coin', dividend: 'coin', purchase: 'bag', resale: 'bag', season_close: 'calendar',
  rent: 'home', company_fee: 'building', loan: 'bank', interest: 'coin', rumor: 'people', auction: 'crown',
};

export default function Bank(_: AppProps) {
  const { state } = useGame();
  const p = state.player!;
  const acct = cashAccount(p.id);
  const nw = playerNetWorth(state);
  // Online, only the server can audit the full journal; locally we rebuild it here.
  const localAudit = useMemo(() => reconcile(state.ledger), [state.ledger.seq]); // eslint-disable-line
  const audit = state.remote?.audit ?? localAudit;
  const txs = state.ledger.txs.filter((t) => t.entries.some((e) => e.account === acct)).slice().reverse();
  const byDay = new Map<string, LedgerTx[]>();
  for (const t of txs) {
    const d = new Date(t.at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title="Bank of Jottonia" />
      <div className="section" style={{ marginTop: 0 }}>
        <div className="id-card" style={{ background: 'linear-gradient(135deg,#1d2a4f,#0c1326)', color: 'var(--ink)', border: '1px solid rgba(236,201,118,0.35)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="rep" style={{ color: 'var(--gold-400)' }}>CHECKING · {roundLabel(state.season).toUpperCase()}</span>
            <PennEmblem size={34} />
          </div>
          <div className="note" style={{ marginTop: 14, color: 'var(--ink-2)' }}>Available cash</div>
          <div className="num" style={{ fontSize: 32, fontWeight: 800 }}>{formatPenn(nw.cash)}</div>
          <div className="meta" style={{ color: 'var(--ink-2)' }}>{p.displayName} · {p.citizenNo}</div>
        </div>
      </div>
      <div className="section">
        <h2 className="section-title">Net worth breakdown</h2>
        <dl className="card kv" style={{ margin: 0 }}>
          <div><dt>Cash</dt><dd><Money v={nw.cash} /></dd></div>
          <div><dt>Securities (at mid)</dt><dd><Money v={nw.securities} /></dd></div>
          <div><dt>Possessions (resale value)</dt><dd><Money v={nw.possessions} /></dd></div>
          <div><dt>Liabilities</dt><dd><Money v={nw.liabilities} /></dd></div>
          <div style={{ gridColumn: 'span 2' }}><dt>Total net worth</dt><dd style={{ fontSize: '1.3em', color: 'var(--gold-400)' }}><Money v={nw.total} /></dd></div>
        </dl>
        <p className="note">Dividends received this round: <strong>{formatPenn(p.dividendsReceived)}</strong>. Fame is a separate score and never counts as money.</p>
      </div>
      <LoanDesk />
      <div className="section">
        <h2 className="section-title">Statement <span className={audit.ok ? 'up' : 'down'} style={{ textTransform: 'none', letterSpacing: 0 }}>{audit.ok ? '✓ Ledger audited & balanced' : '⚠ Ledger audit failed'}</span></h2>
        {[...byDay.entries()].map(([day, list]) => (
          <div key={day} style={{ marginBottom: 14 }}>
            <div className="note" style={{ fontWeight: 700, marginBottom: 2 }}>{day}</div>
            <ul className="list card" style={{ padding: '0 14px' }}>
              {list.map((t) => {
                const amt = t.entries.filter((e) => e.account === acct).reduce((s, e) => s + e.amount, 0);
                return (
                  <li key={t.id} className="row" style={{ cursor: 'default' }}>
                    <Icon name={KIND_ICON[t.kind]} style={{ color: 'var(--gold-400)' }} />
                    <span className="grow"><span className="t1" style={{ display: 'block' }}>{KIND_LABEL[t.kind]}</span><span className="t2" style={{ display: 'block' }}>{t.memo} · {new Date(t.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></span>
                    <Money v={amt} sign className={amt > 0 ? 'up' : ''} />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="section">
        <div className="card note">
          <strong style={{ color: 'var(--ink)' }}>Transfers, savings &amp; loans</strong><br />
          Coming after abuse controls are approved. Player-to-player transfers (JotPay) are deliberately disabled. Every Spenn movement is recorded in a double-entry ledger you can audit here.
        </div>
      </div>
    </div>
  );
}

function LoanDesk() {
  const { state, actions } = useGame();
  const p = state.player!;
  const cfg = { ...DEFAULT_CONFIG, ...state.config };
  const debt = p.debt ?? 0;
  const headroom = loanHeadroom(state);
  const cash = playerNetWorth(state).cash;
  const [amt, setAmt] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const minor = /^\d+(\.\d{0,2})?$/.test(amt) ? Math.round(Number(amt) * 100) : 0;
  const run = async (kind: 'borrow' | 'repay') => {
    setBusy(true); setMsg(null);
    const r = await (kind === 'borrow' ? actions.borrow(minor) : actions.repay(minor)).catch((e: Error) => ({ ok: false, error: e.message }));
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: kind === 'borrow' ? `Borrowed ${formatPenn(minor)}.` : 'Repayment received.' }); setAmt(''); }
    else setMsg({ ok: false, text: r.error === 'over_limit' ? `You can borrow up to ${formatPenn(headroom)} more.` : r.error === 'insufficient_funds' ? 'Not enough cash.' : r.error === 'invalid_amount' ? 'Enter an amount.' : r.error ?? 'Something went wrong.' });
  };
  return (
    <div className="section">
      <h2 className="section-title">Loans</h2>
      <dl className="card kv" style={{ margin: 0 }}>
        <div><dt>You owe</dt><dd className={debt ? 'down num' : 'num'}>{formatPenn(debt)}</dd></div>
        <div><dt>You can borrow</dt><dd className="num">{formatPenn(headroom)}</dd></div>
        <div><dt>Interest</dt><dd>{(cfg.loanInterestBpsPerDay / 100).toFixed(2)}% per market day</dd></div>
        <div><dt>Margin call below</dt><dd className="num">{debt ? formatPenn(Math.ceil(debt * cfg.loanMarginCoverage)) : '—'} in assets</dd></div>
      </dl>
      <label htmlFor="loan-amt" className="sr-only">Amount in Spenn</label>
      <input id="loan-amt" className="input num" inputMode="decimal" placeholder="Amount (Ꞩ)" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} style={{ marginTop: 10 }} />
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn" disabled={busy || !minor || minor > headroom} onClick={() => run('borrow')}>Borrow</button>
        <button className="btn secondary" disabled={busy || !minor || !debt || cash <= 0} onClick={() => run('repay')}>Repay</button>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        {headroom > 0 && <button className="btn small secondary" onClick={() => setAmt((headroom / 100).toFixed(2))}>Max borrow</button>}
        {debt > 0 && <button className="btn small secondary" onClick={() => setAmt((Math.min(debt, cash) / 100).toFixed(2))}>Repay all I can</button>}
      </div>
      {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
      <p className="note">Borrow up to {Math.round(cfg.loanMaxLtv * 100)}% of your net worth. Interest is added to the loan each market day. If your assets fall below {Math.round(cfg.loanMarginCoverage * 100)}% of what you owe, the bank sells your stocks to repay. Loans make wins bigger and losses bigger — and the interest means the average citizen does worse with one. Loans end with the round.</p>
    </div>
  );
}
