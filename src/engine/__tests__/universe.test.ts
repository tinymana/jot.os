import { describe, expect, it } from 'vitest';
import { COMPANIES, MAX_UNIVERSE, SECTORS, UNIVERSE } from '../companies';
import { DEFAULT_CONFIG } from '../config';
import { createMarket, ensureCompanies, listedDefs, stepMarket } from '../market';
import { articleFor } from '../news';
import { generateUniverse } from '../universe';

describe('listed-company universe', () => {
  it('has 2,000 companies with unique ids, tickers and names; hand-made ones first', () => {
    expect(UNIVERSE.length).toBe(MAX_UNIVERSE);
    expect(UNIVERSE.slice(0, COMPANIES.length)).toEqual(COMPANIES);
    for (const key of ['id', 'ticker'] as const) expect(new Set(UNIVERSE.map((c) => c[key])).size).toBe(UNIVERSE.length);
    expect(new Set(UNIVERSE.map((c) => c.name.toLowerCase())).size).toBe(UNIVERSE.length);
    for (const c of UNIVERSE) expect(c.ticker).toMatch(/^[A-Z]{3,4}$/);
  });

  it('is deterministic and prefix-stable (growing the universe never changes existing companies)', () => {
    const taken = () => [new Set(COMPANIES.map((c) => c.ticker)), new Set(COMPANIES.map((c) => c.name.toLowerCase()))] as const;
    const small = generateUniverse(300, ...taken());
    const big = generateUniverse(900, ...taken());
    expect(big.slice(0, 300)).toEqual(small);
  });

  it('covers all eleven sectors with a realistic size mix and sane numbers', () => {
    const first1000 = UNIVERSE.slice(0, 1000);
    const bySector = new Map<string, number>();
    for (const c of first1000) bySector.set(c.sector, (bySector.get(c.sector) ?? 0) + 1);
    expect(bySector.size).toBe(Object.keys(SECTORS).length);
    for (const n of bySector.values()) expect(n).toBeGreaterThan(60);
    const tiers = new Map<string, number>();
    for (const c of first1000) tiers.set(c.tier, (tiers.get(c.tier) ?? 0) + 1);
    expect(tiers.get('mega')).toBeGreaterThan(5);
    expect(tiers.get('micro')).toBeGreaterThan(100);
    for (const c of UNIVERSE) {
      expect(Number.isSafeInteger(c.refPrice) && c.refPrice >= DEFAULT_CONFIG.minPrice).toBe(true);
      expect(Number.isSafeInteger(c.liquidityDepth) && c.liquidityDepth > 0).toBe(true);
      expect(Number.isSafeInteger(c.fundamentals.eps) && Number.isSafeInteger(c.fundamentals.revenue)).toBe(true);
      expect(c.volPerDay).toBeGreaterThan(0.005);
      expect(c.volPerDay).toBeLessThan(0.09);
      if (c.fundamentals.eps > 0) {
        const pe = c.refPrice / c.fundamentals.eps;
        expect(pe).toBeGreaterThan(5);
        expect(pe).toBeLessThan(80);
      }
      expect(c.products.length).toBe(3);
    }
  });
});

describe('a 1,000-company market', () => {
  it('lists, ticks and publishes one listing-wave story instead of 976 IPO articles', () => {
    const m = createMarket(0);
    const events = ensureCompanies(m, 1000);
    expect(events.length).toBe(1);
    expect(events[0].kind).toBe('listing_wave');
    expect(articleFor(events[0], 1, m, DEFAULT_CONFIG)!.headline).toContain('976');
    expect(listedDefs(m).length).toBe(1000);
    const t0 = performance.now();
    let articles = 0;
    const ticks = 1440; // one market day
    for (let i = 1; i <= ticks; i++) {
      const out = stepMarket(m, 7, DEFAULT_CONFIG, i * 60_000);
      for (const e of out.events) if (articleFor(e, 7, m, DEFAULT_CONFIG)) articles++;
    }
    const ms = performance.now() - t0;
    // Throughput budget for the server worker (one tick per minute) and catch-up runs.
    expect(ms / ticks).toBeLessThan(25);
    // News volume stays readable: roughly a few stories an hour, not hundreds.
    expect(articles).toBeGreaterThan(40);
    expect(articles).toBeLessThan(400);
    console.log(`1,000 companies: ${(ms / ticks).toFixed(2)} ms/tick, ${articles} articles in one market day`);
  });
});
