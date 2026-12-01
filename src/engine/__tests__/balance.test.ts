import { describe, expect, it } from 'vitest';
import { STRATEGIES, simulateSeason, summarize } from '../../sim/strategies';

describe('economy balance (smoke, 24 seasons)', () => {
  const results = Array.from({ length: 24 }, (_, i) => simulateSeason(1000 + i * 7919));
  const stats = summarize(results);

  it('no investing strategy wins every season (no guaranteed returns)', () => {
    for (const s of STRATEGIES.filter((x) => x !== 'cash')) {
      expect(stats[s].winRate, s).toBeLessThan(1);
      expect(stats[s].winRate, s).toBeGreaterThan(0);
    }
  });

  it('no single strategy dominates as best-in-season', () => {
    for (const s of STRATEGIES) expect(stats[s].bestCount, s).toBeLessThan(results.length * 0.75);
  });

  it('weekly returns stay in a playable band (no extreme compounding)', () => {
    for (const s of STRATEGIES) {
      expect(Math.abs(stats[s].mean), s).toBeLessThan(0.15);
      expect(stats[s].p95, s).toBeLessThan(1.0);
      expect(stats[s].p5, s).toBeGreaterThan(-0.6);
    }
  });
});
