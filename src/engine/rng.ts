/**
 * Counter-based deterministic randomness. Every random draw is a pure function of
 * (seed, stream, ...keys) so simulations are reproducible and order-independent.
 * The server keeps the seed secret; clients only ever see realised outcomes.
 */

export function hash32(...values: number[]): number {
  let h = 0x811c9dc5 ^ values.length;
  for (const raw of values) {
    let v = Math.floor(raw) | 0;
    // mix each value with a murmur3-style finaliser
    v = Math.imul(v ^ (v >>> 16), 0x85ebca6b);
    v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
    v ^= v >>> 16;
    h = Math.imul(h ^ v, 0x01000193);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Uniform in [0, 1). */
export function uniform(seed: number, ...keys: number[]): number {
  return hash32(seed, ...keys) / 4294967296;
}

/** Standard normal via Box–Muller over two independent uniforms. */
export function normal(seed: number, ...keys: number[]): number {
  const u1 = Math.max(uniform(seed, ...keys, 1), 1e-12);
  const u2 = uniform(seed, ...keys, 2);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Uniform float in [lo, hi). */
export function between(seed: number, lo: number, hi: number, ...keys: number[]): number {
  return lo + (hi - lo) * uniform(seed, ...keys);
}

export function pickIndex(seed: number, length: number, ...keys: number[]): number {
  return Math.min(length - 1, Math.floor(uniform(seed, ...keys) * length));
}

/** Stable numeric id for a string (e.g. a ticker) to use as an RNG key. */
export function strKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Named RNG streams so unrelated draws never collide. */
export const STREAM = {
  regime: 1,
  marketShock: 2,
  sectorShock: 3,
  idio: 4,
  event: 5,
  eventKind: 6,
  eventSize: 7,
  rumorTruth: 8,
  newsTemplate: 9,
  earningsSchedule: 10,
  rivals: 11,
  macro: 12,
  fundamentalDrift: 13,
} as const;
