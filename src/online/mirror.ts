/**
 * Builds a read-only client mirror (same GameState shape the apps already render) from server data.
 * The server stays authoritative; the mirror is replaced/merged on every poll.
 */
import { CATALOG_BY_ID } from '../engine/catalog';
import { DEFAULT_CONFIG, type EconomyConfig } from '../engine/config';
import { DEFAULT_SETTINGS } from '../engine/game';
import type {
  AllTimeRow, AppNotification, Division, ArchivedSeason, Avatar, Candle, CompanyMarket, Execution, GameState, InventoryItem, League, LeaderRow,
  LedgerTx, NewsArticle, Player, PriceAlert, Regime, SeasonAwards, SeasonInfo,
} from '../engine/types';

export interface Snapshot {
  ready: boolean;
  serverNow: number;
  tick: number;
  lastTickAt: number;
  regime: Regime;
  config: Partial<EconomyConfig>;
  earnings: Record<string, number>;
  season: SeasonInfo;
  companies: Record<string, Omit<CompanyMarket, 'fundamental' | 'transient' | 'pendingImpact' | 'raw' | 'rawT' | 'candles'>>;
  ticks: Record<string, { t: number[]; at: number[]; p: number[] }>;
  candles: Record<string, [number, number, number, number, number, number][]>;
  news: NewsArticle[];
}

export interface Me {
  signedIn: boolean;
  profile: null | {
    id: string; displayName: string; avatar: Avatar; citizenNo: string; activeTitle: string | null; titles: string[];
    achievements: Record<string, number>; settings: Record<string, unknown>; watchlist: string[]; readArticles: string[];
    tutorial: Record<string, boolean>; joinedAt: number;
  };
  account?: {
    id: string; seasonId: string; cash: number; fame: number; dividends: number; trades: number;
    bestNetWorth: number; bestReturn: number; joinedAt: number; debt?: number; audit: { ok: boolean; journal: number; cached: number };
  };
  positions?: { ticker: string; qty: number; costBasis: number }[];
  inventory?: InventoryItem[];
  executions?: Execution[];
  ledger?: LedgerTx[];
  equity?: { t: number; v: number }[];
  notifications?: AppNotification[];
  archive?: ArchivedSeason[];
  alerts?: PriceAlert[];
}

/** Compact feed from jotos_market: q[ticker] = [price, dayOpen, dayHigh, dayLow, haltedUntilTick, dayVolume, eps, prevDayOpen]. */
export interface MarketSnap {
  ready: boolean;
  unchanged?: boolean;
  serverNow: number;
  tick: number;
  lastTickAt: number;
  regime?: Regime;
  config?: Partial<EconomyConfig>;
  earnings?: Record<string, number>;
  season?: SeasonInfo;
  q?: Record<string, [number, number, number, number, number, number, number | null, number | null]>;
  ticks?: Snapshot['ticks'];
  candles?: Snapshot['candles'];
  news?: NewsArticle[];
}

export interface History { ticks: Snapshot['ticks']; candles: Snapshot['candles'] }

type TrackedCM = CompanyMarket & { _lastTick?: number };

function mergeTicks(cm: TrackedCM, ticks: { t: number[]; at: number[]; p: number[] } | undefined) {
  if (!ticks) return;
  const lastTick = cm._lastTick ?? -1;
  ticks.t.forEach((tk, i) => {
    if (tk > lastTick) { cm.raw.push(Number(ticks.p[i])); cm.rawT.push(Number(ticks.at[i])); cm._lastTick = tk; }
  });
  if (cm.raw.length > RAW_KEEP) { cm.raw.splice(0, cm.raw.length - RAW_KEEP); cm.rawT.splice(0, cm.rawT.length - RAW_KEEP); }
}

function mergeCandles(cm: CompanyMarket, rows: [number, number, number, number, number, number][] | undefined) {
  if (!rows?.length) return;
  for (const [tick, at, o, h, l, cl] of rows) {
    const cd: Candle = { tick, t: at, o, h, l, c: cl };
    const i = cm.candles.findIndex((x) => x.tick === tick);
    if (i >= 0) cm.candles[i] = cd;
    else cm.candles.push(cd);
  }
  cm.candles.sort((a, b) => a.tick - b.tick);
  if (cm.candles.length > CANDLE_KEEP) cm.candles.splice(0, cm.candles.length - CANDLE_KEEP);
}

/** Merge the compact market feed. Companies without server history get the observed price each tick (for sparklines). */
export function applyMarket(s: GameState, snap: MarketSnap): void {
  if (!snap.ready) return;
  s.remote = { ...(s.remote ?? emptyMirror().remote!), serverOffsetMs: snap.serverNow - Date.now() };
  if (snap.unchanged) return;
  if (snap.config) s.config = { ...DEFAULT_CONFIG, ...snap.config };
  if (snap.season) s.season = snap.season;
  s.market.tick = Number(snap.tick);
  s.market.lastTickAt = Number(snap.lastTickAt);
  if (snap.regime) s.market.regime = snap.regime;
  if (snap.earnings) s.remote.earnings = snap.earnings;
  for (const [t, row] of Object.entries(snap.q ?? {})) {
    const [price, dayOpen, dayHigh, dayLow, halted, dayVolume, eps, prevDayOpen] = row;
    let cm = s.market.companies[t] as TrackedCM | undefined;
    if (!cm) {
      cm = { ticker: t, fundamental: 0, transient: 0, pendingImpact: 0, price, dayOpen, dayHigh, dayLow, haltedUntilTick: halted, dayVolume, raw: [], rawT: [], candles: [] };
      s.market.companies[t] = cm;
    }
    Object.assign(cm, { price: Number(price), dayOpen: Number(dayOpen), dayHigh: Number(dayHigh), dayLow: Number(dayLow), haltedUntilTick: Number(halted), dayVolume: Number(dayVolume) });
    if (eps != null) cm.eps = Number(eps);
    if (prevDayOpen != null) cm.prevDayOpen = Number(prevDayOpen);
    const ticks = snap.ticks?.[t];
    if (ticks) mergeTicks(cm, ticks);
    else if ((cm._lastTick ?? -1) < s.market.tick) {
      cm.raw.push(cm.price); cm.rawT.push(s.market.lastTickAt); cm._lastTick = s.market.tick;
      if (cm.raw.length > 60) { cm.raw.splice(0, cm.raw.length - 60); cm.rawT.splice(0, cm.rawT.length - 60); }
    }
    mergeCandles(cm, snap.candles?.[t]);
  }
  if (snap.news?.length) {
    const known = new Set(s.news.map((n) => n.id));
    const fresh = snap.news.filter((n) => !known.has(n.id));
    s.news = [...fresh, ...s.news].sort((a, b) => b.tick - a.tick || (a.id < b.id ? 1 : -1)).slice(0, 250);
  }
}

/** Replace a ticker's chart history with the server's full window. */
export function applyHistory(s: GameState, h: History): void {
  for (const [t, ticks] of Object.entries(h.ticks ?? {})) {
    const cm = s.market.companies[t] as TrackedCM | undefined;
    if (!cm) continue;
    cm.raw = []; cm.rawT = []; cm._lastTick = -1;
    mergeTicks(cm, ticks);
  }
  for (const [t, rows] of Object.entries(h.candles ?? {})) {
    const cm = s.market.companies[t];
    if (cm) { cm.candles = []; mergeCandles(cm, rows); }
  }
}

const RAW_KEEP = 240;
const CANDLE_KEEP = 800;

export function emptyMirror(): GameState {
  return {
    schema: 1, seed: 0, createdAt: Date.now(), config: { ...DEFAULT_CONFIG },
    market: { tick: 0, lastTickAt: 0, regime: 'calm', companies: {}, pendingRumors: [] },
    news: [], season: { id: '', startMs: 0, endMs: 0 }, player: null,
    ledger: { seq: 0, txs: [], balances: {} }, rivals: [], archive: [], notifications: [], idempotency: {}, idSeq: 0,
    remote: { earnings: {}, leaderboard: [], audit: { ok: true }, serverOffsetMs: 0 },
  };
}

/** Merge a snapshot (full when sinceTick < 0, incremental otherwise) into the mirror. */
export function applySnapshot(s: GameState, snap: Snapshot): void {
  if (!snap.ready) return;
  s.config = { ...DEFAULT_CONFIG, ...snap.config };
  s.season = snap.season;
  s.market.tick = Number(snap.tick);
  s.market.lastTickAt = Number(snap.lastTickAt);
  s.market.regime = snap.regime;
  s.remote = { ...(s.remote ?? emptyMirror().remote!), earnings: snap.earnings ?? {}, serverOffsetMs: snap.serverNow - Date.now() };
  for (const [t, c] of Object.entries(snap.companies ?? {})) {
    const prev = s.market.companies[t];
    const cm: CompanyMarket = prev ?? { ...c, fundamental: 0, transient: 0, pendingImpact: 0, raw: [], rawT: [], candles: [] };
    Object.assign(cm, c, { fundamental: 0, transient: 0, pendingImpact: 0 });
    const ticks = snap.ticks?.[t];
    if (ticks) {
      const lastTick = cm.raw.length ? (cm as CompanyMarket & { _lastTick?: number })._lastTick ?? -1 : -1;
      ticks.t.forEach((tk, i) => {
        if (tk > lastTick) { cm.raw.push(ticks.p[i]); cm.rawT.push(ticks.at[i]); (cm as CompanyMarket & { _lastTick?: number })._lastTick = tk; }
      });
      if (cm.raw.length > RAW_KEEP) { cm.raw.splice(0, cm.raw.length - RAW_KEEP); cm.rawT.splice(0, cm.rawT.length - RAW_KEEP); }
    }
    for (const [tick, at, o, h, l, cl] of snap.candles?.[t] ?? []) {
      const cd: Candle = { tick, t: at, o, h, l, c: cl };
      const i = cm.candles.findIndex((x) => x.tick === tick);
      if (i >= 0) cm.candles[i] = cd;
      else cm.candles.push(cd);
    }
    cm.candles.sort((a, b) => a.tick - b.tick);
    if (cm.candles.length > CANDLE_KEEP) cm.candles.splice(0, cm.candles.length - CANDLE_KEEP);
    s.market.companies[t] = cm;
  }
  if (snap.news?.length) {
    const known = new Set(s.news.map((n) => n.id));
    const fresh = snap.news.filter((n) => !known.has(n.id));
    s.news = [...fresh, ...s.news].sort((a, b) => b.tick - a.tick || (a.id < b.id ? 1 : -1)).slice(0, 250);
  }
}

/** Replace the citizen part of the mirror with the server's view. */
export function applyMe(s: GameState, me: Me): void {
  if (!me.profile || !me.account) { s.player = null; return; }
  const p = me.profile;
  const a = me.account;
  const positions: Player['positions'] = {};
  for (const pos of me.positions ?? []) positions[pos.ticker] = { ticker: pos.ticker, qty: Number(pos.qty), costBasis: Number(pos.costBasis) };
  s.player = {
    id: a.id, citizenNo: p.citizenNo, displayName: p.displayName, avatar: p.avatar, joinedAt: p.joinedAt, seasonJoinedAt: a.joinedAt,
    positions, executions: (me.executions ?? []).map((e) => ({ ...e, realizedPnl: e.realizedPnl ?? undefined })),
    inventory: me.inventory ?? [], fameEvents: [], fame: a.fame,
    watchlist: p.watchlist ?? [], readArticles: p.readArticles ?? [], achievements: p.achievements ?? {},
    titles: p.titles ?? ['Citizen'], activeTitle: p.activeTitle, dividendsReceived: Number(a.dividends), tradesCount: a.trades,
    equityHistory: me.equity ?? [], tutorial: p.tutorial ?? {},
    settings: { ...DEFAULT_SETTINGS, ...(p.settings as object) }, bestNetWorth: Number(a.bestNetWorth), bestReturn: a.bestReturn,
    priceAlerts: (me.alerts ?? []).map((x) => ({ ...x, price: Number(x.price) })),
    debt: Number(a.debt ?? 0),
  };
  s.ledger = { seq: me.ledger?.length ?? 0, txs: me.ledger ?? [], balances: { [`cash:${a.id}`]: Number(a.cash) } };
  s.notifications = me.notifications ?? [];
  s.archive = (me.archive ?? []).map((x) => ({
    ...x, possessions: x.possessions.map((ps) => ({ ...ps, name: CATALOG_BY_ID[ps.itemId]?.name ?? ps.itemId })),
  }));
  s.remote = { ...(s.remote ?? emptyMirror().remote!), audit: a.audit };
}

export function applyLeagues(s: GameState, leagues: League[]): void {
  s.remote = { ...(s.remote ?? emptyMirror().remote!), leagues: leagues.map((l) => ({ ...l, members: l.members.map((m) => ({ ...m, netWorth: Number(m.netWorth) })) })) };
}

export function applyAllTime(s: GameState, data: { rows: AllTimeRow[]; me: AllTimeRow | null }): void {
  const fix = (r: AllTimeRow) => ({ ...r, total: Number(r.total), best: Number(r.best), live: Number(r.live), rounds: Number(r.rounds), rank: Number(r.rank) });
  s.remote = { ...(s.remote ?? emptyMirror().remote!), allTime: { rows: data.rows.map(fix), me: data.me ? fix(data.me) : null } };
}

export function applyDivision(s: GameState, d: Division | null): void {
  const fixed = d ? { ...d, rows: d.rows.map((r) => ({ ...r, netWorth: Number(r.netWorth), fame: Number(r.fame), rank: Number(r.rank) })), size: Number(d.size), myRank: Number(d.myRank) } : undefined;
  s.remote = { ...(s.remote ?? emptyMirror().remote!), division: fixed };
}

export function applyAwards(s: GameState, awards: SeasonAwards[]): void {
  s.remote = { ...(s.remote ?? emptyMirror().remote!), awards: awards.map((a) => ({ ...a, awards: a.awards.map((x) => ({ ...x, value: Number(x.value) })) })) };
}

export function applyLeaderboard(s: GameState, rows: LeaderRow[]): void {
  s.remote = { ...(s.remote ?? emptyMirror().remote!), leaderboard: rows.map((r) => ({ ...r, netWorth: Number(r.netWorth) })) };
}
