import { describe, expect, it } from 'vitest';
import {
  balanceOf, CATALOG, CATALOG_BY_ID, cashAccount, fameForNextCopy, playerNetWorth, purchaseItem, reconcile, resellItem, toggleEquip,
} from '../index';
import { withCitizen } from './helpers';

describe('Jotazon store and fame', () => {
  it('every catalog item resells below purchase price (no buy/resell arbitrage)', () => {
    for (const it of CATALOG) {
      expect(it.resaleBps).toBeLessThan(10_000);
      expect(it.resaleBps).toBeGreaterThanOrEqual(0);
      expect(Number.isSafeInteger(it.price)).toBe(true);
    }
    expect(CATALOG.length).toBe(72);
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
  });

  it('buying a gold chain spends cash, grants fame and lowers net worth by the non-resale portion', () => {
    const g = withCitizen();
    const chain = CATALOG_BY_ID.itm_chain;
    const nw0 = playerNetWorth(g).total;
    const r = purchaseItem(g, 'itm_chain', 'buy1', 1);
    expect(r.ok).toBe(true);
    expect(g.player!.fame).toBe(chain.fame);
    expect(g.player!.tutorial.buy_chain).toBe(true);
    const nw1 = playerNetWorth(g).total;
    expect(nw0 - nw1).toBe(chain.price - Math.round((chain.price * chain.resaleBps) / 10_000));
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('applies diminishing fame to duplicates and enforces per-player limits', () => {
    const g = withCitizen();
    const base = CATALOG_BY_ID.itm_chain.fame;
    expect(fameForNextCopy(g, 'itm_chain')).toBe(base);
    purchaseItem(g, 'itm_chain', 'a', 1);
    expect(fameForNextCopy(g, 'itm_chain')).toBe(Math.floor(base * 0.5));
    purchaseItem(g, 'itm_chain', 'b', 1);
    expect(g.player!.fame).toBe(base + Math.floor(base * 0.5));
    for (let i = 0; i < 3; i++) purchaseItem(g, 'itm_chain', `c${i}`, 1);
    expect(purchaseItem(g, 'itm_chain', 'over', 1)).toEqual({ ok: false, error: 'limit_reached' });
  });

  it('resale returns the published value and removes the fame that copy granted', () => {
    const g = withCitizen();
    const r = purchaseItem(g, 'itm_watch_steel', 'w', 1);
    if (!r.ok) throw new Error('purchase failed');
    const cashBefore = balanceOf(g.ledger, cashAccount(g.player!.id));
    const s = resellItem(g, r.value.instanceId, 'ws', 2);
    expect(s.ok && s.value).toBe(Math.round((r.value.pricePaid * 7500) / 10_000));
    expect(balanceOf(g.ledger, cashAccount(g.player!.id))).toBe(cashBefore + (s.ok ? s.value : 0));
    expect(g.player!.fame).toBe(0);
    expect(g.player!.inventory.length).toBe(0);
  });

  it('cannot afford items beyond cash (moon deed)', () => {
    const g = withCitizen();
    expect(purchaseItem(g, 'itm_moon', 'm', 1)).toEqual({ ok: false, error: 'insufficient_funds' });
  });

  it('equipping is cosmetic, one item per slot, and does not change net worth or fame', () => {
    const g = withCitizen();
    const a = purchaseItem(g, 'itm_chain', 'x1', 1);
    const b = purchaseItem(g, 'itm_chain', 'x2', 1);
    if (!a.ok || !b.ok) throw new Error();
    expect(a.value.equipped).toBe(true); // auto-equip into empty slot
    expect(b.value.equipped).toBe(false);
    const nw = playerNetWorth(g).total; const fame = g.player!.fame;
    toggleEquip(g, b.value.instanceId);
    expect(g.player!.inventory.filter((i) => i.equipped).map((i) => i.instanceId)).toEqual([b.value.instanceId]);
    expect(playerNetWorth(g).total).toBe(nw);
    expect(g.player!.fame).toBe(fame);
  });

  it('is idempotent per purchase key', () => {
    const g = withCitizen();
    purchaseItem(g, 'itm_tee', 'same', 1);
    purchaseItem(g, 'itm_tee', 'same', 1);
    expect(g.player!.inventory.length).toBe(1);
  });
});
