import { describe, expect, it } from 'vitest';
import { advance, buyItem, CATALOG, CATALOG_BY_ID, reconcile, storeOf, STORES } from '../index';
import { withCitizen } from './helpers';

describe('stores & property rent', () => {
  it('every item belongs to exactly one store and ids are unique', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
    for (const s of Object.keys(STORES)) expect(CATALOG.some((i) => storeOf(i.category) === s)).toBe(true);
  });

  it('rent over a full 31-day round never covers the resale haircut (no property money machine)', () => {
    for (const i of CATALOG.filter((x) => x.rentBpsPerDay)) {
      expect(i.category).toBe('property');
      expect(i.rentBpsPerDay! * 31).toBeLessThan(10_000 - i.resaleBps);
    }
  });

  it('owned property pays rent each market day through the ledger', () => {
    const g = withCitizen();
    expect(buyItem(g, 'itm_studio', 'k1', g.market.lastTickAt).ok).toBe(true);
    const cash0 = g.ledger.balances[`cash:${g.player!.id}`];
    const tpd = g.config.ticksPerDay;
    const ticksToRoll = tpd - (g.market.tick % tpd);
    advance(g, g.market.lastTickAt + ticksToRoll * g.config.tickMs);
    const rent = Math.floor((CATALOG_BY_ID.itm_studio.price * CATALOG_BY_ID.itm_studio.rentBpsPerDay!) / 10_000);
    expect(g.ledger.txs.some((t) => t.kind === 'rent')).toBe(true);
    expect(g.ledger.balances[`cash:${g.player!.id}`]).toBeGreaterThanOrEqual(cash0 + rent);
    expect(reconcile(g.ledger).ok).toBe(true);
  });
});
