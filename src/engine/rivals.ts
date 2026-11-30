import { CATALOG } from './catalog';
import { COMPANIES } from './companies';
import type { EconomyConfig } from './config';
import { pickIndex, STREAM, strKey } from './rng';
import { changeOver } from './market';
import type { MarketState, Rival } from './types';
import { rivalNetWorth } from './valuation';

/**
 * DEMO RIVALS — simulated citizens so the local Rich List has a field to compete against.
 * They are clearly labelled in the UI, never move the market, and pay a flat 0.3% to rebalance.
 * They double as reference strategies for balance testing.
 */
const RIVAL_DEFS: Omit<Rival, 'cash' | 'holdings' | 'items' | 'fame' | 'startValue'>[] = [
  { id: 'rv_eddie', name: 'Steady Eddie Penworth', strategy: 'buy_hold', blurb: 'Buys a bit of everything and goes fishing.', avatar: { glyph: 'anchor', color: '#3b6ea8' } },
  { id: 'rv_duchess', name: 'The Dividend Duchess', strategy: 'dividend', blurb: 'Only owns companies that pay her to.', avatar: { glyph: 'crown', color: '#b8892a' } },
  { id: 'rv_max', name: 'Momentum Max', strategy: 'momentum', blurb: 'Chases yesterday\'s winners every morning.', avatar: { glyph: 'rocket', color: '#c0392b' } },
  { id: 'rv_yolanda', name: 'YOLO Yolanda', strategy: 'yolo', blurb: 'All in. Every round. On one stock.', avatar: { glyph: 'bolt', color: '#8e44ad' } },
  { id: 'rv_carl', name: 'Cautious Carl', strategy: 'cautious', blurb: 'Half cash, half biscuits and banks.', avatar: { glyph: 'leaf', color: '#27ae60' } },
  { id: 'rv_baroness', name: 'Baroness Bling', strategy: 'bling', blurb: 'Fame first, returns second.', avatar: { glyph: 'diamond', color: '#d35400' } },
];

const REBALANCE_COST = 0.003;

function allocate(rival: Rival, market: MarketState, weights: Record<string, number>, budget: number) {
  const totalW = Object.values(weights).reduce((a, b) => a + b, 0);
  rival.holdings = [];
  let spent = 0;
  for (const [ticker, w] of Object.entries(weights)) {
    const amt = (budget * w) / totalW;
    const px = market.companies[ticker].price * (1 + REBALANCE_COST);
    const qty = Math.floor(amt / px);
    if (qty > 0) { rival.holdings.push({ ticker, qty }); spent += Math.ceil(qty * px); }
  }
  rival.cash -= spent;
}

function equal(tickers: string[]) { return Object.fromEntries(tickers.map((t) => [t, 1])); }

function momentumPicks(market: MarketState, lookback: number) {
  return COMPANIES.map((c) => ({ t: c.ticker, ch: changeOver(market, c.ticker, lookback) }))
    .sort((a, b) => b.ch - a.ch).slice(0, 3).map((x) => x.t);
}

export function createRivals(seed: number, seasonId: string, market: MarketState, config: EconomyConfig): Rival[] {
  const sk = strKey(seasonId);
  return RIVAL_DEFS.map((d) => {
    const r: Rival = { ...d, cash: config.startingCash, holdings: [], items: [], fame: 0, startValue: config.startingCash };
    const budget = r.cash;
    switch (r.strategy) {
      case 'buy_hold': allocate(r, market, equal(COMPANIES.map((c) => c.ticker)), budget); break;
      case 'dividend': allocate(r, market, equal([...COMPANIES].sort((a, b) => b.dividendPerDay - a.dividendPerDay).slice(0, 5).map((c) => c.ticker)), budget); break;
      case 'momentum': allocate(r, market, equal(momentumPicks(market, config.rawHistory)), budget); break;
      case 'yolo': allocate(r, market, { [COMPANIES[pickIndex(seed, COMPANIES.length, STREAM.rivals, sk)].ticker]: 1 }, budget); break;
      case 'cautious': allocate(r, market, equal(['GLDF', 'CRUM', 'TRIN']), budget * 0.5); break;
      case 'bling': {
        const wish = ['itm_chain', 'itm_watch_gold', 'itm_coupe', 'itm_painting', 'itm_suit'];
        for (const id of wish) {
          const it = CATALOG.find((c) => c.id === id)!;
          if (r.cash - it.price > budget * 0.6) { r.cash -= it.price; r.items.push(id); r.fame += it.fame; }
        }
        allocate(r, market, equal(COMPANIES.map((c) => c.ticker)), r.cash);
        break;
      }
    }
    return r;
  });
}

/** Called once per market day: momentum rival rotates into recent winners. */
export function rebalanceRivals(rivals: Rival[], market: MarketState, config: EconomyConfig) {
  for (const r of rivals) {
    if (r.strategy !== 'momentum') continue;
    const value = rivalNetWorth(r, market);
    r.cash = value;
    allocate(r, market, equal(momentumPicks(market, Math.min(config.rawHistory, config.ticksPerDay))), value);
  }
}
