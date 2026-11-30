/**
 * Market worker logic (Phase 2). Pure and testable: given what jotos_worker_load returned,
 * compute the payload for jotos_worker_apply. Runs inside the `jotos-tick` Edge Function,
 * which pg_cron triggers every minute. Uses exactly the same engine as the local demo.
 */
import { DEFAULT_CONFIG, type EconomyConfig } from '../engine/config';
import { COMPANIES, COMPANY_BY_TICKER } from '../engine/companies';
import { applyOrderPressure, createMarket, ensureCompanies, getQuote, nextEarningsTick, spreadBpsFor, stepMarket } from '../engine/market';
import { articleFor } from '../engine/news';
import { seasonFor } from '../engine/season';
import type { Candle, MarketState, NewsArticle, SeasonInfo } from '../engine/types';

/** History kept inside the world row (the rest lives in market_ticks / candles tables). */
export const KEEP_RAW = 20;
export const KEEP_CANDLES = 100; // > 1 market day of 15-tick candles, needed by the daily brief
export const MAX_TICKS_PER_RUN = 240;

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
}

export function trimMarket(m: MarketState): MarketState {
  const companies: MarketState['companies'] = {};
  for (const [t, c] of Object.entries(m.companies)) {
    companies[t] = { ...c, raw: c.raw.slice(-KEEP_RAW), rawT: c.rawT.slice(-KEEP_RAW), candles: c.candles.slice(-KEEP_CANDLES) };
  }
  return { ...m, companies };
}

export function quotesFor(market: MarketState): QuoteRow[] {
  return COMPANIES.map((c) => {
    const q = getQuote(market, c.ticker);
    const cm = market.companies[c.ticker];
    return {
      ticker: c.ticker, tick: market.tick, mid: q.mid, bid: q.bid, ask: q.ask, spreadBps: spreadBpsFor(c), halted: q.halted,
      depth: COMPANY_BY_TICKER[c.ticker].liquidityDepth, dayOpen: cm.dayOpen, dayHigh: cm.dayHigh, dayLow: cm.dayLow,
    };
  });
}

export function earningsFor(seed: number, config: EconomyConfig, market: MarketState): Record<string, number> {
  return Object.fromEntries(COMPANIES.map((c) => [c.ticker, nextEarningsTick(seed, config, c.ticker, market.tick)]));
}

const candleRow = (ticker: string, c: Candle): CandleRow => [ticker, c.tick, c.t, c.o, c.h, c.l, c.c];

/** First run: warm the market up with the real simulation (no fabricated history). */
export function buildInit(seed: number, nowMs: number, config: EconomyConfig = DEFAULT_CONFIG): InitPayload {
  // Same warm-up as createGame (2.5 market days), without pulling the whole game into the worker bundle.
  const warmup = Math.floor(config.ticksPerDay * 2.5);
  const start = nowMs - warmup * config.tickMs;
  const m = createMarket(start);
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
  for (const c of COMPANIES) {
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

  // New companies in the universe IPO into the live market (no invented history).
  const ipoNews: NewsArticle[] = [];
  for (const e of ensureCompanies(market)) {
    const a = articleFor(e, seed, market, config);
    if (a) ipoNews.push(a);
  }

  // Aggregate citizen order flow from the tick that is closing becomes bounded, decaying impact.
  for (const [ticker, flow] of Object.entries(load.pressure ?? {})) {
    if (flow && COMPANY_BY_TICKER[ticker]) applyOrderPressure(market, config, ticker, flow > 0 ? 'buy' : 'sell', Math.abs(Number(flow)));
  }

  let due = Math.floor((nowMs - market.lastTickAt) / config.tickMs);
  if (due > config.maxCatchUpTicks) {
    market.lastTickAt += (due - config.maxCatchUpTicks) * config.tickMs; // the market "sleeps" beyond the cap
    due = config.maxCatchUpTicks;
  }
  const n = Math.max(0, Math.min(due, MAX_TICKS_PER_RUN));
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
    for (const c of COMPANIES) {
      const cm = market.companies[c.ticker];
      ticks.push([c.ticker, out.tick, at, cm.price]);
      const last = cm.candles[cm.candles.length - 1];
      touched.set(`${c.ticker}:${last.tick}`, candleRow(c.ticker, last));
    }
    if (out.tick % config.candleTicks === 0) sampleEquity = true;
  }
  if (!rollover && ticks.length === 0 && nowMs >= season.endMs) rollover = seasonFor(season.endMs, config);
  if (ticks.length === 0 && !rollover) return null;

  return {
    fromTick, toTick: market.tick, lastTickAt: market.lastTickAt,
    market: trimMarket(market), earnings: earningsFor(seed, config, market), quotes: quotesFor(market),
    ticks, candles: [...touched.values()], news: news.slice(-150), dividends, sampleEquity, rollover,
  };
}
