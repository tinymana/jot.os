import { COMPANIES } from '../engine/companies';
import { DEFAULT_CONFIG, type EconomyConfig } from '../engine/config';
import { changeOver, createMarket, stepMarket } from '../engine/market';
import type { MarketState } from '../engine/types';

/**
 * Balance harness: runs reference strategies over independent simulated seasons.
 * Uses the real market engine; trading costs are approximated by a flat round-trip cost.
 */
export type StrategyId = 'cash' | 'equal_hold' | 'single_stock' | 'momentum_daily' | 'dividend_hold' | 'contrarian_daily';
export const STRATEGIES: StrategyId[] = ['cash', 'equal_hold', 'single_stock', 'momentum_daily', 'dividend_hold', 'contrarian_daily'];

const COST = 0.003;

interface Book { cash: number; qty: Record<string, number> }
const value = (b: Book, m: MarketState) => b.cash + Object.entries(b.qty).reduce((s, [t, q]) => s + q * m.companies[t].price, 0);

function rebalance(b: Book, m: MarketState, tickers: string[]) {
  const v = value(b, m);
  b.cash = v; b.qty = {};
  const each = v / tickers.length;
  for (const t of tickers) {
    const q = Math.floor(each / (m.companies[t].price * (1 + COST)));
    b.qty[t] = q;
    b.cash -= q * m.companies[t].price * (1 + COST);
  }
}

export interface SeasonResult { seed: number; returns: Record<StrategyId, number> }

export function simulateSeason(seed: number, cfg: EconomyConfig = DEFAULT_CONFIG): SeasonResult {
  const m = createMarket(0);
  const warm = cfg.ticksPerDay;
  for (let i = 1; i <= warm; i++) stepMarket(m, seed, cfg, i);
  const start = 1_000_000;
  const books: Record<StrategyId, Book> = Object.fromEntries(STRATEGIES.map((s) => [s, { cash: start, qty: {} }])) as never;
  const all = COMPANIES.map((c) => c.ticker);
  const divs = [...COMPANIES].sort((a, b) => b.dividendPerDay - a.dividendPerDay).slice(0, 5).map((c) => c.ticker);
  const one = all[seed % all.length];
  const ranked = () => all.map((t) => ({ t, ch: changeOver(m, t, cfg.rawHistory) })).sort((a, b) => b.ch - a.ch);
  rebalance(books.equal_hold, m, all);
  rebalance(books.single_stock, m, [one]);
  rebalance(books.dividend_hold, m, divs);
  rebalance(books.momentum_daily, m, ranked().slice(0, 3).map((x) => x.t));
  rebalance(books.contrarian_daily, m, ranked().slice(-3).map((x) => x.t));
  const seasonTicks = cfg.ticksPerDay * 7;
  for (let i = 1; i <= seasonTicks; i++) {
    const out = stepMarket(m, seed, cfg, warm + i);
    for (const d of out.dividends) for (const b of Object.values(books)) if (b.qty[d.ticker]) b.cash += b.qty[d.ticker] * d.perShare;
    if (out.dayRolled) {
      rebalance(books.momentum_daily, m, ranked().slice(0, 3).map((x) => x.t));
      rebalance(books.contrarian_daily, m, ranked().slice(-3).map((x) => x.t));
    }
  }
  const returns = Object.fromEntries(STRATEGIES.map((s) => [s, value(books[s], m) / start - 1])) as Record<StrategyId, number>;
  return { seed, returns };
}

export interface StrategyStats { mean: number; median: number; p5: number; p95: number; winRate: number; bestCount: number }

export function summarize(results: SeasonResult[]): Record<StrategyId, StrategyStats> {
  const out = {} as Record<StrategyId, StrategyStats>;
  const bestCounts: Record<string, number> = {};
  for (const r of results) {
    const best = STRATEGIES.reduce((a, b) => (r.returns[b] > r.returns[a] ? b : a));
    bestCounts[best] = (bestCounts[best] ?? 0) + 1;
  }
  for (const s of STRATEGIES) {
    const xs = results.map((r) => r.returns[s]).sort((a, b) => a - b);
    const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
    out[s] = {
      mean: xs.reduce((a, b) => a + b, 0) / xs.length,
      median: q(0.5), p5: q(0.05), p95: q(0.95),
      winRate: xs.filter((x) => x > 0).length / xs.length,
      bestCount: bestCounts[s] ?? 0,
    };
  }
  return out;
}
