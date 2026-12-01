import { JOT12, playerCompanyDef, registerPlayerCompanies } from '../engine/companies';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  addPriceAlert, addLimitOrder, borrow, cancelLimitOrder, repay, advance, createGame, deserialize, forceEndSeasonForDemo, removePriceAlert, leaderboard as localLeaderboard, localDivision, localProfile, markArticleRead, placeOrder,
  purchaseItem, registerCitizen, resellItem, sanitizeName, serialize, toggleEquip, toggleWatch,
  type AllTimeRow, type Avatar, type GameState, type InventoryItem, type League, type LeaderRow, type SeasonAwards, type Minor, type OrderRequest, type OrderResult,
  type PlayerSettings, type StoreResult, type NewsArticle, type Division, type LimitOrder, type PublicProfile, CATALOG_BY_ID,
} from '../engine';
import { rpc, supabase } from '../online/client';
import { applyAllTime, applyAwards, applyDivision, applyHistory, applyLeaderboard, applyLeagues, applyMarket, applyMe, emptyMirror, type History, type Me, type MarketSnap } from '../online/mirror';

export type Mode = 'local' | 'online';
/** Why the mode was switched: open the sign-in form, or jump straight into the offline demo. */
export type Intent = 'signin' | 'signup' | 'demo';

export interface AuctionLot { id: string; itemId: string; reserve: number; closesAt: number; top: number | null; leader: string | null; leading: boolean | null; bids: number; myBid: number | null }
export interface AuctionBoard { open: AuctionLot[]; recent: { id: string; itemId: string; status: 'sold' | 'unsold'; price: number | null; winner: string | null; mine: boolean | null }[] }

/** Every state change goes through these. Local mode runs the engine in the browser; online mode calls the server. */
export interface Actions {
  register(displayName: string, avatar: Avatar): Promise<{ ok: boolean; error?: string }>;
  placeOrder(req: OrderRequest): Promise<OrderResult>;
  buyItem(itemId: string, key: string): Promise<StoreResult<InventoryItem>>;
  sellItem(instanceId: string, key: string): Promise<StoreResult<Minor>>;
  toggleEquip(instanceId: string): Promise<void>;
  markRead(articleId: string): Promise<void>;
  toggleWatch(ticker: string): Promise<void>;
  updateSettings(patch: Partial<PlayerSettings>): Promise<void>;
  updateProfile(patch: { displayName?: string; avatar?: Avatar; activeTitle?: string }): Promise<{ ok: boolean; error?: string }>;
  markTutorial(key: 'rich_list'): Promise<void>;
  markNotificationsRead(): Promise<void>;
  addAlert(ticker: string, op: 'above' | 'below', price: Minor): Promise<{ ok: boolean; error?: string }>;
  removeAlert(id: string): Promise<void>;
  addLimitOrder(o: { ticker: string; side: 'buy' | 'sell'; kind: 'limit' | 'stop'; qty: number; price: Minor }): Promise<{ ok: boolean; error?: string }>;
  cancelLimitOrder(id: string): Promise<void>;
  /** Player-founded companies (online only). */
  foundCompany(c: { name: string; ticker: string; sector: string; industry: string; tagline: string; dividend: string }): Promise<{ ok: boolean; error?: string; ticker?: string }>;
  companyAction(ticker: string, action: 'launch'): Promise<{ ok: boolean; error?: string; readyInTicks?: number }>;
  setDividend(ticker: string, policy: string): Promise<{ ok: boolean; error?: string }>;
  /** Bank of Jottonia loans. */
  borrow(amount: Minor): Promise<{ ok: boolean; error?: string }>;
  repay(amount: Minor): Promise<{ ok: boolean; error?: string }>;
  /** Jotheby's (online only). */
  auctions(): Promise<AuctionBoard | null>;
  placeBid(lotId: string, amount: Minor): Promise<{ ok: boolean; error?: string; min?: number }>;
  /** Jotter (online only). */
  postRumor(ticker: string, template: number): Promise<{ ok: boolean; error?: string }>;
  jotterFeed(): Promise<{ posts: NewsArticle[]; myToday: number } | null>;
  /** Friend leagues are online-only. */
  createLeague(name: string): Promise<{ ok: boolean; error?: string; league?: League }>;
  joinLeague(code: string): Promise<{ ok: boolean; error?: string; league?: League }>;
  leaveLeague(id: string): Promise<{ ok: boolean; error?: string }>;
  /** Local: erase this browser's data. Online: sign out. */
  reset(): Promise<void>;
  /** Local demo only. */
  setTickMs?(ms: number): void;
  forceEndSeason?(): void;
  /** Online: load full chart history for a stock the citizen is looking at. */
  track?(ticker: string): void;
  /** Public Citizen ID of any citizen on the boards. */
  getProfile(id: string): Promise<PublicProfile | null>;
  /** Beta feedback: stored on the server with app context. */
  sendFeedback(kind: string, text: string, context: Record<string, unknown>): Promise<{ ok: boolean; error?: string }>;
}

export interface OnlineInfo {
  status: 'loading' | 'signedOut' | 'signedIn';
  ready: boolean;
  profileMissing: boolean;
  email?: string;
  /** Signed in as a guest (anonymous account, no email yet). */
  isGuest: boolean;
  error?: string;
  /** Email + 6-digit PIN (a Supabase password; no emails are sent). */
  pinSignIn(email: string, pin: string): Promise<{ ok: boolean; message: string }>;
  pinSignUp(email: string, pin: string): Promise<{ ok: boolean; message: string }>;
  changePin(pin: string): Promise<{ ok: boolean; message: string }>;
  signInGuest(): Promise<{ ok: boolean; message: string }>;
  /** Attach an email to a guest account so it can be recovered on any device. */
  addEmail(email: string, pin: string): Promise<{ ok: boolean; message: string }>;
}

interface GameCtx {
  mode: Mode;
  state: GameState;
  version: number;
  now: number;
  actions: Actions;
  leaderboard(): LeaderRow[];
  /** This round's division (null until the citizen has an account). */
  division(): Division | null;
  online?: OnlineInfo;
  switchMode(mode: Mode, intent?: Intent): void;
  intent?: Intent;
}

const Ctx = createContext<GameCtx | null>(null);

// ---------------------------------------------------------------- storage helpers
function safeGet(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* storage unavailable: play continues in memory */ } }
function safeRemove(key: string) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

/** Per-device UI preferences that exist before a citizen does. */
export const prefs = {
  get<T>(key: string, fallback: T): T {
    const raw = safeGet(`jotos.pref.${key}`);
    if (raw === null) return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  },
  set(key: string, v: unknown) { safeSet(`jotos.pref.${key}`, JSON.stringify(v)); },
};

export function idemKey(prefix: string) {
  try { return `${prefix}-${crypto.randomUUID()}`; } catch { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
}

// ---------------------------------------------------------------- local (offline demo)
const STORAGE_KEY = 'jotos.local.v1';

function randomSeed(): number {
  try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Date.now() % 2 ** 31) ^ 0x5bd1e995; }
}

function bootLocal(): GameState {
  const saved = safeGet(STORAGE_KEY);
  const restored = saved ? deserialize(saved) : null;
  const state = restored ?? createGame(randomSeed(), Date.now());
  advance(state, Date.now());
  return state;
}

function LocalProvider({ children, switchMode, intent }: { children: ReactNode; switchMode: GameCtx['switchMode']; intent?: Intent }) {
  const ref = useRef<GameState>(null as unknown as GameState);
  if (!ref.current) ref.current = bootLocal();
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(Date.now());
  const saveTimer = useRef<number | undefined>(undefined);

  const persist = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => safeSet(STORAGE_KEY, serialize(ref.current)), 250);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      const r = advance(ref.current, t);
      if (r.ticks || r.rollovers) { setVersion((v) => v + 1); persist(); }
    }, 1000);
    const onHide = () => safeSet(STORAGE_KEY, serialize(ref.current));
    window.addEventListener('pagehide', onHide);
    return () => { window.clearInterval(id); window.removeEventListener('pagehide', onHide); };
  }, [persist]);

  const act = useCallback(<T,>(fn: (s: GameState, now: number) => T): T => {
    const t = Date.now();
    advance(ref.current, t);
    const out = fn(ref.current, t);
    setVersion((v) => v + 1);
    persist();
    return out;
  }, [persist]);

  const actions = useMemo<Actions>(() => ({
    async register(displayName, avatar) {
      if (!sanitizeName(displayName)) return { ok: false, error: 'invalid_name' };
      act((s, t) => registerCitizen(s, { displayName, avatar }, t));
      return { ok: true };
    },
    async placeOrder(req) { return act((s, t) => placeOrder(s, req, t)); },
    async buyItem(itemId, key) { return act((s, t) => purchaseItem(s, itemId, key, t)); },
    async sellItem(instanceId, key) { return act((s, t) => resellItem(s, instanceId, key, t)); },
    async toggleEquip(instanceId) { act((s) => { toggleEquip(s, instanceId); }); },
    async markRead(articleId) { act((s, t) => markArticleRead(s, articleId, t)); },
    async toggleWatch(ticker) { act((s) => toggleWatch(s, ticker)); },
    async updateSettings(patch) { act((s) => { if (s.player) Object.assign(s.player.settings, patch); }); },
    async updateProfile(patch) {
      const name = patch.displayName !== undefined ? sanitizeName(patch.displayName) : null;
      if (patch.displayName !== undefined && !name) return { ok: false, error: 'invalid_name' };
      act((s) => {
        if (!s.player) return;
        if (name) s.player.displayName = name;
        if (patch.avatar) s.player.avatar = patch.avatar;
        if (patch.activeTitle && s.player.titles.includes(patch.activeTitle)) s.player.activeTitle = patch.activeTitle;
      });
      return { ok: true };
    },
    async markTutorial(key) { act((s) => { if (s.player) s.player.tutorial[key] = true; }); },
    async markNotificationsRead() { act((s) => s.notifications.forEach((n) => { n.read = true; })); },
    async addAlert(ticker, op, price) { return act((s, t) => addPriceAlert(s, ticker, op, price, t)); },
    async removeAlert(id) { act((s) => removePriceAlert(s, id)); },
    async addLimitOrder(o) { return act((s, t) => addLimitOrder(s, o, t)); },
    async cancelLimitOrder(id) { act((s) => cancelLimitOrder(s, id)); },
    async foundCompany() { return { ok: false, error: 'online_only' }; },
    async companyAction() { return { ok: false, error: 'online_only' }; },
    async setDividend() { return { ok: false, error: 'online_only' }; },
    async postRumor() { return { ok: false, error: 'online_only' }; },
    async borrow(amount) { return act((s, t) => borrow(s, amount, t)); },
    async repay(amount) { return act((s, t) => repay(s, amount, t)); },
    async jotterFeed() { return null; },
    async auctions() { return null; },
    async placeBid() { return { ok: false, error: 'online_only' }; },
    async createLeague() { return { ok: false, error: 'online_only' }; },
    async joinLeague() { return { ok: false, error: 'online_only' }; },
    async leaveLeague() { return { ok: false, error: 'online_only' }; },
    async reset() {
      safeRemove(STORAGE_KEY);
      ref.current = createGame(randomSeed(), Date.now());
      setVersion((v) => v + 1);
    },
    setTickMs(ms) { act((s) => { s.config.tickMs = ms; }); },
    forceEndSeason() { act((s, t) => forceEndSeasonForDemo(s, t)); },
    async getProfile(id) { return localProfile(ref.current, id); },
    async sendFeedback(kind, text, context) {
      // Offline demo players aren't signed in; the server accepts anonymous feedback (rate-limited).
      try { return await rpc<{ ok: boolean; error?: string }>('jotos_send_feedback', { p_kind: kind, p_text: text, p_context: { ...context, mode: 'local' } }); }
      catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }), [act]);

  const value = useMemo<GameCtx>(() => ({
    mode: 'local', state: ref.current, version, now, actions, switchMode, intent,
    leaderboard: () => localLeaderboard(ref.current),
    division: () => (ref.current.player ? localDivision(ref.current) : null),
  }), [version, now, actions, switchMode, intent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Server profiles carry item ids; give them catalogue names, and numbers as numbers. */
function normalizeProfile(p: PublicProfile): PublicProfile {
  return {
    ...p,
    equipped: (p.equipped ?? []).map((e) => ({ ...e, name: CATALOG_BY_ID[e.itemId]?.name ?? e.itemId })),
    round: { ...p.round, netWorth: Number(p.round.netWorth), fame: Number(p.round.fame), rank: p.round.rank == null ? null : Number(p.round.rank), field: Number(p.round.field), trades: Number(p.round.trades) },
    bestTrade: p.bestTrade ? { ...p.bestTrade, pnl: Number(p.bestTrade.pnl) } : null,
    allTime: p.allTime ? { total: Number(p.allTime.total), rounds: Number(p.allTime.rounds), best: Number(p.allTime.best) } : null,
    titles: p.titles ?? [], trophies: p.trophies ?? {}, topHoldings: p.topHoldings ?? [],
  };
}

// ---------------------------------------------------------------- online (Phase 2)
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many sign-in emails were sent recently (the Republic’s mail room is limited). Try “Play as guest” instead, or wait a little and try again.';
  if (m.includes('anonymous') && m.includes('disabled')) return 'Guest play isn’t switched on yet. Sign in with email instead, or ask the game’s owner to enable guest accounts.';
  if (m.includes('already') && (m.includes('registered') || m.includes('exists'))) return 'That email already has a citizen. Use “Sign In” with your PIN instead.';
  if (m.includes('invalid login credentials')) return 'That email and PIN don’t match. Check both and try again.';
  if (m.includes('email not confirmed')) return 'This account is waiting for email confirmation, which the game no longer uses. Ask the game’s owner to switch off “Confirm email” in Supabase.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'New accounts are switched off right now. Ask the game’s owner.';
  if (m.includes('password')) return 'PINs must be 6 digits.';
  return message;
}

// ---------------------------------------------------------------- online (Phase 2)
const SNAPSHOT_MS = 5_000;
const ME_MS = 20_000;
const BOARD_MS = 30_000;

function OnlineProvider({ children, switchMode, intent }: { children: ReactNode; switchMode: GameCtx['switchMode']; intent?: Intent }) {
  const ref = useRef<GameState>(emptyMirror());
  const [version, setVersion] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [status, setStatus] = useState<OnlineInfo['status']>('loading');
  const [ready, setReady] = useState(false);
  const [profileMissing, setProfileMissing] = useState(false);
  const [email, setEmail] = useState<string | undefined>();
  const [isGuest, setIsGuest] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const loadedTick = useRef(-1);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  // Full chart history is only downloaded for tickers the citizen tracks (Jot-12, holdings, watchlist, recently viewed).
  const viewed = useRef<string[]>([]);
  const historyLoaded = useRef(new Set<string>());
  const trackedList = useCallback(() => {
    const p = ref.current.player;
    const list = [...JOT12, ...Object.keys(p?.positions ?? {}), ...(p?.watchlist ?? []), ...viewed.current];
    return [...new Set(list)].filter((t) => ref.current.market.companies[t] || loadedTick.current < 0).slice(0, 60);
  }, []);

  const ensureHistory = useCallback(async () => {
    const missing = trackedList().filter((t) => !historyLoaded.current.has(t) && ref.current.market.companies[t]).slice(0, 40);
    if (!missing.length) return;
    missing.forEach((t) => historyLoaded.current.add(t));
    try {
      applyHistory(ref.current, await rpc<History>('jotos_history', { p_tickers: missing }));
      bump();
    } catch { missing.forEach((t) => historyLoaded.current.delete(t)); }
  }, [trackedList, bump]);

  const refreshSnapshot = useCallback(async () => {
    const since = loadedTick.current;
    const tickers = trackedList();
    const snap = await rpc<MarketSnap>('jotos_market', { p_since_tick: since, p_tickers: tickers });
    if (!snap.ready) { setError('The Jottonia market is starting up. Try again in a minute.'); return false; }
    const changed = !snap.unchanged && snap.tick !== since;
    applyMarket(ref.current, snap);
    if (since < 0) tickers.forEach((t) => historyLoaded.current.add(t));
    if (!snap.unchanged) loadedTick.current = snap.tick;
    bump();
    ensureHistory().catch(() => {});
    return changed;
  }, [bump, trackedList, ensureHistory]);

  const refreshMe = useCallback(async () => {
    const [me, orders] = await Promise.all([rpc<Me>('jotos_me'), rpc<LimitOrder[]>('jotos_my_orders').catch(() => null)]);
    setProfileMissing(me.signedIn && !me.profile);
    applyMe(ref.current, me);
    if (ref.current.player && orders) ref.current.player.limitOrders = orders.map((o) => ({ ...o, qty: Number(o.qty), price: Number(o.price) }));
    bump();
  }, [bump]);

  const refreshPlayerCompanies = useCallback(async () => {
    const rows = await rpc<NonNullable<GameState['remote']>['playerCompanies']>('jotos_player_companies').catch(() => null);
    if (!rows) return;
    registerPlayerCompanies(rows.map((r) => playerCompanyDef(r)));
    ref.current.remote = { ...(ref.current.remote ?? emptyMirror().remote!), playerCompanies: rows };
    bump();
  }, [bump]);

  const refreshBoard = useCallback(async () => {
    refreshPlayerCompanies().catch(() => {});
    const [rows, leagues, awards, allTime] = await Promise.all([rpc<LeaderRow[]>('jotos_leaderboard'), rpc<League[]>('jotos_my_leagues').catch(() => null),
      rpc<SeasonAwards[]>('jotos_awards').catch(() => null), rpc<{ rows: AllTimeRow[]; me: AllTimeRow | null }>('jotos_all_time').catch(() => null)]);
    const division = await rpc<Division | null>('jotos_division').catch(() => undefined);
    if (division !== undefined) applyDivision(ref.current, division);
    applyLeaderboard(ref.current, rows);
    if (leagues) applyLeagues(ref.current, leagues);
    if (awards) applyAwards(ref.current, awards);
    if (allTime) applyAllTime(ref.current, allTime);
    bump();
  }, [bump]);

  const loadAll = useCallback(async () => {
    try {
      await refreshSnapshot();
      await refreshMe();
      await refreshBoard();
      setError(undefined);
      setReady(true);
    } catch (e) { setError((e as Error).message); }
  }, [refreshSnapshot, refreshMe, refreshBoard]);

  // auth lifecycle
  useEffect(() => {
    const sb = supabase();
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setStatus(data.session ? 'signedIn' : 'signedOut');
      setEmail(data.session?.user.email || undefined);
      setIsGuest(!!data.session?.user.is_anonymous);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_ev, session) => {
      setStatus(session ? 'signedIn' : 'signedOut');
      setEmail(session?.user.email || undefined);
      setIsGuest(!!session?.user.is_anonymous);
      if (session && window.location.search.includes('code=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  // polling while signed in
  useEffect(() => {
    if (status !== 'signedIn') return;
    loadAll();
    let lastMe = Date.now();
    let lastBoard = Date.now();
    const id = window.setInterval(async () => {
      try {
        const changed = await refreshSnapshot();
        const t = Date.now();
        if (changed || t - lastMe > ME_MS) { lastMe = t; await refreshMe(); }
        if (t - lastBoard > BOARD_MS) { lastBoard = t; await refreshBoard(); }
        setError(undefined);
      } catch (e) { setError((e as Error).message); }
    }, SNAPSHOT_MS);
    return () => window.clearInterval(id);
  }, [status, loadAll, refreshSnapshot, refreshMe, refreshBoard]);

  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const afterTrade = useCallback(async () => { await refreshMe(); refreshBoard().catch(() => {}); }, [refreshMe, refreshBoard]);

  const actions = useMemo<Actions>(() => ({
    async register(displayName, avatar) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_register', { p_display_name: displayName, p_avatar: avatar });
      if (r.ok) { await refreshMe(); refreshBoard().catch(() => {}); }
      return r;
    },
    async placeOrder(req) {
      const r = await rpc<OrderResult>('jotos_place_order', {
        p_ticker: req.ticker, p_side: req.side, p_qty: req.qty, p_key: req.idempotencyKey, p_expected_tick: req.expectedTick,
      });
      if (r.ok) {
        if (r.execution.realizedPnl == null) delete (r.execution as { realizedPnl?: number }).realizedPnl;
        await afterTrade();
      } else if (r.error === 'stale_quote') await refreshSnapshot();
      return r;
    },
    async buyItem(itemId, key) {
      const r = await rpc<StoreResult<InventoryItem>>('jotos_buy_item', { p_item: itemId, p_key: key });
      if (r.ok) await afterTrade();
      return r;
    },
    async sellItem(instanceId, key) {
      const r = await rpc<StoreResult<Minor>>('jotos_sell_item', { p_instance: instanceId, p_key: key });
      if (r.ok) await afterTrade();
      return r;
    },
    async toggleEquip(instanceId) { await rpc('jotos_toggle_equip', { p_instance: instanceId }); await refreshMe(); },
    async markRead(articleId) {
      const p = ref.current.player;
      if (!p || p.readArticles.includes(articleId)) return;
      p.readArticles.unshift(articleId); p.tutorial.read_news = true; bump();
      await rpc('jotos_mark_read', { p_article: articleId });
      refreshMe().catch(() => {});
    },
    async toggleWatch(ticker) {
      const p = ref.current.player;
      if (!p) return;
      p.watchlist = p.watchlist.includes(ticker) ? p.watchlist.filter((t) => t !== ticker) : [...p.watchlist, ticker];
      bump();
      await rpc('jotos_update_profile', { p_patch: { watchlist: p.watchlist } });
    },
    async updateSettings(patch) {
      const p = ref.current.player;
      if (p) { Object.assign(p.settings, patch); bump(); }
      await rpc('jotos_update_profile', { p_patch: { settings: patch } });
    },
    async updateProfile(patch) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_update_profile', { p_patch: patch });
      await refreshMe();
      return r;
    },
    async markTutorial(key) {
      const p = ref.current.player;
      if (!p || p.tutorial[key]) return;
      p.tutorial[key] = true; bump();
      await rpc('jotos_update_profile', { p_patch: { tutorial: { [key]: true } } });
    },
    async markNotificationsRead() {
      if (!ref.current.notifications.some((n) => !n.read)) return;
      ref.current.notifications.forEach((n) => { n.read = true; }); bump();
      await rpc('jotos_mark_notifications_read');
    },
    async addAlert(ticker, op, price) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_add_alert', { p_ticker: ticker, p_op: op, p_price: price });
      if (r.ok) await refreshMe();
      return r;
    },
    async removeAlert(id) {
      const p = ref.current.player;
      if (p?.priceAlerts) { p.priceAlerts = p.priceAlerts.filter((a) => a.id !== id); bump(); }
      await rpc('jotos_remove_alert', { p_id: id });
    },
    async addLimitOrder(o) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_add_limit_order', { p_ticker: o.ticker, p_side: o.side, p_kind: o.kind, p_qty: o.qty, p_price: o.price });
      if (r.ok) await refreshMe();
      return r;
    },
    async cancelLimitOrder(id) {
      const p = ref.current.player;
      if (p?.limitOrders) { p.limitOrders = p.limitOrders.filter((x) => x.id !== id); bump(); }
      await rpc('jotos_cancel_limit_order', { p_id: id });
    },
    async foundCompany(c) {
      const r = await rpc<{ ok: boolean; error?: string; ticker?: string }>('jotos_found_company', { p_name: c.name, p_ticker: c.ticker, p_sector: c.sector, p_industry: c.industry, p_tagline: c.tagline, p_dividend: c.dividend });
      if (r.ok) { await refreshPlayerCompanies(); await refreshMe(); }
      return r;
    },
    async companyAction(ticker, action) {
      const r = await rpc<{ ok: boolean; error?: string; readyInTicks?: number }>('jotos_company_action', { p_ticker: ticker, p_action: action });
      if (r.ok) { await refreshPlayerCompanies(); await refreshMe(); }
      return r;
    },
    async setDividend(ticker, policy) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_set_dividend', { p_ticker: ticker, p_policy: policy });
      if (r.ok) await refreshPlayerCompanies();
      return r;
    },
    async borrow(amount) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_borrow', { p_amount: amount });
      if (r.ok) await refreshMe();
      return r;
    },
    async repay(amount) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_repay', { p_amount: amount });
      if (r.ok) await refreshMe();
      return r;
    },
    async postRumor(ticker, template) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_post_rumor', { p_ticker: ticker, p_template: template });
      if (r.ok) await refreshMe();
      return r;
    },
    async jotterFeed() {
      return rpc<{ posts: NewsArticle[]; myToday: number }>('jotos_jotter_feed');
    },
    async auctions() {
      return rpc<AuctionBoard>('jotos_auctions');
    },
    async placeBid(lotId, amount) {
      const r = await rpc<{ ok: boolean; error?: string; min?: number }>('jotos_place_bid', { p_lot: lotId, p_amount: amount });
      if (r.ok) refreshMe().catch(() => {});
      return r;
    },
    async createLeague(name) {
      const r = await rpc<{ ok: boolean; error?: string; league?: League }>('jotos_create_league', { p_name: name });
      if (r.ok) await refreshBoard();
      return r;
    },
    async joinLeague(code) {
      const r = await rpc<{ ok: boolean; error?: string; league?: League }>('jotos_join_league', { p_code: code });
      if (r.ok) await refreshBoard();
      return r;
    },
    async leaveLeague(id) {
      const r = await rpc<{ ok: boolean; error?: string }>('jotos_leave_league', { p_league: id });
      await refreshBoard();
      return r;
    },
    async reset() {
      await supabase().auth.signOut();
      ref.current = emptyMirror();
      loadedTick.current = -1;
      historyLoaded.current.clear();
      setReady(false);
      bump();
    },
    async getProfile(id) {
      const p = await rpc<PublicProfile | null>('jotos_profile', { p_id: id });
      return p ? normalizeProfile(p) : null;
    },
    async sendFeedback(kind, text, context) {
      return rpc<{ ok: boolean; error?: string }>('jotos_send_feedback', { p_kind: kind, p_text: text, p_context: context });
    },
    track(ticker) {
      if (!viewed.current.includes(ticker)) viewed.current = [ticker, ...viewed.current].slice(0, 20);
      ensureHistory().catch(() => {});
    },
  }), [refreshMe, refreshBoard, refreshSnapshot, afterTrade, bump, ensureHistory, refreshPlayerCompanies]);

  const online = useMemo<OnlineInfo>(() => ({
    status, ready, profileMissing, email, isGuest, error,
    async pinSignIn(addr: string, pin: string) {
      const { error: err } = await supabase().auth.signInWithPassword({ email: addr.trim().toLowerCase(), password: pin });
      if (err) return { ok: false, message: friendlyAuthError(err.message) };
      return { ok: true, message: 'Welcome back, citizen.' };
    },
    async pinSignUp(addr: string, pin: string) {
      const { data, error: err } = await supabase().auth.signUp({ email: addr.trim().toLowerCase(), password: pin });
      if (err) return { ok: false, message: friendlyAuthError(err.message) };
      if (!data.session) {
        // Supabase still wants email confirmation, or the email already exists (Supabase hides which).
        const retry = await supabase().auth.signInWithPassword({ email: addr.trim().toLowerCase(), password: pin });
        if (retry.error) return { ok: false, message: friendlyAuthError(retry.error.message.toLowerCase().includes('invalid') ? 'already registered' : retry.error.message) };
      }
      return { ok: true, message: 'Welcome to Jottonia!' };
    },
    async changePin(pin: string) {
      const { error: err } = await supabase().auth.updateUser({ password: pin });
      if (err) return { ok: false, message: friendlyAuthError(err.message) };
      return { ok: true, message: 'PIN updated. Use it next time you sign in.' };
    },
    async signInGuest() {
      const { error: err } = await supabase().auth.signInAnonymously();
      if (err) return { ok: false, message: friendlyAuthError(err.message) };
      return { ok: true, message: 'Welcome, guest!' };
    },
    async addEmail(addr: string, pin: string) {
      const { error: err } = await supabase().auth.updateUser({ email: addr.trim().toLowerCase(), password: pin });
      if (err) return { ok: false, message: friendlyAuthError(err.message) };
      const { data } = await supabase().auth.getUser();
      setEmail(data.user?.email || undefined);
      setIsGuest(!!data.user?.is_anonymous);
      if (data.user?.is_anonymous) return { ok: false, message: 'Saved, but the account is still a guest. Ask the game’s owner to switch off “Confirm email” and “Secure email change” in Supabase.' };
      return { ok: true, message: `Done! Sign in with ${addr.trim()} and your PIN on any device.` };
    },
  }), [status, ready, profileMissing, email, isGuest, error]);

  const offset = ref.current.remote?.serverOffsetMs ?? 0;
  const value = useMemo<GameCtx>(() => ({
    mode: 'online', state: ref.current, version, now: clock + offset, actions, online, switchMode, intent,
    leaderboard: () => ref.current.remote?.leaderboard ?? [],
    division: () => ref.current.remote?.division ?? null,
  }), [version, clock, offset, actions, online, switchMode, intent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---------------------------------------------------------------- root
export function GameProvider({ initialMode, children }: { initialMode: Mode; children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [intent, setIntent] = useState<Intent | undefined>();
  const switchMode = useCallback((m: Mode, i?: Intent) => { prefs.set('mode', m); setIntent(i); setMode(m); }, []);
  return mode === 'online'
    ? <OnlineProvider key="online" switchMode={switchMode} intent={intent}>{children}</OnlineProvider>
    : <LocalProvider key="local" switchMode={switchMode} intent={intent}>{children}</LocalProvider>;
}

export function useGame(): GameCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useGame outside GameProvider');
  return c;
}
