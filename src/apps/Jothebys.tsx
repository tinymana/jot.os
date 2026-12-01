import { useEffect, useState, type CSSProperties } from 'react';
import { CATALOG_BY_ID, formatCountdown, formatPenn, minNextBid, playerNetWorth } from '../engine';
import { useGame, type AuctionBoard, type AuctionLot } from '../os/game';
import type { AppProps } from '../os/registry';
import { AppHeader, Sheet } from '../ui/common';
import { ItemArt } from '../ui/ItemArt';

const theme = {
  '--app-bg': 'linear-gradient(180deg,#2b0d14,#0f0508 50%)', '--app-accent': '#e7c27d', '--app-accent-ink': '#2b0d14', '--app-muted': '#c4a3a8',
  '--app-card': 'rgba(231,194,125,0.07)', '--app-card-2': 'rgba(231,194,125,0.16)', '--app-line': 'rgba(231,194,125,0.14)', '--sheet-bg': '#24090f',
} as CSSProperties;

const ERR: Record<string, string> = {
  too_low: 'Bids must beat the current bid by 5%.', already_leading: 'You already have the top bid.', insufficient_funds: 'You need that much cash to bid.',
  closed: 'This lot has closed.', rate_limited: 'Slow down — too many bids in a minute.', online_only: "Jotheby's is part of the online Republic.", no_citizen: 'Finish your Citizen ID first.',
};

export default function Jothebys(_: AppProps) {
  const { mode, actions, now, state } = useGame();
  const [board, setBoard] = useState<AuctionBoard | null>(null);
  const [lot, setLot] = useState<AuctionLot | null>(null);
  const load = () => actions.auctions().then(setBoard).catch(() => {});
  useEffect(() => { load(); const id = window.setInterval(load, 15_000); return () => window.clearInterval(id); }, [state.market.tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title={<span style={{ fontFamily: 'var(--font-serif)' }}>Jotheby&rsquo;s</span>} sub={<p className="note" style={{ padding: '0 18px', margin: '-6px 0 0' }}>One of a kind. Once a round. Highest bid takes it.</p>} />
      {mode !== 'online' ? (
        <div className="section"><div className="card">Jotheby&rsquo;s auctions are live in the online Republic, where real citizens bid against each other. Sign in or play as a guest to take part.</div></div>
      ) : (
        <>
          <div className="section" style={{ marginTop: 0 }}>
            <h2 className="section-title">On the block</h2>
            {!board ? <div className="note">Opening the saleroom…</div> : board.open.length === 0 ? <div className="note">No lots right now. New lots open throughout the round.</div> : (
              <div style={{ display: 'grid', gap: 12 }}>
                {board.open.map((l) => {
                  const item = CATALOG_BY_ID[l.itemId];
                  if (!item) return null;
                  return (
                    <button key={l.id} className="card" style={{ display: 'flex', gap: 12, textAlign: 'left', color: 'inherit', cursor: 'pointer', alignItems: 'center' }} onClick={() => setLot(l)}
                      aria-label={`${item.name}, ${l.top ? `current bid ${formatPenn(Number(l.top))}` : `reserve ${formatPenn(Number(l.reserve))}`}, closes in ${formatCountdown(l.closesAt - now)}`}>
                      <ItemArt item={item} size={72} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong style={{ display: 'block', fontFamily: 'var(--font-serif)' }}>{item.name}</strong>
                        <span className="note" style={{ display: 'block' }}>★ +{item.fame} fame · resale 50%</span>
                        <span className="num" style={{ display: 'block', marginTop: 4, fontWeight: 700, color: 'var(--app-accent)' }}>
                          {l.top ? formatPenn(Number(l.top), { compact: true }) : `Reserve ${formatPenn(Number(l.reserve), { compact: true })}`}
                        </span>
                        <span className="note">{Number(l.bids)} {Number(l.bids) === 1 ? 'bid' : 'bids'} · closes in {formatCountdown(l.closesAt - now)}{l.leading ? ' · you lead' : l.myBid ? ' · outbid' : ''}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="section">
            <h2 className="section-title">Recent results</h2>
            {!board?.recent.length ? <div className="note">No sales yet this round.</div> : (
              <ul className="list">{board.recent.map((r) => (
                <li key={r.id} className="row" style={{ cursor: 'default' }}>
                  <span className="grow">{CATALOG_BY_ID[r.itemId]?.name ?? r.itemId}</span>
                  <span className="note">{r.status === 'sold' ? `${r.mine ? 'You' : r.winner} · ${formatPenn(Number(r.price), { compact: true })}` : 'Unsold'}</span>
                </li>
              ))}</ul>
            )}
          </div>
          <p className="note" style={{ padding: '0 18px' }}>Bids must beat the last by 5%. A bid in the final five minutes extends the sale by five minutes. Cash isn&rsquo;t held while you bid; if the winner can&rsquo;t pay at the hammer, the next bidder wins. Lots resell for half what you paid — they&rsquo;re trophies, not investments.</p>
        </>
      )}
      {lot && <BidSheet lot={lot} onClose={() => { setLot(null); load(); }} />}
    </div>
  );
}

function BidSheet({ lot, onClose }: { lot: AuctionLot; onClose: () => void }) {
  const { actions, state, now } = useGame();
  const item = CATALOG_BY_ID[lot.itemId];
  const min = minNextBid(lot.top == null ? null : Number(lot.top), Number(lot.reserve));
  const [amt, setAmt] = useState((min / 100).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const minor = /^\d+(\.\d{0,2})?$/.test(amt) ? Math.round(Number(amt) * 100) : 0;
  const cash = playerNetWorth(state).cash;
  return (
    <Sheet onClose={onClose} label={`Bid on ${item.name}`}>
      <div style={theme}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <ItemArt item={item} size={88} />
          <div>
            <span className="pill gold">LOT · {item.rarity.toUpperCase()}</span>
            <h2 style={{ margin: '6px 0 2px', fontFamily: 'var(--font-serif)' }}>{item.name}</h2>
            <div className="note">Closes in {formatCountdown(lot.closesAt - now)}</div>
          </div>
        </div>
        <p style={{ lineHeight: 1.5 }}>{item.description}</p>
        <dl className="card kv" style={{ margin: '0 0 12px' }}>
          <div><dt>{lot.top ? 'Current bid' : 'Reserve'}</dt><dd className="num">{formatPenn(Number(lot.top ?? lot.reserve))}</dd></div>
          <div><dt>Leader</dt><dd>{lot.leading ? 'You' : lot.leader ?? '—'}</dd></div>
          <div><dt>Fame if you win</dt><dd>★ +{item.fame}</dd></div>
          <div><dt>Resale</dt><dd>50% of the hammer price</dd></div>
        </dl>
        <label htmlFor="bid" style={{ fontWeight: 600 }}>Your bid (minimum {formatPenn(min)})</label>
        <input id="bid" className="input num" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} style={{ margin: '6px 0 8px' }} />
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
          {[1, 1.1, 1.25].map((f) => <button key={f} className="btn small secondary" onClick={() => setAmt(((Math.ceil(min * f)) / 100).toFixed(2))}>{f === 1 ? 'Minimum' : `+${Math.round((f - 1) * 100)}%`}</button>)}
        </div>
        {msg && <p role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)' }}>{msg.text}</p>}
        <button className="btn" disabled={busy || minor < min || minor > cash || !!lot.leading} onClick={async () => {
          setBusy(true); setMsg(null);
          const r = await actions.placeBid(lot.id, minor).catch((e: Error) => ({ ok: false, error: e.message }));
          setBusy(false);
          if (r.ok) { setMsg({ ok: true, text: `You're the top bidder at ${formatPenn(minor)}.` }); setTimeout(onClose, 900); }
          else setMsg({ ok: false, text: ERR[r.error ?? ''] ?? r.error ?? 'Bid failed.' });
        }}>{lot.leading ? 'You lead this lot' : minor > cash ? 'Not enough cash' : busy ? 'Bidding…' : `Bid ${formatPenn(minor, { compact: true })}`}</button>
      </div>
    </Sheet>
  );
}
