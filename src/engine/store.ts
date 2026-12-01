import { STORES, storeOf, CATALOG_BY_ID } from './catalog';
import { nextId, rememberResult } from './ids';
import { balanceOf, cashAccount, postTx, SYS } from './ledger';
import { applyBps, type Minor } from './money';
import type { GameState, InventoryItem } from './types';

export type StoreError = 'no_citizen' | 'unknown_item' | 'insufficient_funds' | 'limit_reached' | 'not_owned' | 'rate_limited';

export const STORE_ERROR_TEXT: Record<StoreError, string> = {
  no_citizen: 'You need a Citizen ID to shop.',
  unknown_item: 'That item is no longer available.',
  insufficient_funds: 'Not enough cash. Sell something or make a better trade.',
  limit_reached: 'You already own the maximum number of these this season.',
  not_owned: 'You don\'t own that item.',
  rate_limited: 'Easy there — too many purchases in a minute. Try again shortly.',
};

export type StoreResult<T> = { ok: true; value: T } | { ok: false; error: StoreError };

export function ownedCount(state: GameState, itemId: string): number {
  return state.player?.inventory.filter((i) => i.itemId === itemId).length ?? 0;
}

/** Fame granted by the next copy: full for the first, then × duplicateFameFactor per copy already owned. */
export function fameForNextCopy(state: GameState, itemId: string): number {
  const item = CATALOG_BY_ID[itemId];
  if (!item) return 0;
  return Math.floor(item.fame * Math.pow(state.config.duplicateFameFactor, ownedCount(state, itemId)));
}

export function resaleValue(inv: InventoryItem): Minor {
  const item = CATALOG_BY_ID[inv.itemId];
  return item ? applyBps(inv.pricePaid, item.resaleBps) : 0;
}

export function buyItem(state: GameState, itemId: string, key: string, now: number): StoreResult<InventoryItem> {
  const replay = state.idempotency[key];
  if (replay) return replay.result as StoreResult<InventoryItem>;
  const p = state.player;
  if (!p) return { ok: false, error: 'no_citizen' };
  const item = CATALOG_BY_ID[itemId];
  if (!item || item.auctionOnly) return { ok: false, error: 'unknown_item' };
  if (ownedCount(state, itemId) >= item.maxPerPlayer) return { ok: false, error: 'limit_reached' };
  const acct = cashAccount(p.id);
  if (balanceOf(state.ledger, acct) < item.price) return { ok: false, error: 'insufficient_funds' };

  const instanceId = nextId(state, 'inv');
  const fame = fameForNextCopy(state, itemId);
  postTx(state.ledger, {
    at: now, tick: state.market.tick, kind: 'purchase', ref: instanceId, memo: `${STORES[storeOf(item.category)].name}: ${item.name}`,
    entries: [{ account: acct, amount: -item.price }, { account: SYS.jotazon, amount: item.price }],
  });
  const inv: InventoryItem = {
    instanceId, itemId, purchasedTick: state.market.tick, purchasedAt: now,
    pricePaid: item.price, fameGranted: fame, equipped: false,
  };
  p.inventory.push(inv);
  p.fame += fame;
  p.fameEvents.unshift({ at: now, delta: fame, reason: `Bought ${item.name}` });
  // auto-equip into an empty slot
  if (item.slot && !p.inventory.some((i) => i.equipped && CATALOG_BY_ID[i.itemId]?.slot === item.slot)) inv.equipped = true;
  const result: StoreResult<InventoryItem> = { ok: true, value: inv };
  rememberResult(state, key, now, result);
  return result;
}

/** Resell to Jotazon at the published resale rate. Fame granted by that copy is removed. */
export function sellItem(state: GameState, instanceId: string, key: string, now: number): StoreResult<Minor> {
  const replay = state.idempotency[key];
  if (replay) return replay.result as StoreResult<Minor>;
  const p = state.player;
  if (!p) return { ok: false, error: 'no_citizen' };
  const idx = p.inventory.findIndex((i) => i.instanceId === instanceId);
  if (idx < 0) return { ok: false, error: 'not_owned' };
  const inv = p.inventory[idx];
  const item = CATALOG_BY_ID[inv.itemId];
  const value = resaleValue(inv);
  postTx(state.ledger, {
    at: now, tick: state.market.tick, kind: 'resale', ref: instanceId, memo: `Resold ${item?.name ?? inv.itemId}`,
    entries: [{ account: SYS.jotazon, amount: -value }, { account: cashAccount(p.id), amount: value }],
  });
  p.inventory.splice(idx, 1);
  p.fame -= inv.fameGranted;
  p.fameEvents.unshift({ at: now, delta: -inv.fameGranted, reason: `Sold ${item?.name ?? inv.itemId}` });
  const result: StoreResult<Minor> = { ok: true, value };
  rememberResult(state, key, now, result);
  return result;
}

/** Equip is purely cosmetic: one item per slot. */
export function toggleEquip(state: GameState, instanceId: string): boolean {
  const p = state.player;
  const inv = p?.inventory.find((i) => i.instanceId === instanceId);
  if (!p || !inv) return false;
  const slot = CATALOG_BY_ID[inv.itemId]?.slot;
  if (!slot) return false;
  if (inv.equipped) { inv.equipped = false; return true; }
  for (const other of p.inventory) if (CATALOG_BY_ID[other.itemId]?.slot === slot) other.equipped = false;
  inv.equipped = true;
  return true;
}
