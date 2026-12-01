/**
 * Market worker logic (Phase 2). Pure and testable: given what jotos_worker_load returned,
 * compute the payload for jotos_worker_apply. Runs inside the `jotos-tick` Edge Function,
 * which pg_cron triggers every minute. Uses exactly the same engine as the local demo.
 */
import { DEFAULT_CONFIG, type EconomyConfig } from '../engine/config';
import { COMPANY_BY_TICKER, playerCompanyDef, registerPlayerCompanies, type PlayerCompanyRow } from '../engine/companies';
import { applyOrderPressure, bankruptPlayerCompanies, citizenRumor, createMarket, founderAnnouncement, listedDefs, syncPlayerCompanies, ensureCompanies, getQuote, nextEarningsTick, spreadBpsFor, stepMarket } from '../engine/market';
import { articleFor } from '../engine/news';
import { seasonFor } from '../engine/season';
import type { Candle, MarketState, NewsArticle, SeasonInfo } from '../engine/types';

/** History kept inside the world row (the rest lives in market_ticks / candles tables). */
export const KEEP_RAW = 16; // circuit-breaker window (15 ticks) + current
export const KEEP_CANDLES = 2; // the open candle (daily brief uses prevDayOpen, not candle history)
export const MAX_TICKS_PER_RUN = 240;
/** Bound on per-tick price rows written per run, so catch-up stays small with ~1,000+ companies. */
export const MAX_TICK_ROWS_PER_RUN = 40_000;

export interface WorkerLoad {
  initialized: boolean;
  nowMs: number;
  seed?: number;
  tick?: number;
  market?: MarketState;
  config?: Partial<EconomyConfig>;
  season?: SeasonInfo;
  /** Signed mid-notional executed by citizens during the current tick, per ticker. */
  pressure?: Record<string, number>;
  /** Player-founded companies listed this round. */
  playerCompanies?: PlayerCompanyRow[];
  /** Founder announcements waiting to be applied. */
  companyActions?: { id: string; ticker: string; action: 'launch' }[];
  /** Jotter rumours waiting to be applied. */
  rumors?: { id: string; ticker: string; template: number; author: string }[];
}

type TickRow = [string, number, number, number]; // ticker, tick, at, price
type CandleRow = [string, number, number, number, number, number, number]; // ticker, tick, at, o, h, l, c

export interface QuoteRow {
  ticker: string; tick: number; mid: number; bid: number; ask: number; spreadBps: number; halted: boolean;
  depth: number; dayOpen: number; dayHigh: number; dayLow: number;
}

export interface MarketPayload {
  market: MarketState;
  earnings: Record<string, number>;
  quotes: QuoteRow[];
  ticks: TickRow[];
  candles: CandleRow[];
  news: NewsArticle[];
}

export interface InitPayload extends MarketPayload {
  seed: number; tick: number; lastTickAt: number; config: EconomyConfig; season: SeasonInfo;
}

export interface StepPayload extends MarketPayload {
  fromTick: number; toTick: number; lastTickAt: number;
  dividends: { tick: number; ticker: string; perShare: number }[];
  sampleEquity: boolean;
  rollover?: SeasonInfo;
  /** Founder actions applied in this run (server marks them done). */
  appliedActions?: string[];
  /** Jotter rumours applied in this run. */
  appliedRumors?: string[];
  /** Tickers removed from the market (bankrupt or closed player companies). */
  delisted?: string[];
}

export function trimMarket(m: MarketState): MarketState {
  const companies: MarketState['companies'] = {};
  for (const [t, c] of Object.entries(m.companies)) {
    // rawT is not stored: ticks are evenly spaced and rebuilt from lastTickAt on load.
    companies[t] = { ...c, raw: c.raw.slice(-KEEP_RAW), rawT: [], candles: c.candles.slice(-KEEP_CANDLES) };
  }
  return { ...m, companies };
}

export function quotesFor(market: MarketState): QuoteRow[] {
  return listedDefs(market).map((c) => {
    const q = getQuote(market, c.ticker);
    const cm = market.companies[c.ticker];
    return {
      ticker: c.ticker, tick: market.tick, mid: q.mid, bid: q.bid, ask: q.ask, spreadBps: spreadBpsFor(c), halted: q.halted,
      depth: COMPANY_BY_TICKER[c.ticker].liquidityDepth, dayOpen: cm.dayOpen, dayHigh: cm.dayHigh, dayLow: cm.dayLow,
    };
  });
}

export function earningsFor(seed: number, config: EconomyConfig, market: MarketState): Record<string, number> {
  return Object.fromEntries(listedDefs(market).map((c) => [c.ticker, nextEarningsTick(seed, config, c.ticker, market.tick)]));
}

const candleRow = (ticker: string, c: Candle): CandleRow => [ticker, c.tick, c.t, c.o, c.h, c.l, c.c];

/** First run: warm the market up with the real simulation (no fabricated history). */
export function buildInit(seed: number, nowMs: number, config: EconomyConfig = DEFAULT_CONFIG): InitPayload {
  // Same warm-up as createGame (2.5 market days), without pulling the whole game into the worker bundle.
  const warmup = Math.floor(config.ticksPerDay * 2.5);
  const start = nowMs - warmup * config.tickMs;
  const m = createMarket(start, config.universeSize);
  const news: NewsArticle[] = [];
  for (let i = 1; i <= warmup; i++) {
    const out = stepMarket(m, seed, config, start + i * config.tickMs);
    for (const e of out.events) {
      const a = articleFor(e, seed, m, config);
      if (a) news.unshift(a);
    }
  }
  const ticks: TickRow[] = [];
  const candles: CandleRow[] = [];
  for (const c of listedDefs(m)) {
    const cm = m.companies[c.ticker];
    cm.raw.forEach((p, i) => ticks.push([c.ticker, m.tick - (cm.raw.length - 1 - i), cm.rawT[i], p]));
    for (const cd of cm.candles) candles.push(candleRow(c.ticker, cd));
  }
  return {
    seed, tick: m.tick, lastTickAt: m.lastTickAt, config, season: seasonFor(nowMs, config),
    market: trimMarket(m), earnings: earningsFor(seed, config, m), quotes: quotesFor(m), ticks, candles,
    news: news.slice(0, 150),
  };
}

/** Advance from the loaded world to `nowMs` (bounded per run). Returns null when there is nothing to do. */
export function buildStep(load: WorkerLoad, nowMs: number = load.nowMs): StepPayload | null {
  if (!load.initialized || load.market == null || load.seed == null || load.season == null || load.tick == null) {
    throw new Error('world not initialized');
  }
  const config: EconomyConfig = { ...DEFAULT_CONFIG, ...load.config };
  const seed = Number(load.seed);
  const market = load.market;
  const season = load.season;
  const fromTick = Number(load.tick);
  for (const cm of Object.values(market.companies)) {
    if (!cm.rawT || cm.rawT.length !== cm.raw.length) cm.rawT = cm.raw.map((_, i) => market.lastTickAt - (cm.raw.length - 1 - i) * config.tickMs);
  }

  // New companies in the universe IPO into the live market (no invented history).
  const ipoNews: NewsArticle[] = [];
  for (const e of ensureCompanies(market, config.universeSize)) {
    const a = articleFor(e, seed, market, config);
    if (a) ipoNews.push(a);
  }

  // Player-founded companies: list new ones, drop ones that closed, apply founder announcements.
  registerPlayerCompanies((load.playerCompanies ?? []).map(playerCompanyDef));
  const sync = syncPlayerCompanies(market);
  const delisted: string[] = [...sync.removed];
  for (const e of sync.events) {
    const a = articleFor(e, seed, market, config);
    if (a) ipoNews.push(a);
  }
  const appliedActions: string[] = [];
  for (const act of load.companyActions ?? []) {
    appliedActions.push(act.id);
    if (act.action !== 'launch' || !market.companies[act.ticker]) continue;
    const e = founderAnnouncement(market, seed, `${act.ticker}:${act.id}`);
    const a = e && articleFor(e, seed, market, config);
    if (a) ipoNews.push(a);
  }

  // Aggregate citizen order flow from the tick that is closing becomes bounded, decaying impact.
  for (const [ticker, flow] of Object.entries(load.pressure ?? {})) {
    if (flow && COMPANY_BY_TICKER[ticker]) applyOrderPressure(market, config, ticker, flow > 0 ? 'buy' : 'sell', Math.abs(Number(flow)));
  }

  const appliedRumors: string[] = [];
  for (const r of load.rumors ?? []) {
    appliedRumors.push(r.id);
    const e = citizenRumor(market, seed, r);
    const a = e && articleFor(e, seed, market, config);
    if (a) ipoNews.push(a);
  }

  // Stories created between ticks (IPOs, founder announcements) go out with the next tick, so clients that
  // already have the current tick still receive them in their incremental feed.
  for (const a of ipoNews) { a.tick = market.tick + 1; a.at = market.lastTickAt + config.tickMs; }

  let due = Math.floor((nowMs - market.lastTickAt) / config.tickMs);
  if (due > config.maxCatchUpTicks) {
    market.lastTickAt += (due - config.maxCatchUpTicks) * config.tickMs; // the market "sleeps" beyond the cap
    due = config.maxCatchUpTicks;
  }
  const perRun = Math.max(1, Math.min(MAX_TICKS_PER_RUN, Math.floor(MAX_TICK_ROWS_PER_RUN / Math.max(1, listedDefs(market).length))));
  const n = Math.max(0, Math.min(due, perRun));
  const ticks: TickRow[] = [];
  const touched = new Map<string, CandleRow>();
  const news: NewsArticle[] = [...ipoNews];
  const dividends: StepPayload['dividends'] = [];
  let sampleEquity = false;
  let rollover: SeasonInfo | undefined;

  for (let i = 0; i < n; i++) {
    const at = market.lastTickAt + config.tickMs;
    if (at >= season.endMs) { rollover = seasonFor(season.endMs, config); break; }
    const out = stepMarket(market, seed, config, at);
    for (const e of out.events) {
      const a = articleFor(e, seed, market, config);
      if (a) news.push(a);
    }
    for (const d of out.dividends) dividends.push({ tick: out.tick, ...d });
    for (const c of listedDefs(market)) {
      const cm = market.companies[c.ticker];
      ticks.push([c.ticker, out.tick, at, cm.price]);
      const last = cm.candles[cm.candles.length - 1];
      touched.set(`${c.ticker}:${last.tick}`, candleRow(c.ticker, last));
    }
    if (out.tick % config.candleTicks === 0) sampleEquity = true;
  }
  for (const e of bankruptPlayerCompanies(market, config)) {
    const a = articleFor(e, seed, market, config);
    if (a) news.push(a);
    if (e.ticker) { delete market.companies[e.ticker]; delisted.push(e.ticker); }
  }
  if (!rollover && ticks.length === 0 && nowMs >= season.endMs) rollover = seasonFor(season.endMs, config);
  if (ticks.length === 0 && !rollover) return null;

  return {
    fromTick, toTick: market.tick, lastTickAt: market.lastTickAt,
    market: trimMarket(market), earnings: earningsFor(seed, config, market), quotes: quotesFor(market),
    ticks, candles: [...touched.values()], news: news.slice(-150), dividends, sampleEquity, rollover,
    appliedActions, appliedRumors, delisted,
  };
}
