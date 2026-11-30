import { describe, expect, it } from 'vitest';
import { COMPANIES, DEFAULT_CONFIG, createMarket, getQuote, nextEarningsTick, stepMarket } from '../index';
import { clone } from './helpers';

function run(seed: number, ticks: number) {
  const m = createMarket(0);
  const events = [];
  for (let i = 1; i <= ticks; i++) events.push(...stepMarket(m, seed, DEFAULT_CONFIG, i * 60_000).events);
  return { m, events };
}

describe('market simulation', () => {
  it('is deterministic for a seed', () => {
    const a = run(123, 3000);
    const b = run(123, 3000);
    expect(a.m).toEqual(b.m);
    expect(a.events).toEqual(b.events);
  });

  it('differs across seeds', () => {
    const a = run(1, 500).m.companies.PXVT.price;
    const b = run(2, 500).m.companies.PXVT.price;
    expect(a).not.toBe(b);
  });

  it('keeps every tick move bounded and prices positive integers', () => {
    const m = createMarket(0);
    const prev: Record<string, number> = {};
    for (const c of COMPANIES) prev[c.ticker] = m.companies[c.ticker].price;
    for (let i = 1; i <= 10_080; i++) {
      stepMarket(m, 99, DEFAULT_CONFIG, i * 60_000);
      for (const c of COMPANIES) {
        const p = m.companies[c.ticker].price;
        expect(Number.isSafeInteger(p)).toBe(true);
        expect(p).toBeGreaterThanOrEqual(DEFAULT_CONFIG.minPrice);
        // + rounding slack of one minor unit
        expect(p / prev[c.ticker]).toBeLessThanOrEqual(1 + DEFAULT_CONFIG.maxTickMove + 1 / prev[c.ticker]);
        expect(prev[c.ticker] / p).toBeLessThanOrEqual(1 + DEFAULT_CONFIG.maxTickMove + 1 / p);
        prev[c.ticker] = p;
      }
    }
  });

  it('produces a coherent event timeline with earnings every week per company', () => {
    const { events } = run(5, DEFAULT_CONFIG.ticksPerDay * 7);
    for (const c of COMPANIES) {
      const earnings = events.filter((e) => e.ticker === c.ticker && e.kind.startsWith('earnings'));
      expect(earnings.length).toBe(1);
    }
    // every rumour resolution refers to an earlier rumour
    const rumours = new Map(events.filter((e) => e.kind === 'rumor').map((e) => [e.id, e]));
    for (const r of events.filter((e) => e.kind === 'rumor_confirmed' || e.kind === 'rumor_denied')) {
      const orig = rumours.get(r.relatesTo!);
      expect(orig).toBeDefined();
      expect(orig!.tick).toBeLessThan(r.tick);
    }
  });

  it('publishes the next earnings tick (schedule) consistently with the simulation', () => {
    const m = createMarket(0);
    const due = nextEarningsTick(11, DEFAULT_CONFIG, 'GLDF', 0);
    let seen = -1;
    for (let i = 1; i <= due; i++) {
      const out = stepMarket(m, 11, DEFAULT_CONFIG, i * 60_000);
      if (out.events.some((e) => e.ticker === 'GLDF' && e.kind.startsWith('earnings'))) seen = out.tick;
    }
    expect(seen).toBe(due);
  });

  it('drops price on dividend payment by the dividend amount (no free money)', () => {
    const cfg = { ...DEFAULT_CONFIG, ticksPerDay: 10 };
    const spil = COMPANIES.find((c) => c.ticker === 'SPIL')!;
    const runWith = (divPerDay: number) => {
      const saved = spil.dividendPerDay;
      spil.dividendPerDay = divPerDay;
      try {
        const m = createMarket(0);
        for (let i = 1; i < 10; i++) stepMarket(m, 3, cfg, i);
        const priceBefore = m.companies.SPIL.price;
        const out = stepMarket(m, 3, cfg, 10);
        return { m, out, priceBefore };
      } finally { spil.dividendPerDay = saved; }
    };
    const withDiv = runWith(0.01);
    const noDiv = runWith(0);
    const div = withDiv.out.dividends.find((d) => d.ticker === 'SPIL')!;
    expect(div.perShare).toBeGreaterThan(0);
    const expectedDrop = Math.log(1 - div.perShare / withDiv.priceBefore);
    expect(withDiv.m.companies.SPIL.fundamental - noDiv.m.companies.SPIL.fundamental).toBeCloseTo(expectedDrop, 3);
  });

  it('quotes have a positive spread around mid', () => {
    const m = createMarket(0);
    for (const c of COMPANIES) {
      const q = getQuote(m, c.ticker);
      expect(q.ask).toBeGreaterThan(q.mid);
      expect(q.bid).toBeLessThan(q.mid);
    }
  });

  it('state survives a JSON round trip mid-simulation and continues identically', () => {
    const a = createMarket(0);
    for (let i = 1; i <= 400; i++) stepMarket(a, 8, DEFAULT_CONFIG, i);
    const b = clone(a);
    for (let i = 401; i <= 800; i++) { stepMarket(a, 8, DEFAULT_CONFIG, i); stepMarket(b, 8, DEFAULT_CONFIG, i); }
    expect(b).toEqual(a);
  });
});
