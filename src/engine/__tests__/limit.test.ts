import { describe, expect, it } from 'vitest';
import { addLimitOrder, advance, getQuote, placeOrder, rolloverSeason } from '../index';
import { withCitizen } from './helpers';

const T = 'GLDF';

describe('limit and stop orders', () => {
  it('validates input', () => {
    const g = withCitizen();
    const at = g.market.lastTickAt;
    expect(addLimitOrder(g, { ticker: 'NOPE', side: 'buy', kind: 'limit', qty: 1, price: 100 }, at).error).toBe('unknown_ticker');
    expect(addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 0, price: 100 }, at).error).toBe('invalid_quantity');
    expect(addLimitOrder(g, { ticker: T, side: 'buy', kind: 'stop', qty: 1, price: 100 }, at).error).toBe('stop_buy');
    expect(addLimitOrder(g, { ticker: T, side: 'sell', kind: 'limit', qty: 1, price: 100 }, at).error).toBe('no_shares');
    for (let i = 0; i < 20; i++) expect(addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 1, price: 100 }, at).ok).toBe(true);
    expect(addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 1, price: 100 }, at).error).toBe('too_many');
  });

  it('a buy limit above the market fills on the next tick, never above its price', () => {
    const g = withCitizen();
    const q = getQuote(g.market, T);
    const limit = Math.round(q.ask * 1.2);
    expect(addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 10, price: limit }, g.market.lastTickAt).ok).toBe(true);
    advance(g, g.market.lastTickAt + g.config.tickMs);
    expect(g.player!.limitOrders).toHaveLength(0);
    expect(g.player!.positions[T]?.qty).toBe(10);
    expect(g.player!.executions[0].price).toBeLessThanOrEqual(limit);
  });

  it('a buy limit far below the market waits', () => {
    const g = withCitizen();
    addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 10, price: 100 }, g.market.lastTickAt);
    advance(g, g.market.lastTickAt + 3 * g.config.tickMs);
    expect(g.player!.limitOrders).toHaveLength(1);
    expect(g.player!.positions[T]).toBeUndefined();
  });

  it('a stop-loss above the bid sells; an unfillable order is cancelled with a notification', () => {
    const g = withCitizen();
    const at = g.market.lastTickAt;
    expect(placeOrder(g, { ticker: T, side: 'buy', qty: 20, idempotencyKey: 'b1', expectedTick: g.market.tick }, at).ok).toBe(true);
    const q = getQuote(g.market, T);
    addLimitOrder(g, { ticker: T, side: 'sell', kind: 'stop', qty: 20, price: Math.round(q.bid * 1.5) }, at);
    addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 900_000, price: Math.round(q.ask * 2) }, at); // can't afford
    advance(g, at + g.config.tickMs);
    expect(g.player!.positions[T]).toBeUndefined();
    expect(g.player!.limitOrders).toHaveLength(0);
    expect(g.notifications.some((n) => n.title.startsWith('Limit order cancelled'))).toBe(true);
  });

  it('orders expire at the round reset', () => {
    const g = withCitizen();
    addLimitOrder(g, { ticker: T, side: 'buy', kind: 'limit', qty: 1, price: 100 }, g.market.lastTickAt);
    rolloverSeason(g, g.season.endMs);
    expect(g.player!.limitOrders).toHaveLength(0);
  });
});
