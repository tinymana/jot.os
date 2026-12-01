import { describe, expect, it } from 'vitest';
import { accrueInterest, advance, borrow, loanHeadroom, marginCheck, placeOrder, playerNetWorth, reconcile, repay, rolloverSeason } from '../index';
import { withCitizen } from './helpers';

describe('Bank of Jottonia loans', () => {
  it('borrowing adds cash and an equal liability, so net worth is unchanged; limit is 50% of net worth', () => {
    const g = withCitizen();
    const nw0 = playerNetWorth(g).total;
    expect(loanHeadroom(g)).toBe(Math.floor(nw0 * 0.5));
    expect(borrow(g, loanHeadroom(g) + 100, g.market.lastTickAt).error).toBe('over_limit');
    expect(borrow(g, 30_000_000, g.market.lastTickAt).ok).toBe(true);
    const nw = playerNetWorth(g);
    expect(nw.total).toBe(nw0);
    expect(nw.liabilities).toBe(30_000_000);
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('interest accrues daily and repayment reduces the debt', () => {
    const g = withCitizen();
    borrow(g, 10_000_000, g.market.lastTickAt);
    accrueInterest(g, g.market.lastTickAt);
    expect(g.player!.debt).toBe(10_000_000 + Math.ceil(10_000_000 * 0.002));
    expect(repay(g, 5_000_000, g.market.lastTickAt).ok).toBe(true);
    expect(g.player!.debt).toBe(5_000_000 + 20_000);
    expect(repay(g, 999_999_999, g.market.lastTickAt).ok).toBe(true); // repays only what's owed
    expect(g.player!.debt).toBe(0);
  });

  it('a margin call sells stocks and repays when assets fall below 125% of the debt', () => {
    const g = withCitizen();
    const at = g.market.lastTickAt;
    borrow(g, loanHeadroom(g), at);
    const cash = g.ledger.balances[`cash:${g.player!.id}`];
    const px = g.market.companies.GLDF.price;
    const qty = Math.floor((cash * 0.9) / px / 1.01);
    expect(placeOrder(g, { ticker: 'GLDF', side: 'buy', qty: Math.min(qty, 100_000), idempotencyKey: 'b', expectedTick: g.market.tick }, at).ok).toBe(true);
    // crash the stock
    g.market.companies.GLDF.price = Math.round(px * 0.2);
    marginCheck(g, at);
    expect(g.notifications.some((n) => n.title === 'Margin call')).toBe(true);
    expect(g.player!.positions.GLDF).toBeUndefined();
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('net worth on the boards and at the reset subtracts the debt; loans clear at the reset', () => {
    const g = withCitizen();
    borrow(g, 20_000_000, g.market.lastTickAt);
    advance(g, g.market.lastTickAt + 60_000);
    g.player!.tradesCount = 1;
    const nw = playerNetWorth(g).total;
    rolloverSeason(g, g.season.endMs);
    expect(Math.abs(g.archive[0].finalNetWorth - nw)).toBeLessThan(nw * 0.02);
    expect(g.player!.debt).toBe(0);
  });
});
