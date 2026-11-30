import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, createGame, stepMarket, seasonFor } from '../index';
import { buildInit, buildStep, KEEP_RAW, type WorkerLoad } from '../../server/worker';

const T0 = Date.UTC(2026, 10, 25, 20);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Simulate the DB round trip: whatever the worker stores is what it loads next minute. */
function loadFrom(init: ReturnType<typeof buildInit>): WorkerLoad {
  return clone({ initialized: true, nowMs: init.lastTickAt, seed: init.seed, tick: init.tick, market: init.market,
    config: init.config, season: init.season, pressure: {} });
}

describe('market worker (server)', () => {
  it('init warms up with the real engine and publishes trimmed state', () => {
    const p = buildInit(42, T0);
    const g = createGame(42, T0);
    expect(p.tick).toBe(g.market.tick);
    expect(p.quotes.map((q) => q.mid)).toEqual(Object.values(g.market.companies).map((c) => c.price));
    for (const c of Object.values(p.market.companies)) expect(c.raw.length).toBeLessThanOrEqual(KEEP_RAW);
    expect(p.ticks.length).toBeGreaterThan(12 * 200);
    expect(p.news.length).toBeGreaterThan(0);
  });

  it('stepping minute-by-minute through the DB round trip matches a continuous engine exactly', () => {
    const init = buildInit(7, T0);
    let load = loadFrom(init);
    const reference = createGame(7, T0).market;
    for (let minute = 1; minute <= 600; minute++) {
      const now = init.lastTickAt + minute * DEFAULT_CONFIG.tickMs;
      const step = buildStep(load, now)!;
      expect(step.fromTick).toBe(load.tick);
      expect(step.toTick).toBe(load.tick! + 1);
      stepMarket(reference, 7, DEFAULT_CONFIG, now);
      load = clone({ ...load, tick: step.toTick, market: step.market, nowMs: now });
    }
    for (const [t, c] of Object.entries(reference.companies)) expect(load.market!.companies[t].price, t).toBe(c.price);
  });

  it('catches up after downtime in bounded batches', () => {
    const init = buildInit(9, T0);
    const load = loadFrom(init);
    const step = buildStep(load, init.lastTickAt + 1000 * DEFAULT_CONFIG.tickMs)!;
    expect(step.toTick - step.fromTick).toBe(240);
  });

  it('returns null when no tick is due', () => {
    const init = buildInit(9, T0);
    expect(buildStep(loadFrom(init), init.lastTickAt + 1000)).toBeNull();
  });

  it('stops at the season cutoff and requests a rollover to the next week', () => {
    const init = buildInit(11, T0);
    const load = loadFrom(init);
    load.market!.lastTickAt = init.season.endMs - 3 * DEFAULT_CONFIG.tickMs - 1;
    const step = buildStep(load, init.season.endMs + 10 * DEFAULT_CONFIG.tickMs)!;
    expect(step.toTick - step.fromTick).toBe(3);
    expect(step.lastTickAt).toBeLessThan(init.season.endMs);
    expect(step.rollover).toEqual(seasonFor(init.season.endMs, DEFAULT_CONFIG));
  });

  it('applies aggregate citizen order flow as bounded impact', () => {
    const init = buildInit(13, T0);
    const a = loadFrom(init);
    const b = loadFrom(init);
    b.pressure = { PNCA: 5_000_000_00 };
    const now = init.lastTickAt + DEFAULT_CONFIG.tickMs;
    const pa = buildStep(a, now)!.quotes.find((q) => q.ticker === 'PNCA')!.mid;
    const pb = buildStep(b, now)!.quotes.find((q) => q.ticker === 'PNCA')!.mid;
    expect(pb).toBeGreaterThan(pa);
    expect(pb / pa).toBeLessThanOrEqual(1 + DEFAULT_CONFIG.maxImpactPerTick + 0.001);
  });

  it('never publishes hidden simulation internals in quotes, ticks or news', () => {
    const p = buildInit(3, T0);
    const s = JSON.stringify({ q: p.quotes, t: p.ticks.slice(0, 50), n: p.news });
    expect(s).not.toMatch(/fundamental|transient|pendingImpact|isTrue/);
  });
});

describe('market worker: IPO of new listings', () => {
  it('lists companies missing from the stored world and publishes IPO stories', () => {
    const init = buildInit(21, T0);
    const load = loadFrom(init);
    delete load.market!.companies.HIVE;
    delete load.market!.companies.LIFT;
    const step = buildStep(load, init.lastTickAt + DEFAULT_CONFIG.tickMs)!;
    expect(step.market.companies.HIVE).toBeDefined();
    expect(step.quotes.find((q) => q.ticker === 'LIFT')).toBeDefined();
    expect(step.news.filter((a) => a.eventKind === 'ipo').map((a) => a.tickers[0]).sort()).toEqual(['HIVE', 'LIFT']);
    expect(step.ticks.filter((t) => t[0] === 'HIVE').length).toBe(1);
  });
});
