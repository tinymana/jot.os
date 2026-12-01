import { penn, type Minor } from './money';

/**
 * Every tunable economic number lives here, versioned. All values are PROPOSED
 * (see DECISIONS.md) and must not be treated as locked rules until approved.
 */
export const ECONOMY_VERSION = '0.3.0';

export interface EconomyConfig {
  version: string;
  /** Starting grant per season, minor units. Proposed Ꞩ1,000,000. */
  startingCash: Minor;
  /** Real milliseconds between market ticks. Proposed 60s for production. */
  tickMs: number;
  /** Ticks in one "market day" (dividends, daily brief, day-change baseline). */
  ticksPerDay: number;
  /** Ticks per OHLC candle stored for long-range charts. */
  candleTicks: number;
  maxCandles: number;
  /** Raw tick closes kept for short-range charts. */
  rawHistory: number;
  /** Listed companies: the first N of the universe (≤ MAX_UNIVERSE). The online Republic lists far more than the offline demo. */
  universeSize: number;

  // ---- execution ----
  feeBps: number;
  minFee: Minor;
  /** Slippage in bps per 1.0 of (order notional / company liquidity depth). */
  slippageBpsPerDepth: number;
  /** Max single order notional as a fraction of liquidity depth. */
  maxOrderDepthFraction: number;
  maxSharesPerOrder: number;

  // ---- market impact (aggregate order pressure) ----
  /** Transient log-price impact per 1.0 of (notional / depth). Must stay below slippage for loop-safety. */
  impactPerDepth: number;
  maxImpactPerTick: number;
  /** Fraction of transient deviation retained each tick (OU mean reversion). */
  transientRetention: number;

  // ---- price bounds ----
  maxTickMove: number;
  circuitWindowTicks: number;
  circuitThreshold: number;
  circuitHaltTicks: number;
  minPrice: Minor;

  // ---- market dynamics ----
  marketVolPerDay: number;
  sectorVolPerDay: number;
  regimeSwitchPerDay: number;
  companyEventsPerDay: number;
  macroEventsPerDay: number;

  // ---- bank loans (Bank of Jottonia) ----
  /** Max total debt as a fraction of net worth (assets − debt). 0.5 → up to 1.5× buying power. */
  loanMaxLtv: number;
  /** Interest added to the debt each market day, in basis points. */
  loanInterestBpsPerDay: number;
  /** Margin call when assets fall below this multiple of the debt: stocks are sold to repay. */
  loanMarginCoverage: number;

  // ---- offline catch-up ----
  maxCatchUpTicks: number;

  // ---- store / fame ----
  /** Fame multiplier for each additional copy of the same item (0.5 → 100%, 50%, 25% …). */
  duplicateFameFactor: number;

  // ---- seasons ----
  seasonTimeZone: string;
  /** Round length. 'month' (A-015): rounds run from the 1st of each month 00:00 in seasonTimeZone. 'week' kept for tests/legacy. */
  seasonLength: 'month' | 'week';
  /** 0 = Sunday (weekly rounds only). */
  seasonResetWeekday: number;
  seasonResetHour: number;
}

export const DEFAULT_CONFIG: EconomyConfig = {
  version: ECONOMY_VERSION,
  startingCash: penn(1_000_000),
  tickMs: 60_000,
  ticksPerDay: 1_440,
  candleTicks: 15,
  maxCandles: 700,
  rawHistory: 240,
  universeSize: 36,

  feeBps: 10,
  minFee: penn(1),
  slippageBpsPerDepth: 500,
  maxOrderDepthFraction: 0.25,
  maxSharesPerOrder: 1_000_000,

  impactPerDepth: 0.03,
  maxImpactPerTick: 0.03,
  transientRetention: 0.985,

  maxTickMove: 0.08,
  circuitWindowTicks: 15,
  circuitThreshold: 0.15,
  circuitHaltTicks: 5,
  minPrice: penn(1),

  marketVolPerDay: 0.012,
  sectorVolPerDay: 0.01,
  regimeSwitchPerDay: 0.5,
  companyEventsPerDay: 0.35,
  macroEventsPerDay: 0.6,

  loanMaxLtv: 0.5,
  loanInterestBpsPerDay: 20,
  loanMarginCoverage: 1.25,

  maxCatchUpTicks: 20_160,

  duplicateFameFactor: 0.5,

  seasonTimeZone: 'America/Los_Angeles',
  seasonLength: 'month',
  seasonResetWeekday: 0,
  seasonResetHour: 0,
};

/** Local-demo tick speeds offered in Settings. Production uses DEFAULT_CONFIG.tickMs. */
export const DEMO_TICK_SPEEDS: { label: string; tickMs: number }[] = [
  { label: 'Standard (60s)', tickMs: 60_000 },
  { label: 'Brisk (10s)', tickMs: 10_000 },
  { label: 'Frantic (2s)', tickMs: 2_000 },
];
