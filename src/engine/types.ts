import type { EconomyConfig } from './config';
import type { Minor } from './money';
import type { PlayerCompanyRow, Sector } from './companies';

export type Regime = 'calm' | 'bull' | 'bear' | 'volatile';

export interface Candle { t: number; tick: number; o: Minor; h: Minor; l: Minor; c: Minor }

export interface CompanyMarket {
  ticker: string;
  /** Permanent (fundamental) log-price component. */
  fundamental: number;
  /** Transient log deviation: rumours, order pressure. Mean-reverts. */
  transient: number;
  /** Current mid price, quantised to minor units. */
  price: Minor;
  dayOpen: Minor;
  dayHigh: Minor;
  dayLow: Minor;
  /** Recent raw closes and their timestamps (ms). */
  raw: Minor[];
  rawT: number[];
  candles: Candle[];
  /** Order-pressure impact queued for the next tick (log units). */
  pendingImpact: number;
  haltedUntilTick: number;
  /** Total volume (shares) traded by players this market day. */
  dayVolume: number;
  /** Latest reported annual EPS (minor units). Absent until the first report; use the listing fundamentals. */
  eps?: number;
  /** Day open of the previous market day (for day-over-day movers without candle history). */
  prevDayOpen?: number;
}

export type MarketEventKind =
  | 'earnings_beat' | 'earnings_miss' | 'earnings_inline'
  | 'product_launch' | 'product_flop' | 'scandal' | 'contract_win'
  | 'analyst_upgrade' | 'analyst_downgrade'
  | 'rumor' | 'rumor_confirmed' | 'rumor_denied'
  | 'sector_boom' | 'supply_disruption'
  | 'macro_rate_cut' | 'macro_rate_hike' | 'macro_gdp_beat' | 'macro_gdp_miss' | 'macro_gold_rush' | 'macro_tax_hike' | 'ipo' | 'listing_wave' | 'bankruptcy'
  | 'regime_change' | 'dividend' | 'circuit_halt' | 'daily_brief' | 'season_awards' | 'round_notice';

export interface MarketEvent {
  id: string;
  tick: number;
  at: number;
  kind: MarketEventKind;
  ticker?: string;
  sector?: Sector;
  /** Signed log impact applied (for testing/analytics; never shown before it happens). */
  impact: number;
  /** For rumours: the id of the original rumour being resolved. */
  relatesTo?: string;
  /** Extra template data. */
  data?: Record<string, string | number>;
}

export interface PendingRumor {
  id: string;
  ticker: string;
  size: number;
  resolveTick: number;
  isTrue: boolean;
}

export interface MarketState {
  tick: number;
  /** Wall-clock ms at which `tick` happened. */
  lastTickAt: number;
  regime: Regime;
  companies: Record<string, CompanyMarket>;
  pendingRumors: PendingRumor[];
}

export type NewsLabel = 'confirmed' | 'rumor' | 'denied' | 'brief' | 'notice';

export interface NewsArticle {
  id: string;
  tick: number;
  at: number;
  label: NewsLabel;
  section: Sector | 'markets' | 'economy';
  headline: string;
  dek: string;
  body: string[];
  tickers: string[];
  eventKind: MarketEventKind;
  /** True for big stories that may trigger a notification. */
  major: boolean;
}

// ---------------------------------------------------------------- ledger

export type LedgerKind =
  | 'grant' | 'trade_buy' | 'trade_sell' | 'fee' | 'dividend'
  | 'purchase' | 'resale' | 'season_close' | 'rent' | 'company_fee' | 'loan' | 'interest' | 'rumor' | 'auction';

export interface LedgerEntry { account: string; amount: Minor }

export interface LedgerTx {
  id: string;
  seq: number;
  at: number;
  tick: number;
  kind: LedgerKind;
  memo: string;
  entries: LedgerEntry[];
  ref?: string;
}

export interface LedgerState {
  seq: number;
  txs: LedgerTx[];
  balances: Record<string, Minor>;
}

// ---------------------------------------------------------------- player

export interface Position { ticker: string; qty: number; costBasis: Minor }

export interface Execution {
  id: string;
  tick: number;
  at: number;
  ticker: string;
  side: 'buy' | 'sell';
  qty: number;
  price: Minor;
  gross: Minor;
  fee: Minor;
  /** Cash delta to the citizen (negative for buys). */
  net: Minor;
  realizedPnl?: Minor;
}

export interface InventoryItem {
  instanceId: string;
  itemId: string;
  purchasedTick: number;
  purchasedAt: number;
  pricePaid: Minor;
  fameGranted: number;
  equipped: boolean;
}

export interface FameEvent { at: number; delta: number; reason: string }

export interface Avatar { glyph: string; color: string }

/** Standing order: 'limit' buys at/below or sells at/above `price`; 'stop' sells when the bid falls to `price`. Good until the round ends. */
export interface LimitOrder { id: string; ticker: string; side: 'buy' | 'sell'; kind: 'limit' | 'stop'; qty: number; price: Minor; createdAt: number }

export interface PriceAlert { id: string; ticker: string; op: 'above' | 'below'; price: Minor; createdAt: number }

export interface PlayerSettings {
  wallpaper: string;
  textScale: number;
  reducedMotion: 'system' | 'on' | 'off';
  notifyFills: boolean;
  notifyNews: boolean;
  notifyDividends: boolean;
  banners: boolean;
  quietHours: boolean;
  notifySeason?: boolean;
  notifyBrief?: boolean;
  /** Rank-change alerts (climbs, #1, promotion/relegation zone). */
  notifyRank?: boolean;
}

export interface Player {
  id: string;
  citizenNo: string;
  displayName: string;
  avatar: Avatar;
  joinedAt: number;
  /** When the player joined the current season (late-joiner fairness). */
  seasonJoinedAt: number;
  positions: Record<string, Position>;
  executions: Execution[];
  inventory: InventoryItem[];
  fameEvents: FameEvent[];
  fame: number;
  watchlist: string[];
  readArticles: string[];
  achievements: Record<string, number>;
  titles: string[];
  activeTitle: string | null;
  dividendsReceived: Minor;
  tradesCount: number;
  /** Net-worth samples for the portfolio chart. */
  equityHistory: { t: number; v: Minor }[];
  tutorial: Record<string, boolean>;
  settings: PlayerSettings;
  bestNetWorth: Minor;
  bestReturn: number;
  /** One-shot price alerts (optional for saves from before Phase 3). */
  priceAlerts?: PriceAlert[];
  /** Open limit / stop orders (optional for older saves). */
  limitOrders?: LimitOrder[];
  /** Bank of Jottonia loan balance (a liability; interest accrues daily). */
  debt?: Minor;
  /** Seasons for which the 24-hour reminder was already sent. */
  remindedSeasons?: string[];
  /** Division tier (0 = Bronze … 4 = Jottonia Elite); persists across rounds. */
  divisionTier?: number;
  /** Last known rank in the division, for rank-change alerts. */
  lastRank?: number;
  lastRankAlertAt?: number;
}

export interface SeasonInfo { id: string; startMs: number; endMs: number }

export interface ArchivedSeason {
  seasonId: string;
  startMs: number;
  endMs: number;
  finalNetWorth: Minor;
  returnPct: number;
  fame: number;
  rankNetWorth: number;
  rankFame: number;
  fieldSize: number;
  trophies: string[];
  possessions: { itemId: string; name: string; pricePaid: Minor }[];
  topHoldings: { ticker: string; qty: number; value: Minor }[];
  trades: number;
  /** Recap extras (optional for seasons archived before they existed). */
  bestTrade?: { ticker: string; pnl: Minor } | null;
  biggestPurchase?: { itemId: string; name: string; price: Minor } | null;
  /** Division result for the round. */
  division?: { tier: number; rank: number; size: number; outcome: 'promoted' | 'relegated' | 'stayed' };
}

export type AwardId = 'tycoon' | 'famous' | 'trade' | 'spender' | 'active';
export interface Award { id: AwardId; title: string; winnerId: string; winnerName: string; isPlayer: boolean; value: number }
export interface SeasonAwards { seasonId: string; endMs?: number; awards: Award[] }

export interface RivalHolding { ticker: string; qty: number }
export interface Rival {
  id: string;
  name: string;
  strategy: 'buy_hold' | 'momentum' | 'dividend' | 'yolo' | 'cautious' | 'bling';
  blurb: string;
  avatar: Avatar;
  cash: Minor;
  holdings: RivalHolding[];
  items: string[];
  fame: number;
  startValue: Minor;
}

export interface AppNotification {
  id: string;
  at: number;
  kind: 'fill' | 'dividend' | 'news' | 'achievement' | 'season' | 'system' | 'alert';
  title: string;
  body: string;
  link?: string;
  read: boolean;
}

export interface LeaderRow {
  id: string; name: string; isPlayer: boolean; isDemo: boolean; avatar: Avatar;
  netWorth: Minor; returnPct: number; fame: number; blurb?: string; title?: string | null;
}

export interface LeagueMember extends LeaderRow { playing: boolean }
/** Top 100 All-Time BallerJottonians: Ꞩ gained or lost summed over every round (+ the live round). */
export interface AllTimeRow { rank: number; id: string; name: string; avatar: Avatar; title?: string | null; isPlayer: boolean; total: Minor; rounds: number; best: Minor; live: Minor }
export interface DivisionRow extends LeaderRow { rank: number }
export interface Division { tier: number; name: string; size: number; promote: number; relegate: number; myRank: number; rows: DivisionRow[] }

/** What other citizens can see on someone's Citizen ID (no email, no private settings). */
export interface PublicProfile {
  id: string; name: string; avatar: Avatar; citizenNo?: string; title?: string | null; titles: string[]; isPlayer: boolean; isDemo: boolean; blurb?: string;
  divisionTier: number; achievements: number;
  round: { netWorth: Minor; returnPct: number; fame: number; rank: number | null; field: number; trades: number };
  equipped: { itemId: string; name: string; slot: string }[];
  topHoldings: { ticker: string; weight: number }[];
  bestTrade: { ticker: string; pnl: Minor } | null;
  trophies: Record<string, number>;
  allTime: { total: Minor; rounds: number; best: Minor } | null;
}

export interface League { id: string; name: string; inviteCode: string; isOwner: boolean; members: LeagueMember[] }

/** Online mode only: values the server publishes so the client never needs the secret seed. */
export interface RemoteData {
  earnings: Record<string, number>;
  leaderboard: LeaderRow[];
  audit: { ok: boolean; journal?: number; cached?: number };
  serverOffsetMs: number;
  leagues?: League[];
  division?: Division;
  /** Player-founded companies listed this round (online). */
  playerCompanies?: (PlayerCompanyRow & { lastLaunchTick: number | null; isMine: boolean })[];
  awards?: SeasonAwards[];
  allTime?: { rows: AllTimeRow[]; me: AllTimeRow | null };
}

export interface GameState {
  schema: 1;
  seed: number;
  createdAt: number;
  config: EconomyConfig;
  market: MarketState;
  news: NewsArticle[];
  season: SeasonInfo;
  player: Player | null;
  ledger: LedgerState;
  rivals: Rival[];
  archive: ArchivedSeason[];
  notifications: AppNotification[];
  idempotency: Record<string, { at: number; result: unknown }>;
  idSeq: number;
  remote?: RemoteData;
  /** Round honours for recent rounds (local demo; online uses remote.awards). */
  awards?: SeasonAwards[];
  /** Round-end announcements already published ("<roundId>:<key>"). */
  announced?: string[];
}
