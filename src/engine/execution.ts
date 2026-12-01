import { COMPANY_BY_TICKER } from './companies';
import { nextId, rememberResult } from './ids';
import { balanceOf, cashAccount, postTx, SYS } from './ledger';
import { applyOrderPressure, getQuote, type Quote } from './market';
import { applyBps, mulQty, type Minor } from './money';
import type { Execution, GameState } from './types';

export type Side = 'buy' | 'sell';

export interface OrderRequest {
  ticker: string;
  side: Side;
  qty: number;
  /** Client-generated key; replays return the original result and never double-execute. */
  idempotencyKey: string;
  /** The market tick the citizen previewed. If the market moved, the order is rejected as stale. */
  expectedTick: number;
}

export type OrderError =
  | 'no_citizen' | 'unknown_ticker' | 'invalid_quantity' | 'halted' | 'stale_quote'
  | 'insufficient_funds' | 'insufficient_shares' | 'too_large' | 'proceeds_below_fee' | 'rate_limited';

export const ORDER_ERROR_TEXT: Record<OrderError, string> = {
  no_citizen: 'You need a Citizen ID to trade.',
  unknown_ticker: 'That company is not listed on the Jottonia Exchange.',
  invalid_quantity: 'Enter a whole number of shares (at least 1).',
  halted: 'Trading is halted for this stock. Try again shortly.',
  stale_quote: 'The price moved. Review the updated quote and confirm again.',
  insufficient_funds: 'Not enough buying power for this order.',
  insufficient_shares: 'You don\'t own that many shares.',
  too_large: 'Order exceeds the liquidity limit for this stock. Try a smaller size.',
  proceeds_below_fee: 'Sale proceeds would not cover the trading fee.',
  rate_limited: 'Slow down, tycoon — too many orders in a minute. Try again shortly.',
};

export interface OrderPreview {
  quote: Quote;
  side: Side;
  qty: number;
  /** Estimated execution price per share including slippage. */
  price: Minor;
  gross: Minor;
  fee: Minor;
  /** Cash delta (negative for buys). */
  net: Minor;
  slippageBps: number;
  maxAffordable: number;
  errors: OrderError[];
}

export function previewOrder(state: GameState, req: Pick<OrderRequest, 'ticker' | 'side' | 'qty'>): OrderPreview | null {
  const def = COMPANY_BY_TICKER[req.ticker];
  if (!def) return null;
  const cfg = state.config;
  const quote = getQuote(state.market, req.ticker);
  const errors: OrderError[] = [];
  const qty = req.qty;
  if (!state.player) errors.push('no_citizen');
  const validQty = Number.isSafeInteger(qty) && qty >= 1 && qty <= cfg.maxSharesPerOrder;
  if (!validQty) errors.push('invalid_quantity');
  const q = validQty ? qty : 0;

  const notionalMid = quote.mid * q;
  const depthFraction = notionalMid / def.liquidityDepth;
  const slippageBps = Math.round(cfg.slippageBpsPerDepth * depthFraction * 100) / 100;
  const base = req.side === 'buy' ? quote.ask : quote.bid;
  const price = req.side === 'buy'
    ? Math.ceil(base * (1 + slippageBps / 10_000))
    : Math.max(1, Math.floor(base * (1 - slippageBps / 10_000)));
  const gross = mulQty(price, q);
  const fee = q > 0 ? Math.max(cfg.minFee, applyBps(gross, cfg.feeBps)) : 0;
  const net = req.side === 'buy' ? -(gross + fee) : gross - fee;

  if (quote.halted) errors.push('halted');
  if (depthFraction > cfg.maxOrderDepthFraction) errors.push('too_large');
  const cash = state.player ? balanceOf(state.ledger, cashAccount(state.player.id)) : 0;
  if (req.side === 'buy' && q > 0 && cash + net < 0) errors.push('insufficient_funds');
  if (req.side === 'sell') {
    const held = state.player?.positions[req.ticker]?.qty ?? 0;
    if (q > held) errors.push('insufficient_shares');
    if (q > 0 && net <= 0) errors.push('proceeds_below_fee');
  }

  // rough max affordable for the "Max" button (iterate down for slippage/fee)
  let maxAffordable = 0;
  if (req.side === 'buy') {
    let guess = Math.floor(cash / (quote.ask * (1 + cfg.feeBps / 10_000)));
    const depthCap = Math.floor((cfg.maxOrderDepthFraction * def.liquidityDepth) / quote.mid);
    guess = Math.min(guess, depthCap, cfg.maxSharesPerOrder);
    while (guess > 0) {
      const sl = cfg.slippageBpsPerDepth * ((quote.mid * guess) / def.liquidityDepth);
      const p = Math.ceil(quote.ask * (1 + Math.round(sl * 100) / 100 / 10_000));
      const g = p * guess;
      if (g + Math.max(cfg.minFee, applyBps(g, cfg.feeBps)) <= cash) break;
      guess = Math.max(0, Math.floor(guess * 0.995) - 1);
    }
    maxAffordable = guess;
  } else {
    maxAffordable = state.player?.positions[req.ticker]?.qty ?? 0;
  }

  return { quote, side: req.side, qty: q, price, gross, fee, net, slippageBps, maxAffordable, errors };
}

export type OrderResult =
  | { ok: true; execution: Execution }
  | { ok: false; error: OrderError };

/** Server-authoritative market order: validates, executes against the simulated LP, posts to the ledger atomically. */
export function placeMarketOrder(state: GameState, req: OrderRequest, now: number): OrderResult {
  const replay = state.idempotency[req.idempotencyKey];
  if (replay) return replay.result as OrderResult;

  const fail = (error: OrderError): OrderResult => ({ ok: false, error });
  const player = state.player;
  if (!player) return fail('no_citizen');
  if (!COMPANY_BY_TICKER[req.ticker] || !state.market.companies[req.ticker]) return fail('unknown_ticker');
  if (req.expectedTick !== state.market.tick) return fail('stale_quote');

  const pv = previewOrder(state, req)!;
  if (pv.errors.length) return fail(pv.errors[0]);

  const acct = cashAccount(player.id);
  const id = nextId(state, 'ex');
  let realizedPnl: Minor | undefined;
  // ---- atomic section: ledger + position + execution
  if (req.side === 'buy') {
    postTx(state.ledger, {
      at: now, tick: state.market.tick, kind: 'trade_buy', ref: id,
      memo: `Bought ${pv.qty} ${req.ticker} @ ${pv.price}`,
      entries: [
        { account: acct, amount: pv.net },
        { account: SYS.market, amount: pv.gross },
        { account: SYS.fees, amount: pv.fee },
      ],
    });
    const pos = player.positions[req.ticker] ?? { ticker: req.ticker, qty: 0, costBasis: 0 };
    pos.qty += pv.qty;
    pos.costBasis += pv.gross + pv.fee;
    player.positions[req.ticker] = pos;
  } else {
    const pos = player.positions[req.ticker];
    postTx(state.ledger, {
      at: now, tick: state.market.tick, kind: 'trade_sell', ref: id,
      memo: `Sold ${pv.qty} ${req.ticker} @ ${pv.price}`,
      entries: [
        { account: SYS.market, amount: -pv.gross },
        { account: acct, amount: pv.net },
        { account: SYS.fees, amount: pv.fee },
      ],
    });
    const basisOut = Math.round((pos.costBasis * pv.qty) / pos.qty);
    realizedPnl = pv.net - basisOut;
    pos.qty -= pv.qty;
    pos.costBasis -= basisOut;
    if (pos.qty === 0) delete player.positions[req.ticker];
  }
  applyOrderPressure(state.market, state.config, req.ticker, req.side, pv.quote.mid * pv.qty);
  state.market.companies[req.ticker].dayVolume += pv.qty;

  const execution: Execution = {
    id, tick: state.market.tick, at: now, ticker: req.ticker, side: req.side, qty: pv.qty,
    price: pv.price, gross: pv.gross, fee: pv.fee, net: pv.net, realizedPnl,
  };
  player.executions.unshift(execution);
  if (player.executions.length > 500) player.executions.length = 500;
  player.tradesCount += 1;
  const result: OrderResult = { ok: true, execution };
  rememberResult(state, req.idempotencyKey, now, result);
  return result;
}
