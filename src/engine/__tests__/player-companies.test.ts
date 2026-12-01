import { afterEach, describe, expect, it } from 'vitest';
import { COMPANY_BY_TICKER, DEFAULT_CONFIG, FOUNDING, PLAYER_COMPANIES, playerCompanyDef, registerPlayerCompanies, type PlayerCompanyRow } from '../index';
import { buildInit, buildStep, type WorkerLoad } from '../../server/worker';

const T0 = Date.UTC(2026, 10, 25, 20);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const row = (over: Partial<PlayerCompanyRow> = {}): PlayerCompanyRow => ({
  ticker: 'ZZQX', name: 'Baron Bullion Biscuits', sector: 'staples', industry: 'Food & Beverage', tagline: 'Crunch time.',
  founderId: 'u1', founderName: 'Baron Bullion', dividend: 'low', foundedYear: 2026, ...over,
});
function load(init: ReturnType<typeof buildInit>, extra: Partial<WorkerLoad> = {}): WorkerLoad {
  return clone({ initialized: true, nowMs: init.lastTickAt, seed: init.seed, tick: init.tick, market: init.market,
    config: init.config, season: init.season, pressure: {}, ...extra });
}

afterEach(() => registerPlayerCompanies([]));

describe('player-founded companies', () => {
  it('definitions are deterministic and never shadow universe companies', () => {
    expect(playerCompanyDef(row())).toEqual(playerCompanyDef(row()));
    const d = playerCompanyDef(row());
    expect(d.refPrice).toBe(FOUNDING.ipoPrice);
    expect(d.ceo).toBe('Baron Bullion');
    registerPlayerCompanies([d, playerCompanyDef(row({ ticker: 'PXVT', name: 'Impostor' }))]);
    expect(PLAYER_COMPANIES.map((x) => x.ticker)).toEqual(['ZZQX']);
    expect(COMPANY_BY_TICKER.PXVT.name).toBe('Pixelvault Systems');
    registerPlayerCompanies([]);
    expect(COMPANY_BY_TICKER.ZZQX).toBeUndefined();
  });

  it('the worker lists a new company at the IPO price with a story, applies founder announcements once, and closes it when it leaves the round', () => {
    const init = buildInit(11, T0);
    const s1 = buildStep(load(init, { playerCompanies: [row()], companyActions: [] }), init.lastTickAt + 60_000)!;
    expect(s1.market.companies.ZZQX).toBeDefined();
    expect(s1.quotes.some((q) => q.ticker === 'ZZQX')).toBe(true);
    const ipo = s1.news.find((a) => a.eventKind === 'ipo' && a.headline.includes('Baron Bullion'));
    expect(ipo).toBeDefined();
    expect(ipo!.tick).toBeGreaterThan(init.tick); // delivered with the next tick, not the one clients already have

    const l2 = load({ ...init, market: s1.market, tick: s1.toTick, lastTickAt: s1.lastTickAt } as never, { playerCompanies: [row()], companyActions: [{ id: 'a1', ticker: 'ZZQX', action: 'launch' }] });
    l2.nowMs = s1.lastTickAt + 60_000;
    const f0 = l2.market!.companies.ZZQX.fundamental;
    const s2 = buildStep(l2)!;
    expect(s2.appliedActions).toEqual(['a1']);
    expect(s2.market.companies.ZZQX.fundamental).not.toBe(f0);
    expect(s2.news.some((a) => a.tickers.includes('ZZQX') && /founder/i.test(a.headline))).toBe(true);

    const l3 = load({ ...init, market: s2.market, tick: s2.toTick, lastTickAt: s2.lastTickAt } as never, { playerCompanies: [], companyActions: [] });
    l3.nowMs = s2.lastTickAt + 60_000;
    const s3 = buildStep(l3)!;
    expect(s3.market.companies.ZZQX).toBeUndefined();
    expect(s3.delisted).toContain('ZZQX');
  });

  it('a company at the price floor goes bankrupt and is delisted', () => {
    const init = buildInit(12, T0);
    const s1 = buildStep(load(init, { playerCompanies: [row()] }), init.lastTickAt + 60_000)!;
    const m = clone(s1.market);
    m.companies.ZZQX.fundamental = Math.log(DEFAULT_CONFIG.minPrice) - 3; // collapsed fundamentals…
    m.companies.ZZQX.transient = 0; m.companies.ZZQX.price = DEFAULT_CONFIG.minPrice; // …and already at the floor
    const l2 = load({ ...init, market: m, tick: s1.toTick, lastTickAt: s1.lastTickAt } as never, { playerCompanies: [row()] });
    l2.nowMs = s1.lastTickAt + 60_000;
    const s2 = buildStep(l2)!;
    expect(s2.delisted).toContain('ZZQX');
    expect(s2.market.companies.ZZQX).toBeUndefined();
    expect(s2.news.some((a) => a.eventKind === 'bankruptcy')).toBe(true);
  });
});

describe('Jotter citizen rumours', () => {
  it('apply a transient nudge in the template direction, with a credited Times story, and unwind', () => {
    const init = buildInit(13, T0);
    const l = load(init, { rumors: [{ id: 'r1', ticker: 'QUIL', template: 0, author: 'Baron Bullion' }, { id: 'r2', ticker: 'SPIL', template: 5, author: 'Duchess' }] });
    const x0 = { QUIL: l.market!.companies.QUIL.transient, SPIL: l.market!.companies.SPIL.transient };
    const s1 = buildStep(l, init.lastTickAt + 60_000)!;
    expect(s1.appliedRumors).toEqual(['r1', 'r2']);
    expect(s1.news.find((a) => a.tickers.includes('QUIL') && a.label === 'rumor')!.headline).toContain('Baron Bullion');
    // QUIL pushed up, SPIL pushed down (transient after one tick of decay still shows the direction)
    expect(s1.market.companies.QUIL.transient).toBeGreaterThan(x0.QUIL * 0.985);
    expect(s1.market.companies.SPIL.transient).toBeLessThan(x0.SPIL * 0.985);
  });

  it('cannot be farmed: buying first and selling at the peak loses money after spread, slippage, fees and the rumour cost', async () => {
    const { RUMOR_RULES, RUMOR_TIER_MULT, TIERS, DEFAULT_CONFIG: C } = await import('../index');
    for (const tier of Object.keys(TIERS) as (keyof typeof TIERS)[]) {
      const depth = TIERS[tier].depth[0] * 100; // thinnest market in the tier (minor units)
      const notional = depth * C.maxOrderDepthFraction; // the biggest allowed order
      const best = 0.025 * RUMOR_TIER_MULT[tier]; // largest possible nudge
      const slip = (C.slippageBpsPerDepth * C.maxOrderDepthFraction) / 10_000; // each way
      const costs = notional * (2 * slip + 2 * C.feeBps / 10_000 + 0.002); // + ~20 bps spread
      expect(notional * best - costs).toBeLessThan(RUMOR_RULES.cost);
    }
  });
});
