/**
 * Money in JotOS is always an integer count of MINOR units ("centispenn").
 * 1 Spenn (Ꞩ) = 100 minor units. Never store money as a floating-point Spenn value.
 * (Internal helpers keep their historical "penn" names; only the player-facing name/symbol changed.)
 */
export type Minor = number;

export const MINOR_PER_PENN = 100;

/** The Republic's currency as players see it. Ꞩ = U+A7A8 (Latin capital S with oblique stroke) — not a real-world currency sign. */
export const CURRENCY = { name: 'Spenn', symbol: 'Ꞩ' } as const;

export function assertMinor(value: number, label = 'amount'): Minor {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer of minor units, got ${value}`);
  }
  return value;
}

/** Convert a whole/decimal Spenn constant to minor units. Only for authored constants. */
export function penn(amount: number): Minor {
  return assertMinor(Math.round(amount * MINOR_PER_PENN), 'penn()');
}

/** amount * bps / 10_000, rounded half away from zero, integer-exact for safe ranges. */
export function applyBps(amount: Minor, bps: number): Minor {
  assertMinor(amount);
  const raw = (amount * bps) / 10_000;
  return assertMinor(Math.sign(raw) * Math.round(Math.abs(raw)));
}

/** price (minor per share) × quantity (whole shares). */
export function mulQty(priceMinor: Minor, qty: number): Minor {
  if (!Number.isSafeInteger(qty)) throw new Error('quantity must be an integer');
  return assertMinor(priceMinor * qty, 'notional');
}

const grouped = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const groupedWhole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Format minor units as "Ꞩ1,234.56". `compact` → "Ꞩ1.23M". */
export function formatPenn(minor: Minor, opts: { compact?: boolean; sign?: boolean; whole?: boolean } = {}): string {
  const negative = minor < 0;
  const abs = Math.abs(minor) / MINOR_PER_PENN;
  let body: string;
  if (opts.compact && abs >= 1_000) {
    const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    const [div, suffix] = units.find(([d]) => abs >= d)!;
    const v = abs / div;
    body = `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${suffix}`;
  } else {
    body = opts.whole ? groupedWhole.format(abs) : grouped.format(abs);
  }
  const prefix = negative ? '-' : opts.sign && minor > 0 ? '+' : '';
  return `${prefix}${CURRENCY.symbol}${body}`;
}

export function formatPct(fraction: number, digits = 2, sign = true): string {
  const s = (fraction * 100).toFixed(digits);
  return `${sign && fraction > 0 ? '+' : ''}${s}%`;
}
