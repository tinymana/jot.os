import type { EconomyConfig } from './config';
import { COMPANIES, COMPANY_BY_TICKER, PLAYER_COMPANIES, playerCompaniesVersion, RUMOR_TEMPLATES, RUMOR_TIER_MULT, SECTORS, UNIVERSE, UNIVERSE_INDEX, type CompanyDef, type Sector } from './companies';
import type { Minor } from './money';
import { between, hash32, normal, pickIndex, STREAM, strKey, uniform } from './rng';
import type { CompanyMarket, MarketEvent, MarketEventKind, MarketState, Regime } from './types';

const REGIMES: Record<Regime, { driftPerDay: number; volMult: number; label: string }> = {
  calm: { driftPerDay: 0.0005, volMult: 0.8, label: 'Calm' },
  bull: { driftPerDay: 0.004, volMult: 1.0, label: 'Bull market' },
  bear: { driftPerDay: -0.004, volMult: 1.25, label: 'Bear market' },
  volatile: { driftPerDay: 0, volMult: 1.8, label: 'Volatile' },
};
export const REGIME_LABEL = (r: Regime) => REGIMES[r].label;
const REGIME_ORDER: Regime[] = ['calm', 'bull', 'bear', 'volatile'];

/** Weak pull of fundamentals back toward their reference so a persistent market stays playable for months. */
const FUNDAMENTAL_PULL_PER_DAY = 0.01;

function newCompanyMarket(c: CompanyDef, at: number): CompanyMarket {
  return {
    ticker: c.ticker,
    fundamental: Math.log(c.refPrice),
    transient: 0,
    price: c.refPrice,
    dayOpen: c.refPrice,
    dayHigh: c.refPrice,
    dayLow: c.refPrice,
    raw: [c.refPrice],
    rawT: [at],
    candles: [],
    pendingImpact: 0,
    haltedUntilTick: -1,
    dayVolume: 0,
  };
}

/** Companies currently listed in this market, in stable universe order. */
export function listedDefs(market: MarketState): CompanyDef[] {
  const n = Object.keys(market.companies).length * 100_000 + playerCompaniesVersion.n;
  if (listedCache.market === market && listedCache.n === n) return listedCache.defs;
  const defs = [...UNIVERSE, ...PLAYER_COMPANIES].filter((c) => market.companies[c.ticker]);
  listedCache.market = market; listedCache.n = n; listedCache.defs = defs;
  return defs;
}
const listedCache: { market: MarketState | null; n: number; defs: CompanyDef[] } = { market: null, n: -1, defs: [] };

/** Make sure registered player companies are listed and unregistered ones are gone. Returns IPO events and delisted tickers. */
export function syncPlayerCompanies(market: MarketState): { events: MarketEvent[]; removed: string[] } {
  const events: MarketEvent[] = [];
  const removed: string[] = [];
  const wanted = new Set(PLAYER_COMPANIES.map((d) => d.ticker));
  for (const t of Object.keys(market.companies)) {
    if (UNIVERSE_INDEX[t] === undefined && !wanted.has(t)) { delete market.companies[t]; removed.push(t); }
  }
  for (const d of PLAYER_COMPANIES) {
    if (market.companies[d.ticker]) continue;
    market.companies[d.ticker] = newCompanyMarket(d, market.lastTickAt);
    events.push({ id: `ipo_${d.ticker}_${market.tick}`, tick: market.tick, at: market.lastTickAt, kind: 'ipo', ticker: d.ticker, impact: 0, data: { price: d.refPrice, founder: d.founder?.name ?? '' } });
  }
  listedCache.market = null;
  return { events, removed };
}

/**
 * A founder's product announcement. The outcome comes from the secret seed (55% launch, 45% flop), so the
 * founder can't know it in advance; on average it costs more than it moves the price.
 */
export function founderAnnouncement(market: MarketState, seed: number, actionId: string): MarketEvent | null {
  const cm = market.companies[actionId.split(':')[0]];
  const ticker = actionId.split(':')[0];
  if (!cm) return null;
  const key = strKey(actionId);
  const good = uniform(seed, STREAM.eventKind, market.tick, key, 91) < 0.55;
  const impact = good ? between(seed, 0.02, 0.08, STREAM.eventSize, market.tick, key, 92) : -between(seed, 0.02, 0.07, STREAM.eventSize, market.tick, key, 93);
  cm.fundamental += impact;
  return { id: `fa_${key.toString(36)}_${market.tick}`, tick: market.tick, at: market.lastTickAt, kind: good ? 'product_launch' : 'product_flop', ticker, impact, data: { founder: 1 } };
}

/**
 * A citizen's Jotter rumour: a transient nudge (1–2.5% × tier multiplier) that unwinds like other rumours.
 * Size comes from the secret seed; direction from the template.
 */
export function citizenRumor(market: MarketState, seed: number, r: { id: string; ticker: string; template: number; author: string }): MarketEvent | null {
  const cm = market.companies[r.ticker];
  const def = COMPANY_BY_TICKER[r.ticker];
  const tpl = RUMOR_TEMPLATES[r.template];
  if (!cm || !def || !tpl) return null;
  const key = strKey(r.id);
  const size = between(seed, 0.01, 0.025, STREAM.eventSize, market.tick, key, 95) * RUMOR_TIER_MULT[def.tier];
  const impact = tpl.up ? size : -size;
  cm.transient += impact;
  return { id: `cr_${key.toString(36)}_${market.tick}`, tick: market.tick, at: market.lastTickAt, kind: 'rumor', ticker: r.ticker, impact,
    data: { direction: tpl.up ? 'up' : 'down', citizen: r.author, template: r.template } };
}

/** Player companies whose price has sunk to the floor go bankrupt and are delisted (shares become worthless). */
export function bankruptPlayerCompanies(market: MarketState, config: EconomyConfig): MarketEvent[] {
  const out: MarketEvent[] = [];
  for (const d of PLAYER_COMPANIES) {
    const cm = market.companies[d.ticker];
    if (cm && cm.price <= config.minPrice) {
      out.push({ id: `bk_${d.ticker}_${market.tick}`, tick: market.tick, at: market.lastTickAt, kind: 'bankruptcy', ticker: d.ticker, impact: -1, data: { founder: d.founder?.name ?? '' } });
    }
  }
  return out;
}

/** IPOs larger than this become a single "listing wave" story instead of one article each. */
const IPO_WAVE = 6;

export function createMarket(startAt: number, universeSize: number = COMPANIES.length): MarketState {
  const companies: Record<string, CompanyMarket> = {};
  for (const c of UNIVERSE.slice(0, universeSize)) companies[c.ticker] = newCompanyMarket(c, startAt);
  return { tick: 0, lastTickAt: startAt, regime: 'calm', companies, pendingRumors: [] };
}

/**
 * List any companies added to the universe since this market was created (an IPO at the reference price).
 * No history is invented: a new listing's chart starts at its IPO. Returns IPO events to publish as news.
 */
export function ensureCompanies(market: MarketState, universeSize: number = COMPANIES.length): MarketEvent[] {
  const events: MarketEvent[] = [];
  const added: CompanyDef[] = [];
  for (const c of UNIVERSE.slice(0, universeSize)) {
    if (market.companies[c.ticker]) continue;
    market.companies[c.ticker] = newCompanyMarket(c, market.lastTickAt);
    added.push(c);
  }
  if (added.length > IPO_WAVE) {
    events.push({ id: `ipo_wave_${market.tick}_${added.length}`, tick: market.tick, at: market.lastTickAt, kind: 'listing_wave', impact: 0,
      data: { count: added.length, tickers: added.slice(0, 8).map((c) => c.ticker).join(',') } });
  } else {
    for (const c of added) events.push({ id: `ipo_${c.ticker}`, tick: market.tick, at: market.lastTickAt, kind: 'ipo', ticker: c.ticker, impact: 0, data: { price: c.refPrice } });
  }
  return events;
}

// ------------------------------------------------------------------ quotes

export interface Quote {
  ticker: string;
  tick: number;
  at: number;
  mid: Minor;
  bid: Minor;
  ask: Minor;
  spreadBps: number;
  halted: boolean;
}

export function spreadBpsFor(def: CompanyDef): number {
  return Math.round(8 + def.volPerDay * 400);
}

export function getQuote(market: MarketState, ticker: string): Quote {
  const def = COMPANY_BY_TICKER[ticker];
  const cm = market.companies[ticker];
  if (!def || !cm) throw new Error(`Unknown ticker ${ticker}`);
  const spreadBps = spreadBpsFor(def);
  const half = Math.max(1, Math.round((cm.price * spreadBps) / 20_000));
  const bid = Math.max(1, cm.price - half);
  const ask = cm.price + half;
  return {
    ticker, tick: market.tick, at: market.lastTickAt, mid: cm.price, bid, ask, spreadBps,
    halted: market.tick < cm.haltedUntilTick,
  };
}

/** Queue bounded, decaying market impact from executed player volume. */
export function applyOrderPressure(
  market: MarketState, config: EconomyConfig, ticker: string, side: 'buy' | 'sell', notional: Minor,
): number {
  const def = COMPANY_BY_TICKER[ticker];
  const cm = market.companies[ticker];
  const raw = config.impactPerDepth * (notional / def.liquidityDepth);
  const signed = (side === 'buy' ? 1 : -1) * Math.min(raw, config.maxImpactPerTick);
  const cap = config.maxImpactPerTick;
  cm.pendingImpact = Math.max(-cap, Math.min(cap, cm.pendingImpact + signed));
  return signed;
}

// ------------------------------------------------------------------ schedule

export function weekTicks(config: EconomyConfig) { return config.ticksPerDay * 7; }

/** Ticks between a company's earnings reports (weekly for large caps, every 4 weeks for smaller ones). */
export function earningsPeriodTicks(config: EconomyConfig, ticker: string): number {
  return config.ticksPerDay * (COMPANY_BY_TICKER[ticker]?.earningsEveryDays ?? 7);
}

/** Published earnings calendar: each company reports once per earnings period. Outcome is private. */
export function earningsTickFor(seed: number, config: EconomyConfig, ticker: string, week: number): number {
  const wt = earningsPeriodTicks(config, ticker);
  // avoid the very first/last hour of the week
  const offset = config.ticksPerDay / 24 + (hash32(seed, STREAM.earningsSchedule, week, strKey(ticker)) % (wt - config.ticksPerDay / 12));
  return week * wt + Math.floor(offset);
}

export function nextEarningsTick(seed: number, config: EconomyConfig, ticker: string, fromTick: number): number {
  const wt = earningsPeriodTicks(config, ticker);
  let week = Math.floor(fromTick / wt);
  for (let i = 0; i < 3; i++, week++) {
    const t = earningsTickFor(seed, config, ticker, week);
    if (t > fromTick) return t;
  }
  return earningsTickFor(seed, config, ticker, week);
}

// ------------------------------------------------------------------ tick

export interface TickOutput {
  tick: number;
  at: number;
  events: MarketEvent[];
  dividends: { ticker: string; perShare: Minor }[];
  dayRolled: boolean;
}

// Phase 3 balance (economy 0.2.0): flops up / contract wins down so unscheduled news is close to zero-mean.
const COMPANY_EVENT_WEIGHTS: [MarketEventKind, number][] = [
  ['product_launch', 22], ['product_flop', 17], ['scandal', 9], ['contract_win', 17],
  ['analyst_upgrade', 11], ['analyst_downgrade', 11], ['rumor', 13],
];
// Balanced: three positive, three negative macro stories.
const MACRO_KINDS: MarketEventKind[] = ['macro_rate_cut', 'macro_rate_hike', 'macro_gdp_beat', 'macro_gdp_miss', 'macro_gold_rush', 'macro_tax_hike'];

function weighted<T>(seed: number, items: [T, number][], ...keys: number[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = uniform(seed, ...keys) * total;
  for (const [v, w] of items) { if ((r -= w) < 0) return v; }
  return items[items.length - 1][0];
}

function eventId(tick: number, n: number) { return `ev_${tick}_${n}`; }

/**
 * Advance the market by exactly one tick. Pure function of (state, seed, config, at);
 * mutates `market` in place and returns the events it produced.
 */
export function stepMarket(market: MarketState, seed: number, config: EconomyConfig, at: number): TickOutput {
  const tick = market.tick + 1;
  const tpd = config.ticksPerDay;
  const sqrtTpd = Math.sqrt(tpd);
  const events: MarketEvent[] = [];
  const dividends: { ticker: string; perShare: Minor }[] = [];
  let n = 0;

  // --- regime switching
  if (uniform(seed, STREAM.regime, tick) < config.regimeSwitchPerDay / tpd) {
    const next = REGIME_ORDER[pickIndex(seed, REGIME_ORDER.length, STREAM.regime, tick, 7)];
    if (next !== market.regime) {
      events.push({ id: eventId(tick, n++), tick, at, kind: 'regime_change', impact: 0, data: { from: market.regime, to: next } });
      market.regime = next;
    }
  }
  const regime = REGIMES[market.regime];

  // --- factor shocks
  const marketShock = normal(seed, STREAM.marketShock, tick) * (config.marketVolPerDay / sqrtTpd) * regime.volMult
    + regime.driftPerDay / tpd;
  const sectorShock: Record<string, number> = {};
  const sectorEventImpact: Record<string, number> = {};
  for (const [sector, { idx }] of Object.entries(SECTORS)) {
    sectorShock[sector] = normal(seed, STREAM.sectorShock, tick, idx) * (config.sectorVolPerDay / sqrtTpd) * regime.volMult;
    if (uniform(seed, STREAM.event, tick, 1000 + idx) < 0.08 / tpd) {
      const up = uniform(seed, STREAM.eventKind, tick, 1000 + idx) < 0.5;
      const size = between(seed, 0.02, 0.06, STREAM.eventSize, tick, 1000 + idx);
      const impact = up ? size : -size;
      sectorEventImpact[sector] = impact;
      events.push({ id: eventId(tick, n++), tick, at, kind: up ? 'sector_boom' : 'supply_disruption', sector: sector as Sector, impact });
    }
  }

  // --- macro events (market-wide, scaled by beta)
  let macroImpact = 0;
  if (uniform(seed, STREAM.macro, tick) < config.macroEventsPerDay / tpd) {
    const kind = MACRO_KINDS[pickIndex(seed, MACRO_KINDS.length, STREAM.macro, tick, 3)];
    const size = between(seed, 0.005, 0.025, STREAM.macro, tick, 5);
    const positive = kind === 'macro_rate_cut' || kind === 'macro_gdp_beat' || kind === 'macro_gold_rush';
    macroImpact = positive ? size : -size;
    events.push({ id: eventId(tick, n++), tick, at, kind, impact: macroImpact });
  }

  const dayRolled = tick % tpd === 0;
  const maxMove = Math.log(1 + config.maxTickMove);
  const retention = config.transientRetention;
  const pull = FUNDAMENTAL_PULL_PER_DAY / tpd;

  for (const def of listedDefs(market)) {
    const cm = market.companies[def.ticker];
    const key = strKey(def.ticker);
    let permanent = 0;
    let transientJump = 0;

    // scheduled earnings
    const period = Math.floor(tick / earningsPeriodTicks(config, def.ticker));
    if (earningsTickFor(seed, config, def.ticker, period) === tick) {
      const surprise = normal(seed, STREAM.eventSize, tick, key, 11);
      const impact = Math.max(-0.15, Math.min(0.15, surprise * 0.045));
      const kind: MarketEventKind = impact > 0.012 ? 'earnings_beat' : impact < -0.012 ? 'earnings_miss' : 'earnings_inline';
      permanent += impact;
      // Reported EPS: consensus is the last report; the surprise moves EPS (and the price) together.
      const expected = cm.eps ?? def.fundamentals.eps;
      const reported = Math.round(expected + Math.abs(expected) * (Math.exp(impact * 2.5) - 1));
      cm.eps = reported;
      events.push({ id: eventId(tick, n++), tick, at, kind, ticker: def.ticker, impact, data: { surprise: Math.round(surprise * 100) / 100, eps: reported, expected } });
    }

    // unscheduled company events (bigger companies make more news)
    if (uniform(seed, STREAM.event, tick, key) < config.companyEventsPerDay * def.eventRate / tpd) {
      const kind = weighted(seed, COMPANY_EVENT_WEIGHTS, STREAM.eventKind, tick, key);
      const id = eventId(tick, n++);
      const r = (lo: number, hi: number) => between(seed, lo, hi, STREAM.eventSize, tick, key);
      let impact = 0;
      switch (kind) {
        case 'product_launch': impact = r(0.02, 0.08); break;
        case 'product_flop': impact = -r(0.02, 0.07); break;
        case 'scandal': impact = -r(0.06, 0.16); break;
        case 'contract_win': impact = r(0.015, 0.06); break;
        case 'analyst_upgrade': impact = r(0.01, 0.035); break;
        case 'analyst_downgrade': impact = -r(0.01, 0.035); break;
        case 'rumor': {
          const up = uniform(seed, STREAM.rumorTruth, tick, key, 1) < 0.55;
          const size = (up ? 1 : -1) * r(0.02, 0.06);
          const isTrue = uniform(seed, STREAM.rumorTruth, tick, key, 2) < 0.55;
          const resolveTick = tick + Math.floor(between(seed, tpd / 24, tpd / 4, STREAM.rumorTruth, tick, key, 3));
          market.pendingRumors.push({ id, ticker: def.ticker, size, resolveTick, isTrue });
          transientJump += size;
          events.push({ id, tick, at, kind, ticker: def.ticker, impact: size, data: { direction: up ? 'up' : 'down' } });
          break;
        }
      }
      if (kind !== 'rumor') {
        permanent += impact;
        events.push({ id, tick, at, kind, ticker: def.ticker, impact });
      }
    }

    // rumour resolution
    for (const pr of market.pendingRumors) {
      if (pr.ticker !== def.ticker || pr.resolveTick !== tick) continue;
      if (pr.isTrue) {
        // the move becomes permanent ("priced in"); transient portion converted
        permanent += pr.size;
        transientJump -= pr.size;
        events.push({ id: eventId(tick, n++), tick, at, kind: 'rumor_confirmed', ticker: def.ticker, impact: 0, relatesTo: pr.id, data: { direction: pr.size > 0 ? 'up' : 'down' } });
      } else {
        transientJump -= pr.size * 0.8;
        events.push({ id: eventId(tick, n++), tick, at, kind: 'rumor_denied', ticker: def.ticker, impact: -pr.size * 0.8, relatesTo: pr.id, data: { direction: pr.size > 0 ? 'up' : 'down' } });
      }
    }

    // dividends (ex-dividend drop keeps total return neutral)
    if (dayRolled && def.dividendPerDay > 0) {
      const perShare = Math.max(1, Math.round(cm.price * def.dividendPerDay));
      dividends.push({ ticker: def.ticker, perShare });
      permanent += Math.log(1 - perShare / cm.price);
    }

    const anchor = Math.log(def.refPrice);
    const idio = normal(seed, STREAM.idio, tick, key) * (def.volPerDay / sqrtTpd) * regime.volMult;
    const dF = def.driftPerDay / tpd + def.beta * (marketShock + macroImpact) + sectorShock[def.sector]
      + (sectorEventImpact[def.sector] ?? 0) * between(seed, 0.6, 1.3, STREAM.sectorShock, tick, key)
      + idio + permanent - pull * (cm.fundamental - anchor);

    const oldLog = Math.log(cm.price);
    let fundamental = cm.fundamental + dF;
    let transient = cm.transient * retention + transientJump + cm.pendingImpact;
    cm.pendingImpact = 0;

    let target = fundamental + transient;
    const delta = target - oldLog;
    if (delta > maxMove || delta < -maxMove) {
      // bounded move: clamp, then absorb the excess into the transient so it unwinds gradually
      target = oldLog + Math.sign(delta) * maxMove;
      transient = target - fundamental;
    }
    const minLog = Math.log(config.minPrice);
    if (fundamental < minLog) fundamental = minLog;
    if (target < minLog) { target = minLog; transient = target - fundamental; }
    cm.fundamental = fundamental;
    cm.transient = transient;

    const halted = tick < cm.haltedUntilTick;
    if (!halted) {
      cm.price = Math.max(config.minPrice, Math.round(Math.exp(target)));
    }

    // circuit breaker on rolling window
    const windowIdx = cm.raw.length - config.circuitWindowTicks;
    if (!halted && windowIdx >= 0) {
      const ref = cm.raw[windowIdx];
      if (Math.abs(Math.log(cm.price / ref)) > Math.log(1 + config.circuitThreshold)) {
        cm.haltedUntilTick = tick + config.circuitHaltTicks;
        events.push({ id: eventId(tick, n++), tick, at, kind: 'circuit_halt', ticker: def.ticker, impact: 0, data: { ticks: config.circuitHaltTicks } });
      }
    }

    // history
    cm.raw.push(cm.price);
    cm.rawT.push(at);
    if (cm.raw.length > config.rawHistory) { cm.raw.shift(); cm.rawT.shift(); }
    const last = cm.candles[cm.candles.length - 1];
    if (!last || tick - last.tick >= config.candleTicks) {
      cm.candles.push({ t: at, tick, o: cm.price, h: cm.price, l: cm.price, c: cm.price });
      if (cm.candles.length > config.maxCandles) cm.candles.shift();
    } else {
      last.h = Math.max(last.h, cm.price);
      last.l = Math.min(last.l, cm.price);
      last.c = cm.price;
    }

    if (dayRolled) {
      cm.prevDayOpen = cm.dayOpen; cm.dayOpen = cm.price; cm.dayHigh = cm.price; cm.dayLow = cm.price; cm.dayVolume = 0;
    } else {
      cm.dayHigh = Math.max(cm.dayHigh, cm.price);
      cm.dayLow = Math.min(cm.dayLow, cm.price);
    }
  }

  market.pendingRumors = market.pendingRumors.filter((r) => r.resolveTick > tick);
  if (dayRolled) events.push({ id: eventId(tick, n++), tick, at, kind: 'daily_brief', impact: 0 });

  market.tick = tick;
  market.lastTickAt = at;
  return { tick, at, events, dividends, dayRolled };
}

export function dayChange(market: MarketState, ticker: string): { abs: Minor; pct: number } {
  const cm = market.companies[ticker];
  if (!cm) return { abs: 0, pct: 0 };
  const abs = cm.price - cm.dayOpen;
  return { abs, pct: cm.dayOpen ? abs / cm.dayOpen : 0 };
}

/** % change over the last `ticks` ticks using raw history (falls back to oldest). */
export function changeOver(market: MarketState, ticker: string, ticks: number): number {
  const cm = market.companies[ticker];
  const i = Math.max(0, cm.raw.length - 1 - ticks);
  const ref = cm.raw[i];
  return ref ? cm.price / ref - 1 : 0;
}
