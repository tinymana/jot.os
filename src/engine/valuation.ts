import { CATALOG_BY_ID } from './catalog';
import { balanceOf, cashAccount } from './ledger';
import type { Minor } from './money';
import { resaleValue } from './store';
import type { GameState, MarketState, Rival } from './types';

export interface NetWorth {
  cash: Minor;
  securities: Minor;
  possessions: Minor;
  liabilities: Minor;
  total: Minor;
}

/**
 * Net worth = cash + Σ(shares × mid price) + Σ(possession liquidation value) − liabilities.
 * Fame is never counted as money. Securities are marked at the current mid price.
 */
export function playerNetWorth(state: GameState): NetWorth {
  const p = state.player;
  if (!p) return { cash: 0, securities: 0, possessions: 0, liabilities: 0, total: 0 };
  const cash = balanceOf(state.ledger, cashAccount(p.id));
  let securities = 0;
  for (const pos of Object.values(p.positions)) securities += pos.qty * state.market.companies[pos.ticker].price;
  let possessions = 0;
  for (const inv of p.inventory) possessions += resaleValue(inv);
  const liabilities = p.debt ?? 0;
  return { cash, securities, possessions, liabilities, total: cash + securities + possessions - liabilities };
}

export function rivalNetWorth(rival: Rival, market: MarketState): Minor {
  let v = rival.cash;
  for (const h of rival.holdings) v += h.qty * market.companies[h.ticker].price;
  for (const id of rival.items) {
    const it = CATALOG_BY_ID[id];
    if (it) v += Math.round((it.price * it.resaleBps) / 10_000);
  }
  return v;
}
