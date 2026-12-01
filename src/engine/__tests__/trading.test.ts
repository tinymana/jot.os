import { describe, expect, it } from 'vitest';
import {
  balanceOf, cashAccount, placeOrder, playerNetWorth, previewOrder, reconcile, type GameState,
} from '../index';
import { newGame, tickOnce, withCitizen } from './helpers';

const cash = (g: GameState) => balanceOf(g.ledger, cashAccount(g.player!.id));
let k = 0;
const order = (g: GameState, ticker: string, side: 'buy' | 'sell', qty: number, key = `k${++k}`) =>
  placeOrder(g, { ticker, side, qty, idempotencyKey: key, expectedTick: g.market.tick }, g.market.lastTickAt + 1);

describe('order execution', () => {
  it('buys at ask plus slippage, charges a fee and posts a balanced ledger', () => {
    const g = withCitizen();
    const start = cash(g);
    const pv = previewOrder(g, { ticker: 'PXVT', side: 'buy', qty: 100 })!;
    expect(pv.errors).toEqual([]);
    expect(pv.price).toBeGreaterThanOrEqual(pv.quote.ask);
    const r = order(g, 'PXVT', 'buy', 100);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(cash(g)).toBe(start - r.execution.gross - r.execution.fee);
    expect(r.execution.fee).toBeGreaterThanOrEqual(g.config.minFee);
    expect(g.player!.positions.PXVT.qty).toBe(100);
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('rejects invalid quantities', () => {
    const g = withCitizen();
    for (const q of [0, -5, 1.5, Number.NaN, 1e12]) {
      const r = order(g, 'PXVT', 'buy', q);
      expect(r.ok).toBe(false);
    }
  });

  it('rejects unknown tickers', () => {
    const g = withCitizen();
    expect(order(g, 'NOPE', 'buy', 1)).toEqual({ ok: false, error: 'unknown_ticker' });
  });

  it('prevents overspending and keeps cash non-negative', () => {
    const g = withCitizen();
    const r = order(g, 'GLDF', 'buy', 100_000); // ~P21m
    expect(r.ok).toBe(false);
    expect(cash(g)).toBe(g.config.startingCash);
  });

  it('allows buying the previewed max and nothing more', () => {
    const g = withCitizen();
    const pv = previewOrder(g, { ticker: 'CRUM', side: 'buy', qty: 1 })!;
    const max = pv.maxAffordable;
    expect(max).toBeGreaterThan(0);
    const r = order(g, 'CRUM', 'buy', max);
    expect(r.ok).toBe(true);
    expect(cash(g)).toBeGreaterThanOrEqual(0);
    expect(order(g, 'CRUM', 'buy', Math.max(1, Math.ceil(cash(g) / g.market.companies.CRUM.price) + 1)).ok).toBe(false);
  });

  it('cannot sell shares it does not hold', () => {
    const g = withCitizen();
    expect(order(g, 'QUIL', 'sell', 1)).toEqual({ ok: false, error: 'insufficient_shares' });
    order(g, 'QUIL', 'buy', 10);
    expect(order(g, 'QUIL', 'sell', 11)).toEqual({ ok: false, error: 'insufficient_shares' });
    expect(order(g, 'QUIL', 'sell', 10).ok).toBe(true);
    expect(g.player!.positions.QUIL).toBeUndefined();
  });

  it('is idempotent: replaying a key never double-executes', () => {
    const g = withCitizen();
    const a = order(g, 'VRMF', 'buy', 50, 'same-key');
    const after = cash(g);
    const b = order(g, 'VRMF', 'buy', 50, 'same-key');
    expect(b).toEqual(a);
    expect(cash(g)).toBe(after);
    expect(g.player!.positions.VRMF.qty).toBe(50);
    expect(g.player!.executions.length).toBe(1);
  });

  it('rejects stale quotes after the market ticks', () => {
    const g = withCitizen();
    const expectedTick = g.market.tick;
    tickOnce(g);
    const r = placeOrder(g, { ticker: 'PXVT', side: 'buy', qty: 1, idempotencyKey: 'stale', expectedTick }, g.market.lastTickAt);
    expect(r).toEqual({ ok: false, error: 'stale_quote' });
  });

  it('rejects orders with no citizen', () => {
    const g = newGame();
    expect(order(g, 'PXVT', 'buy', 1)).toEqual({ ok: false, error: 'no_citizen' });
  });

  it('rejects orders above the liquidity limit', () => {
    const g = withCitizen();
    g.ledger.balances[cashAccount(g.player!.id)] = 1e14; // test-only: enormous buying power
    const big = Math.ceil((g.config.maxOrderDepthFraction * 14_000_000_00) / g.market.companies.PNCA.price) + 10;
    expect(order(g, 'PNCA', 'buy', big)).toEqual({ ok: false, error: 'too_large' });
  });

  it('rejects trades during a circuit-breaker halt', () => {
    const g = withCitizen();
    g.market.companies.BRZW.haltedUntilTick = g.market.tick + 3;
    expect(order(g, 'BRZW', 'buy', 1)).toEqual({ ok: false, error: 'halted' });
  });

  it('round-trip trading cannot profit from its own price impact', () => {
    // Pump-and-dump loop: buy big, let impact land, sell — in a market with no other noise.
    for (const ticker of ['PNCA', 'BRZW', 'GLTR', 'GLDF']) {
      const g = withCitizen(3);
      g.config = { ...g.config, marketVolPerDay: 0, sectorVolPerDay: 0, companyEventsPerDay: 0, macroEventsPerDay: 0, regimeSwitchPerDay: 0 };
      // remove idiosyncratic noise for this test by zeroing the company vol through the transient path
      const start = playerNetWorth(g).total;
      const pv = previewOrder(g, { ticker, side: 'buy', qty: 1 })!;
      const qty = Math.floor(pv.maxAffordable * 0.95);
      expect(order(g, ticker, 'buy', qty).ok).toBe(true);
      tickOnce(g); // impact applied
      const held = g.player!.positions[ticker].qty;
      expect(order(g, ticker, 'sell', held).ok).toBe(true);
      const pnl = playerNetWorth(g).total - start;
      // allow for at most one tick of idiosyncratic drift (bounded); loop itself must not be a money machine
      const noise = start * 0.02;
      expect(pnl).toBeLessThan(noise);
    }
  });

  it('net worth marks positions at mid, so a buy immediately costs spread + slippage + fee', () => {
    const g = withCitizen();
    const before = playerNetWorth(g).total;
    order(g, 'QUIL', 'buy', 1000);
    const after = playerNetWorth(g);
    expect(after.total).toBeLessThan(before);
    expect(after.securities).toBe(1000 * g.market.companies.QUIL.price);
  });
});
