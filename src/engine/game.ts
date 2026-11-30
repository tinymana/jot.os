import { ACHIEVEMENT_BY_ID } from './achievements';
import { CATALOG_BY_ID } from './catalog';
import { COMPANY_BY_TICKER } from './companies';
import { DEFAULT_CONFIG, type EconomyConfig } from './config';
import { placeMarketOrder, type OrderRequest, type OrderResult } from './execution';
import { nextId } from './ids';
import { balanceOf, cashAccount, createLedger, postTx, SYS } from './ledger';
import { createMarket, ensureCompanies, stepMarket } from './market';
import { formatPenn, type Minor } from './money';
import { articleFor } from './news';
import { createRivals, rebalanceRivals } from './rivals';
import { seasonFor } from './season';
import { buyItem, sellItem, type StoreResult } from './store';
import type { AppNotification, ArchivedSeason, Avatar, Award, AwardId, GameState, InventoryItem, LeaderRow, NewsArticle, Player, PlayerSettings } from './types';
export type { LeaderRow } from './types';
import { playerNetWorth, rivalNetWorth } from './valuation';

export const NEWS_CAP = 250;
export const NOTIFICATION_CAP = 100;
export const DEFAULT_SETTINGS: PlayerSettings = {
  wallpaper: 'gold-coast', textScale: 1, reducedMotion: 'system',
  notifyFills: true, notifyNews: true, notifyDividends: true, banners: true, quietHours: false, notifySeason: true, notifyBrief: true,
};

export interface CreateOptions { config?: Partial<EconomyConfig>; warmupTicks?: number }

/** Create a fresh world. The market is warmed up by running the real simulation, not by fabricating history. */
export function createGame(seed: number, now: number, opts: CreateOptions = {}): GameState {
  const config: EconomyConfig = { ...DEFAULT_CONFIG, ...opts.config };
  // 2.5 market days: enough history for charts, and new citizens never land exactly on a day boundary (all 0.00%).
  const warmup = opts.warmupTicks ?? Math.floor(config.ticksPerDay * 2.5);
  const start = now - warmup * config.tickMs;
  const state: GameState = {
    schema: 1, seed, createdAt: now, config,
    market: createMarket(start),
    news: [],
    season: seasonFor(now, config),
    player: null,
    ledger: createLedger(),
    rivals: [],
    archive: [],
    notifications: [],
    idempotency: {},
    idSeq: 0,
  };
  for (let i = 1; i <= warmup; i++) runTick(state, start + i * config.tickMs, { quiet: true });
  state.rivals = createRivals(seed, state.season.id, state.market, config);
  return state;
}

export interface AdvanceReport { ticks: number; skippedTicks: number; rollovers: number; newArticles: number }

/** Bring the world up to `now`: runs every due tick (offline catch-up) and any season rollovers. */
export function advance(state: GameState, now: number): AdvanceReport {
  const cfg = state.config;
  const report: AdvanceReport = { ticks: 0, skippedTicks: 0, rollovers: 0, newArticles: 0 };
  // New listings since this world was created (e.g. a save from before an update) IPO now.
  for (const e of ensureCompanies(state.market)) {
    const art = articleFor(e, state.seed, state.market, state.config);
    if (art) state.news.unshift(art);
  }
  let due = Math.floor((now - state.market.lastTickAt) / cfg.tickMs);
  if (due > cfg.maxCatchUpTicks) {
    // Beyond the catch-up cap the market "sleeps": we jump forward rather than compute unbounded ticks.
    report.skippedTicks = due - cfg.maxCatchUpTicks;
    state.market.lastTickAt += report.skippedTicks * cfg.tickMs;
    due = cfg.maxCatchUpTicks;
  }
  const newsBefore = state.news.length ? state.news[0].id : null;
  for (let i = 0; i < due; i++) {
    const at = state.market.lastTickAt + cfg.tickMs;
    while (at >= state.season.endMs) { rolloverSeason(state, state.season.endMs); report.rollovers++; }
    runTick(state, at);
    report.ticks++;
  }
  while (now >= state.season.endMs) { rolloverSeason(state, state.season.endMs); report.rollovers++; }
  if (newsBefore !== null) {
    const idx = state.news.findIndex((a) => a.id === newsBefore);
    report.newArticles = idx < 0 ? state.news.length : idx;
  } else report.newArticles = state.news.length;
  return report;
}

function runTick(state: GameState, at: number, opts: { quiet?: boolean } = {}) {
  const out = stepMarket(state.market, state.seed, state.config, at);
  const p = state.player;
  for (const e of out.events) {
    const art = articleFor(e, state.seed, state.market, state.config);
    if (!art) continue;
    state.news.unshift(art);
    if (!opts.quiet && p && art.eventKind === 'daily_brief' && p.settings.notifyBrief !== false) {
      notify(state, { at, kind: 'news', title: 'Daily Market Brief', body: art.headline, link: `/app/times/article/${art.id}` });
    }
    if (!opts.quiet && p && art.major && p.settings.notifyNews) {
      const relevant = art.tickers.filter((t) => p.positions[t] || p.watchlist.includes(t));
      if (relevant.length || art.section === 'economy') {
        notify(state, { at, kind: 'news', title: art.label === 'rumor' ? 'Rumor on Penn Street' : 'Jottonia Times', body: art.headline, link: `/app/times/article/${art.id}` });
      }
    }
  }
  if (state.news.length > NEWS_CAP) state.news.length = NEWS_CAP;

  if (p) {
    let total = 0;
    const parts: string[] = [];
    for (const d of out.dividends) {
      const pos = p.positions[d.ticker];
      if (!pos || pos.qty <= 0) continue;
      const amount = pos.qty * d.perShare;
      postTx(state.ledger, {
        at, tick: out.tick, kind: 'dividend', memo: `Dividend ${d.ticker}: ${pos.qty} × ${formatPenn(d.perShare)}`,
        entries: [{ account: SYS.issuers, amount: -amount }, { account: cashAccount(p.id), amount }],
      });
      total += amount;
      parts.push(d.ticker);
    }
    if (total > 0) {
      p.dividendsReceived += total;
      unlock(state, 'dividend', at);
      if (p.settings.notifyDividends) notify(state, { at, kind: 'dividend', title: 'Dividends received', body: `${formatPenn(total)} from ${parts.join(', ')}`, link: '/app/bank' });
    }
    if (out.tick % state.config.candleTicks === 0) sampleEquity(state, at);
    checkPriceAlerts(state, at);
    seasonReminder(state, at);
  }
  if (out.dayRolled) rebalanceRivals(state.rivals, state.market, state.config);
}

export const MAX_PRICE_ALERTS = 10;
export const SEASON_REMINDER_MS = 24 * 3600_000;

/** One-shot watchlist alerts: notify and remove when the mid price crosses the threshold. */
export function checkPriceAlerts(state: GameState, at: number) {
  const p = state.player;
  if (!p?.priceAlerts?.length) return;
  const keep: typeof p.priceAlerts = [];
  for (const a of p.priceAlerts) {
    const px = state.market.companies[a.ticker]?.price;
    const hit = px !== undefined && (a.op === 'above' ? px >= a.price : px <= a.price);
    if (!hit) { keep.push(a); continue; }
    notify(state, {
      at, kind: 'alert', title: `Price alert: ${a.ticker} ${a.op === 'above' ? '≥' : '≤'} ${formatPenn(a.price)}`,
      body: `${a.ticker} is now ${formatPenn(px)}.`, link: `/app/robinu/stock/${a.ticker}`,
    });
  }
  p.priceAlerts = keep;
}

export function addPriceAlert(state: GameState, ticker: string, op: 'above' | 'below', price: Minor, now: number): { ok: boolean; error?: string } {
  const p = state.player;
  if (!p) return { ok: false, error: 'no_citizen' };
  if (!state.market.companies[ticker]) return { ok: false, error: 'unknown_ticker' };
  if (!Number.isSafeInteger(price) || price <= 0) return { ok: false, error: 'invalid_price' };
  p.priceAlerts ??= [];
  if (p.priceAlerts.length >= MAX_PRICE_ALERTS) return { ok: false, error: 'too_many' };
  p.priceAlerts.push({ id: nextId(state, 'al'), ticker, op, price, createdAt: now });
  return { ok: true };
}

export function removePriceAlert(state: GameState, id: string) {
  const p = state.player;
  if (p?.priceAlerts) p.priceAlerts = p.priceAlerts.filter((a) => a.id !== id);
}

/** A single, factual heads-up 24 hours before the weekly cutoff (no streaks, no guilt). */
function seasonReminder(state: GameState, at: number) {
  const p = state.player;
  if (!p || p.settings.notifySeason === false) return;
  const left = state.season.endMs - at;
  if (left > SEASON_REMINDER_MS || left <= 0) return;
  p.remindedSeasons ??= [];
  if (p.remindedSeasons.includes(state.season.id)) return;
  p.remindedSeasons = [...p.remindedSeasons.slice(-9), state.season.id];
  notify(state, { at, kind: 'season', title: 'Season ends in 24 hours', body: 'Sunday at midnight (Los Angeles time) the week is archived and everyone starts fresh.', link: '/app/richlist' });
}

function sampleEquity(state: GameState, at: number) {
  const p = state.player;
  if (!p) return;
  const v = playerNetWorth(state).total;
  p.equityHistory.push({ t: at, v });
  if (p.equityHistory.length > 800) p.equityHistory.shift();
  if (v > p.bestNetWorth) p.bestNetWorth = v;
  const ret = v / state.config.startingCash - 1;
  if (ret > p.bestReturn) p.bestReturn = ret;
  if (ret >= 0.1) unlock(state, 'up10', at);
}

export function notify(state: GameState, n: Omit<AppNotification, 'id' | 'read'>) {
  state.notifications.unshift({ ...n, id: nextId(state, 'nt'), read: false });
  if (state.notifications.length > NOTIFICATION_CAP) state.notifications.length = NOTIFICATION_CAP;
}

export function unlock(state: GameState, id: string, at: number) {
  const p = state.player;
  const def = ACHIEVEMENT_BY_ID[id];
  if (!p || !def || p.achievements[id]) return;
  p.achievements[id] = at;
  if (def.title && !p.titles.includes(def.title)) p.titles.push(def.title);
  notify(state, { at, kind: 'achievement', title: `Achievement: ${def.name}`, body: def.description, link: '/app/settings' });
}

// ------------------------------------------------------------------ citizen

export function registerCitizen(state: GameState, input: { displayName: string; avatar: Avatar }, now: number): Player {
  const name = sanitizeName(input.displayName);
  if (!name) throw new Error('A display name is required (2–20 characters).');
  const id = nextId(state, 'pl');
  const player: Player = {
    id, citizenNo: `JT-${String(100000 + (state.seed % 900000)).slice(0, 6)}-${state.idSeq}`,
    displayName: name, avatar: input.avatar, joinedAt: now, seasonJoinedAt: now,
    positions: {}, executions: [], inventory: [], fameEvents: [], fame: 0,
    watchlist: ['GLDF', 'PXVT', 'VRMF'], readArticles: [], achievements: {}, titles: ['Citizen'], activeTitle: 'Citizen',
    dividendsReceived: 0, tradesCount: 0, equityHistory: [], tutorial: {}, settings: { ...DEFAULT_SETTINGS },
    bestNetWorth: state.config.startingCash, bestReturn: 0,
  };
  state.player = player;
  grantStartingCash(state, now);
  sampleEquity(state, now);
  unlock(state, 'citizen', now);
  return player;
}

export function sanitizeName(raw: string): string | null {
  const s = raw.normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  return s.length >= 2 && s.length <= 20 ? s : null;
}

function grantStartingCash(state: GameState, at: number) {
  const p = state.player!;
  postTx(state.ledger, {
    at, tick: state.market.tick, kind: 'grant', memo: `Season ${state.season.id} starting grant`,
    entries: [{ account: SYS.treasury, amount: -state.config.startingCash }, { account: cashAccount(p.id), amount: state.config.startingCash }],
  });
}

// ------------------------------------------------------------------ actions

export function placeOrder(state: GameState, req: OrderRequest, now: number): OrderResult {
  const result = placeMarketOrder(state, req, now);
  const p = state.player;
  if (result.ok && p && result.execution.at === now) {
    const ex = result.execution;
    p.tutorial.trade = true;
    unlock(state, 'first_trade', now);
    if (p.settings.notifyFills) {
      notify(state, { at: now, kind: 'fill', title: `Order filled: ${ex.side === 'buy' ? 'Bought' : 'Sold'} ${ex.ticker}`, body: `${ex.qty} × ${formatPenn(ex.price)} · fee ${formatPenn(ex.fee)}`, link: `/app/robinu/stock/${ex.ticker}` });
    }
    sampleEquity(state, now);
  }
  return result;
}

export function purchaseItem(state: GameState, itemId: string, key: string, now: number): StoreResult<InventoryItem> {
  const r = buyItem(state, itemId, key, now);
  const p = state.player;
  if (r.ok && p) {
    unlock(state, 'first_bling', now);
    if (itemId === 'itm_chain') { p.tutorial.buy_chain = true; unlock(state, 'gold_chain', now); }
    if (p.fame >= 100) unlock(state, 'somebody', now);
    sampleEquity(state, now);
  }
  return r;
}

export function resellItem(state: GameState, instanceId: string, key: string, now: number): StoreResult<Minor> {
  const r = sellItem(state, instanceId, key, now);
  if (r.ok) sampleEquity(state, now);
  return r;
}

export function markArticleRead(state: GameState, articleId: string, now: number) {
  const p = state.player;
  if (!p || p.readArticles.includes(articleId)) return;
  p.readArticles.unshift(articleId);
  if (p.readArticles.length > 300) p.readArticles.length = 300;
  p.tutorial.read_news = true;
  if (p.readArticles.length >= 5) unlock(state, 'reader', now);
}

export function toggleWatch(state: GameState, ticker: string) {
  const p = state.player;
  if (!p || !COMPANY_BY_TICKER[ticker]) return;
  p.watchlist = p.watchlist.includes(ticker) ? p.watchlist.filter((t) => t !== ticker) : [...p.watchlist, ticker];
}

// ------------------------------------------------------------------ leaderboard

export function leaderboard(state: GameState): LeaderRow[] {
  const rows: LeaderRow[] = state.rivals.map((r) => {
    const nw = rivalNetWorth(r, state.market);
    return { id: r.id, name: r.name, isPlayer: false, isDemo: true, avatar: r.avatar, netWorth: nw, returnPct: nw / r.startValue - 1, fame: r.fame, blurb: r.blurb };
  });
  const p = state.player;
  if (p) {
    const nw = playerNetWorth(state).total;
    rows.push({ id: p.id, name: p.displayName, isPlayer: true, isDemo: false, avatar: p.avatar, netWorth: nw, returnPct: nw / state.config.startingCash - 1, fame: p.fame, title: p.activeTitle });
  }
  return rows;
}

export function rank(rows: LeaderRow[], by: 'netWorth' | 'returnPct' | 'fame'): LeaderRow[] {
  return [...rows].sort((a, b) => b[by] - a[by] || a.name.localeCompare(b.name));
}

// ------------------------------------------------------------------ seasons

/**
 * Close the current season at `cutoff`: value everything at the last pre-cutoff prices, archive
 * results and possessions, destroy leftover cash explicitly, then start a fresh, equal season.
 * Lifetime achievements, titles and history persist. Idempotent per season id.
 */
export const AWARD_TITLES: Record<AwardId, string> = {
  tycoon: 'Top Tycoon', famous: 'Most Famous', trade: 'Best Trade', spender: 'Biggest Spender', active: 'Busiest Trader',
};

function bestTradeOf(p: Player): { ticker: string; pnl: Minor } | null {
  let best: { ticker: string; pnl: Minor } | null = null;
  for (const e of p.executions) if (e.realizedPnl !== undefined && e.realizedPnl > 0 && (!best || e.realizedPnl > best.pnl)) best = { ticker: e.ticker, pnl: e.realizedPnl };
  return best;
}

function biggestPurchaseOf(p: Player): { itemId: string; name: string; price: Minor } | null {
  const top = [...p.inventory].sort((a, b) => b.pricePaid - a.pricePaid)[0];
  return top ? { itemId: top.itemId, name: CATALOG_BY_ID[top.itemId]?.name ?? top.itemId, price: top.pricePaid } : null;
}

/** The week's honours across everyone in the season (citizen + demo rivals locally), plus a Times story. */
function awardSeason(state: GameState, cutoff: number) {
  const p = state.player!;
  const rows = leaderboard(state);
  const spend = (id: string) => (id === p.id
    ? state.ledger.txs.filter((t) => t.kind === 'purchase').reduce((s, t) => s - (t.entries.find((e) => e.account === cashAccount(p.id))?.amount ?? 0), 0)
    : state.rivals.find((r) => r.id === id)?.items.reduce((s, it) => s + (CATALOG_BY_ID[it]?.price ?? 0), 0) ?? 0);
  const awards: Award[] = [];
  const add = (id: AwardId, row: LeaderRow | undefined, value: number) => {
    if (row && value > 0) awards.push({ id, title: AWARD_TITLES[id], winnerId: row.id, winnerName: row.name, isPlayer: row.isPlayer, value });
  };
  const top = rank(rows, 'netWorth')[0];
  add('tycoon', top, top?.netWorth ?? 0);
  const famous = rank(rows, 'fame')[0];
  add('famous', famous, famous?.fame ?? 0);
  const bt = bestTradeOf(p);
  if (bt) add('trade', rows.find((r) => r.isPlayer), bt.pnl);
  const spender = [...rows].sort((a, b) => spend(b.id) - spend(a.id))[0];
  add('spender', spender, spender ? spend(spender.id) : 0);
  if (!awards.length) return;
  state.awards = [{ seasonId: state.season.id, awards }, ...(state.awards ?? [])].slice(0, 6);
  for (const a of awards) if (a.isPlayer) notify(state, { at: cutoff, kind: 'achievement', title: `You won ${a.title}!`, body: `Season ${state.season.id} honours.`, link: '/app/richlist/archive' });
  state.news.unshift(awardsArticle(state.season.id, awards, state.market.tick, cutoff));
}

export function awardsArticle(seasonId: string, awards: Award[], tick: number, at: number): NewsArticle {
  const by = (id: AwardId) => awards.find((a) => a.id === id);
  const fmt = (a: Award) => (a.id === 'famous' ? `★ ${a.value.toLocaleString('en-US')}` : a.id === 'active' ? `${a.value} trades` : formatPenn(a.value, { compact: true }));
  const champ = by('tycoon');
  return {
    id: `art_awards_${seasonId}`, tick, at, label: 'brief', section: 'markets', eventKind: 'season_awards', major: true, tickers: [],
    headline: champ ? `Weekly Champion crowned: ${champ.winnerName} tops the Rich List` : `Season ${seasonId} closes`,
    dek: `Season ${seasonId} is in the books. The Republic salutes its winners — and a fresh week begins, with everyone starting equal.`,
    body: [
      ...awards.map((a) => `${a.title}: ${a.winnerName} (${fmt(a)}).`),
      'Fortunes reset at midnight. Glory, however, is forever: trophies and titles stay in the Hall of Fame.',
    ],
  };
}

export function rolloverSeason(state: GameState, cutoff: number) {
  const old = state.season;
  if (cutoff < old.endMs) return;
  const p = state.player;
  if (p) awardSeason(state, cutoff);
  if (p) {
    const active = p.tradesCount > 0 || p.inventory.length > 0 || Object.keys(p.positions).length > 0;
    const rows = leaderboard(state);
    if (active) {
      const byNw = rank(rows, 'netWorth');
      const byFame = rank(rows, 'fame');
      const me = rows.find((r) => r.isPlayer)!;
      const rankNw = byNw.findIndex((r) => r.isPlayer) + 1;
      const rankFame = byFame.findIndex((r) => r.isPlayer) + 1;
      const trophies: string[] = [];
      if (rankNw === 1) trophies.push('Weekly Champion');
      if (rankNw > 1 && rankNw <= 3) trophies.push('Podium Finish');
      if (rankFame === 1 && me.fame > 0) trophies.push('Most Famous');
      if (me.returnPct >= 0.1) trophies.push('Double-Digit Return');
      const archived: ArchivedSeason = {
        seasonId: old.id, startMs: old.startMs, endMs: old.endMs,
        finalNetWorth: me.netWorth, returnPct: me.returnPct, fame: me.fame,
        rankNetWorth: rankNw, rankFame, fieldSize: rows.length, trophies,
        possessions: p.inventory.map((i) => ({ itemId: i.itemId, name: CATALOG_BY_ID[i.itemId]?.name ?? i.itemId, pricePaid: i.pricePaid })),
        topHoldings: Object.values(p.positions).map((pos) => ({ ticker: pos.ticker, qty: pos.qty, value: pos.qty * state.market.companies[pos.ticker].price }))
          .sort((a, b) => b.value - a.value).slice(0, 5),
        trades: p.tradesCount,
        bestTrade: bestTradeOf(p),
        biggestPurchase: biggestPurchaseOf(p),
      };
      state.archive.unshift(archived);
      unlock(state, 'season_done', cutoff);
      if (rankNw === 1) unlock(state, 'champion', cutoff);
      notify(state, {
        at: cutoff, kind: 'season',
        title: `Season ${old.id} has closed`,
        body: `You finished #${rankNw} of ${rows.length} with ${formatPenn(me.netWorth, { compact: true })}. A new week begins — everyone starts equal.`,
        link: '/app/richlist/archive',
      });
    }
    // explicit money destruction of leftover cash
    const cash = balanceOf(state.ledger, cashAccount(p.id));
    if (cash > 0) {
      postTx(state.ledger, {
        at: cutoff, tick: state.market.tick, kind: 'season_close', memo: `Season ${old.id} closed`,
        entries: [{ account: cashAccount(p.id), amount: -cash }, { account: SYS.seasonClose, amount: cash }],
      });
    }
  }

  state.season = seasonFor(cutoff, state.config);
  state.ledger = createLedger();
  state.rivals = createRivals(state.seed, state.season.id, state.market, state.config);
  if (p) {
    p.positions = {}; p.executions = []; p.inventory = []; p.fame = 0; p.fameEvents = [];
    p.dividendsReceived = 0; p.tradesCount = 0; p.equityHistory = []; p.seasonJoinedAt = cutoff;
    p.bestNetWorth = state.config.startingCash; p.bestReturn = 0;
    grantStartingCash(state, cutoff);
    sampleEquity(state, cutoff);
  }
}

// ------------------------------------------------------------------ persistence

export function serialize(state: GameState): string { return JSON.stringify(state); }

export function deserialize(json: string): GameState | null {
  try {
    const s = JSON.parse(json) as GameState;
    if (s?.schema !== 1 || !s.market || !s.ledger) return null;
    s.config = { ...DEFAULT_CONFIG, ...s.config, version: DEFAULT_CONFIG.version };
    return s;
  } catch { return null; }
}

/**
 * DEMO TOOL (local build only): close the current week immediately to preview the rollover.
 * The next season keeps the real Sunday cutoff. Never exposed in competitive modes.
 */
export function forceEndSeasonForDemo(state: GameState, now: number) {
  const real = seasonFor(now, state.config);
  state.season = { ...state.season, endMs: now };
  rolloverSeason(state, now);
  state.season = { ...real, id: `${real.id}-demo${state.archive.length}`, startMs: now };
}
