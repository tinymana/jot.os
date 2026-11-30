import { describe, expect, it } from 'vitest';
import { applyBps, assertMinor, formatPenn, mulQty, penn } from '../money';

describe('money', () => {
  it('uses integer minor units', () => {
    expect(penn(1_000_000)).toBe(100_000_000);
    expect(penn(0.1) + penn(0.2)).toBe(penn(0.3));
    expect(() => assertMinor(1.5)).toThrow();
  });
  it('applies basis points with symmetric rounding', () => {
    expect(applyBps(10_000, 10)).toBe(10);
    expect(applyBps(15, 3333)).toBe(5);
    expect(applyBps(-15, 3333)).toBe(-5);
  });
  it('rejects fractional quantities', () => {
    expect(() => mulQty(100, 1.5)).toThrow();
  });
  it('formats Penn', () => {
    expect(formatPenn(123456)).toBe('P1,234.56');
    expect(formatPenn(-5000)).toBe('-P50.00');
    expect(formatPenn(penn(1_250_000), { compact: true })).toBe('P1.25M');
    expect(formatPenn(100, { sign: true })).toBe('+P1.00');
  });
});
