import { describe, expect, it } from 'vitest';
import { withCitizen } from './helpers';
import { markPrice, playerNetWorth, positionPrice } from '../valuation';

describe('valuation with a ticker that has no quote yet', () => {
  it('falls back to the position cost instead of crashing (a citizen company founded moments ago)', () => {
    const s = withCitizen();
    const before = playerNetWorth(s).total;
    s.player!.positions = { ...s.player!.positions, NEWCO: { ticker: 'NEWCO', qty: 20_000, costBasis: 20_000 * 1_000 } };
    expect(markPrice(s.market, 'NEWCO')).toBe(0);
    expect(positionPrice(s.market, s.player!.positions.NEWCO)).toBe(1_000);
    expect(() => playerNetWorth(s)).not.toThrow();
    expect(playerNetWorth(s).total).toBe(before + 20_000 * 1_000);
  });
});
