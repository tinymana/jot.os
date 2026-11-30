import { useState, type CSSProperties } from 'react';
import {
  CATALOG, CATALOG_BY_ID, CATEGORY_LABELS, fameForNextCopy, formatPenn, penn, ownedCount, playerNetWorth,
  resaleValue, STORE_ERROR_TEXT, type CatalogItem, type InventoryItem, type ItemCategory,
} from '../engine';
import { idemKey, useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { AppHeader, Money, Segmented, Sheet } from '../ui/common';
import { Icon } from '../ui/Icons';
import { ItemArt } from '../ui/ItemArt';

const theme = {
  '--app-bg': '#121016', '--app-accent': '#ffb347', '--app-accent-ink': '#2a1300', '--app-muted': '#a69d8f',
  '--app-card': 'rgba(255,179,71,0.06)', '--app-card-2': 'rgba(255,179,71,0.14)', '--app-line': 'rgba(255,255,255,0.08)', '--sheet-bg': '#1b1720',
} as CSSProperties;

export default function Jotazon({ sub }: AppProps) {
  const nav = useNav();
  const tab = sub[0] === 'mine' ? 'mine' : 'shop';
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)' }}>
      <AppHeader title={<span>jot<span style={{ color: 'var(--app-accent)' }}>azon</span></span>} />
      <div className="section" style={{ marginTop: 0 }}>
        <Segmented label="Jotazon" value={tab} onChange={(v) => nav.go(v === 'mine' ? '/app/jotazon/mine' : '/app/jotazon')}
          options={[{ value: 'shop', label: 'Shop' }, { value: 'mine', label: 'My Stuff' }]} />
      </div>
      {tab === 'shop' ? <Shop /> : <Mine />}
    </div>
  );
}

function Shop() {
  const { state } = useGame();
  const [cat, setCat] = useState<ItemCategory | 'all'>('all');
  const [sel, setSel] = useState<CatalogItem | null>(null);
  const cash = playerNetWorth(state).cash;
  const items = CATALOG.filter((i) => cat === 'all' || i.category === cat);
  const cats = [...new Set(CATALOG.map((i) => i.category))];
  return (
    <>
      <div className="card" style={{ margin: '0 18px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="note">Cash available</span><Money v={cash} />
      </div>
      <div className="chips" role="tablist" aria-label="Categories">
        <button role="tab" className="chip" aria-selected={cat === 'all'} onClick={() => setCat('all')}>All</button>
        {cats.map((c) => <button key={c} role="tab" className="chip" aria-selected={cat === c} onClick={() => setCat(c)}>{CATEGORY_LABELS[c]}</button>)}
      </div>
      <div className="section" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {items.map((i) => {
          const owned = ownedCount(state, i.id);
          return (
            <button key={i.id} className="card" onClick={() => setSel(i)} style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 6 }}
              aria-label={`${i.name}, ${formatPenn(i.price)}, plus ${i.fame} fame${owned ? `, you own ${owned}` : ''}`}>
              <ItemArt item={i} size={64} />
              <strong style={{ fontSize: '0.92em', lineHeight: 1.2 }}>{i.name}</strong>
              <span className="num" style={{ fontWeight: 700 }}>{formatPenn(i.price, { compact: i.price >= penn(100_000) })}</span>
              <span className="note">★ +{i.fame} fame · resale {i.resaleBps / 100}%</span>
              {owned > 0 && <span className="pill gold" style={{ alignSelf: 'flex-start' }}>Owned ×{owned}</span>}
            </button>
          );
        })}
      </div>
      <p className="note" style={{ padding: '0 18px' }}>Possessions count toward net worth at resale value only, so luxury costs you on the leaderboard — and buys fame. Everything resets with the season and is archived to your history.</p>
      {sel && <ItemSheet item={sel} onClose={() => setSel(null)} />}
    </>
  );
}

function ItemSheet({ item, onClose }: { item: CatalogItem; onClose: () => void }) {
  const { state, actions } = useGame();
  const nav = useNav();
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => idemKey('buy'));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const owned = ownedCount(state, item.id);
  const fame = fameForNextCopy(state, item.id);
  const cash = playerNetWorth(state).cash;
  const resale = Math.round((item.price * item.resaleBps) / 10_000);
  const atLimit = owned >= item.maxPerPlayer;
  const buy = async () => {
    setBusy(true);
    let r;
    try { r = await actions.buyItem(item.id, key); } catch (e) { setMsg({ ok: false, text: `Couldn't reach the store: ${(e as Error).message}` }); return; } finally { setBusy(false); }
    if (r.ok) { setMsg({ ok: true, text: `Delivered! +${r.value.fameGranted} fame${r.value.equipped ? ' · equipped' : ''}.` }); setKey(idemKey('buy')); }
    else setMsg({ ok: false, text: STORE_ERROR_TEXT[r.error] });
  };
  return (
    <Sheet onClose={onClose} label={item.name}>
      <div style={theme}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <ItemArt item={item} size={88} />
          <div>
            <span className="pill gold">{item.rarity.toUpperCase()} · {CATEGORY_LABELS[item.category]}</span>
            <h2 style={{ margin: '6px 0 2px', fontSize: '1.3em' }}>{item.name}</h2>
            <div className="num" style={{ fontSize: '1.3em', fontWeight: 800, color: 'var(--app-accent)' }}>{formatPenn(item.price)}</div>
          </div>
        </div>
        <p style={{ lineHeight: 1.5 }}>{item.description}</p>
        <dl className="card kv" style={{ margin: '0 0 14px' }}>
          <div><dt>Fame if bought now</dt><dd>★ +{fame}{owned > 0 ? ' (duplicate)' : ''}</dd></div>
          <div><dt>Resale value</dt><dd><Money v={resale} /> ({item.resaleBps / 100}%)</dd></div>
          <div><dt>Owned</dt><dd>{owned} / {item.maxPerPlayer} this season</dd></div>
          <div><dt>Net-worth impact</dt><dd className="down num">{formatPenn(resale - item.price, { sign: true })}</dd></div>
          <div><dt>Equip slot</dt><dd>{item.slot ?? 'Display only'}</dd></div>
          <div><dt>Condition</dt><dd>New</dd></div>
        </dl>
        {msg && <div role="status" className="note" style={{ color: msg.ok ? 'var(--up)' : 'var(--down)', marginBottom: 10 }}>{msg.text}</div>}
        <button className="btn" onClick={buy} disabled={busy || atLimit || cash < item.price}>
          {atLimit ? 'Limit reached' : cash < item.price ? `Need ${formatPenn(item.price - cash, { compact: true })} more` : `Buy for ${formatPenn(item.price, { compact: item.price >= penn(1_000_000) })}`}
        </button>
        {msg?.ok && <button className="btn secondary" style={{ marginTop: 8 }} onClick={() => { onClose(); nav.go('/app/jotazon/mine'); }}>View in My Stuff</button>}
        <p className="note">Duplicates grant half the fame of the previous copy. Reselling returns the resale value and removes the fame that copy granted.</p>
      </div>
    </Sheet>
  );
}

function Mine() {
  const { state, actions } = useGame();
  const nav = useNav();
  const p = state.player!;
  const [selling, setSelling] = useState<InventoryItem | null>(null);
  const [key, setKey] = useState(() => idemKey('sell'));
  if (p.inventory.length === 0) {
    return <div className="empty">Nothing yet. Every tycoon starts somewhere — perhaps with a gold chain?<br /><br /><button className="btn small" onClick={() => nav.go('/app/jotazon')}>Go shopping</button></div>;
  }
  return (
    <div className="section">
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <span>Fame</span><strong>★ {p.fame}</strong>
      </div>
      <ul className="list">
        {p.inventory.map((inv) => {
          const item = CATALOG_BY_ID[inv.itemId];
          return (
            <li key={inv.instanceId} className="row" style={{ cursor: 'default' }}>
              <ItemArt item={item} size={48} />
              <span className="grow">
                <span className="t1" style={{ display: 'block' }}>{item.name}</span>
                <span className="t2" style={{ display: 'block' }}>Paid {formatPenn(inv.pricePaid, { compact: true })} · resale {formatPenn(resaleValue(inv), { compact: true })} · ★{inv.fameGranted}</span>
              </span>
              {item.slot && <button className="btn small secondary" aria-pressed={inv.equipped} onClick={() => actions.toggleEquip(inv.instanceId)}>{inv.equipped ? 'Equipped' : 'Equip'}</button>}
              <button className="btn small secondary" aria-label={`Sell ${item.name}`} onClick={() => setSelling(inv)}><Icon name="coin" size={16} /></button>
            </li>
          );
        })}
      </ul>
      {selling && (
        <Sheet onClose={() => setSelling(null)} label="Sell item">
          <div style={theme}>
            <h2 style={{ marginTop: 0 }}>Sell {CATALOG_BY_ID[selling.itemId].name}?</h2>
            <p>Jotazon will pay <strong className="num">{formatPenn(resaleValue(selling))}</strong> and you&rsquo;ll lose <strong>★ {selling.fameGranted}</strong> fame.</p>
            <button className="btn" onClick={async () => { const id = selling.instanceId; setSelling(null); await actions.sellItem(id, key); setKey(idemKey('sell')); }}>Sell to Jotazon</button>
            <button className="btn secondary" style={{ marginTop: 8 }} onClick={() => setSelling(null)}>Keep it</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
