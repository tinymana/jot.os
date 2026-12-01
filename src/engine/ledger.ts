import { assertMinor, type Minor } from './money';
import type { LedgerEntry, LedgerKind, LedgerState, LedgerTx } from './types';

/**
 * Double-entry ledger. Every transaction's entries sum to exactly zero.
 * System accounts (sys:*) are the explicit sources/sinks of money; citizen cash
 * accounts (cash:*) may never go negative. Money creation/destruction is therefore
 * always visible as a movement against a named system account.
 */
export const SYS = {
  /** Issues starting grants (money creation). */
  treasury: 'sys:treasury',
  /** Simulated liquidity provider / counterparty for all trades. */
  market: 'sys:market',
  /** Collects trading fees (money destruction). */
  fees: 'sys:fees',
  /** Pays dividends on behalf of listed companies (money creation). */
  issuers: 'sys:issuers',
  /** Jotazon merchant account: receives purchases, pays resale. */
  jotazon: 'sys:jotazon',
  /** Pays rent on owned property (money creation, bounded below the resale haircut). */
  tenants: 'sys:tenants',
  /** Bank of Jottonia: lends and receives repayments (debt is tracked on the citizen as a liability). */
  bank: 'sys:bank',
  /** Absorbs leftover cash at season close (money destruction). */
  seasonClose: 'sys:season_close',
} as const;

export const cashAccount = (playerId: string) => `cash:${playerId}`;

export function createLedger(): LedgerState {
  return { seq: 0, txs: [], balances: {} };
}

export class LedgerError extends Error {}

export function balanceOf(ledger: LedgerState, account: string): Minor {
  return ledger.balances[account] ?? 0;
}

export function postTx(
  ledger: LedgerState,
  tx: { at: number; tick: number; kind: LedgerKind; memo: string; entries: LedgerEntry[]; ref?: string },
): LedgerTx {
  if (tx.entries.length < 2) throw new LedgerError('a transaction needs at least two entries');
  let sum = 0;
  for (const e of tx.entries) {
    assertMinor(e.amount, `entry ${e.account}`);
    sum += e.amount;
  }
  if (sum !== 0) throw new LedgerError(`unbalanced transaction (${sum})`);
  // overdraft check for citizen accounts, aggregated per account
  const deltas: Record<string, number> = {};
  for (const e of tx.entries) deltas[e.account] = (deltas[e.account] ?? 0) + e.amount;
  for (const [acct, d] of Object.entries(deltas)) {
    if (acct.startsWith('cash:') && balanceOf(ledger, acct) + d < 0) {
      throw new LedgerError('insufficient funds');
    }
  }
  for (const [acct, d] of Object.entries(deltas)) ledger.balances[acct] = balanceOf(ledger, acct) + d;
  const posted: LedgerTx = { id: `tx_${ledger.seq + 1}`, seq: ++ledger.seq, ...tx, entries: tx.entries.filter((e) => e.amount !== 0) };
  ledger.txs.push(posted);
  return posted;
}

export interface Reconciliation { ok: boolean; problems: string[]; total: Minor }

/** Rebuild balances from the journal and compare with the cached balances. */
export function reconcile(ledger: LedgerState): Reconciliation {
  const problems: string[] = [];
  const rebuilt: Record<string, number> = {};
  for (const tx of ledger.txs) {
    let s = 0;
    for (const e of tx.entries) { rebuilt[e.account] = (rebuilt[e.account] ?? 0) + e.amount; s += e.amount; }
    if (s !== 0) problems.push(`${tx.id} unbalanced by ${s}`);
  }
  const accounts = new Set([...Object.keys(rebuilt), ...Object.keys(ledger.balances)]);
  let total = 0;
  for (const a of accounts) {
    const r = rebuilt[a] ?? 0;
    total += r;
    if (r !== (ledger.balances[a] ?? 0)) problems.push(`${a}: cached ${ledger.balances[a]} != journal ${r}`);
    if (a.startsWith('cash:') && r < 0) problems.push(`${a} is negative`);
  }
  if (total !== 0) problems.push(`ledger does not net to zero (${total})`);
  return { ok: problems.length === 0, problems, total };
}
