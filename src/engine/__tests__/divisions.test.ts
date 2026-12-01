import { describe, expect, it } from 'vitest';
import { divisionOutcome, divisionZones, localDivision, localProfile, rankAlert, rolloverSeason, TOP_TIER } from '../index';
import { withCitizen } from './helpers';

describe('divisions', () => {
  it('zones scale with division size and cap at 5', () => {
    expect(divisionZones(1)).toEqual({ promote: 0, relegate: 0 });
    expect(divisionZones(3)).toEqual({ promote: 1, relegate: 0 });
    expect(divisionZones(7)).toEqual({ promote: 2, relegate: 2 });
    expect(divisionZones(30)).toEqual({ promote: 5, relegate: 5 });
  });

  it('promotes the top, relegates the bottom, never past the ends, and drops inactive citizens a tier', () => {
    expect(divisionOutcome(0, 1, 30, true)).toEqual({ tier: 1, outcome: 'promoted' });
    expect(divisionOutcome(TOP_TIER, 1, 30, true)).toEqual({ tier: TOP_TIER, outcome: 'stayed' });
    expect(divisionOutcome(2, 30, 30, true)).toEqual({ tier: 1, outcome: 'relegated' });
    expect(divisionOutcome(0, 30, 30, true)).toEqual({ tier: 0, outcome: 'stayed' });
    expect(divisionOutcome(2, 15, 30, true)).toEqual({ tier: 2, outcome: 'stayed' });
    expect(divisionOutcome(2, 1, 30, false)).toEqual({ tier: 1, outcome: 'relegated' });
  });

  it('only announces meaningful rank changes', () => {
    expect(rankAlert(3, 1, 30, 'Max')?.title).toMatch(/#1/);
    expect(rankAlert(9, 5, 30)?.title).toMatch(/Promotion zone/);
    expect(rankAlert(18, 17, 30)).toBeNull(); // mid-table shuffle
    expect(rankAlert(1, 2, 30, undefined, 'Max')?.body).toContain('Max');
    expect(rankAlert(20, 27, 30)?.title).toMatch(/Relegation zone/);
    expect(rankAlert(4, 4, 30)).toBeNull();
  });

  it('the offline division is the citizen plus the demo rivals, with profiles for everyone', () => {
    const g = withCitizen();
    const d = localDivision(g);
    expect(d.name).toBe('Bronze');
    expect(d.size).toBe(g.rivals.length + 1);
    expect(d.rows.map((r) => r.rank)).toEqual(d.rows.map((_, i) => i + 1));
    for (const r of d.rows) expect(localProfile(g, r.id)?.name).toBe(r.name);
    expect(localProfile(g, g.player!.id)?.isPlayer).toBe(true);
  });

  it('a round winner is promoted at the reset and gets a trophy', () => {
    const g = withCitizen();
    g.ledger.balances[`cash:${g.player!.id}`] *= 1; // keep ledger valid
    g.player!.tradesCount = 1; // active
    // make the player the clear leader: give them a huge (fictional) holding at market price
    const t = Object.keys(g.market.companies)[0];
    g.player!.positions[t] = { ticker: t, qty: 5_000_000, costBasis: 1 };
    rolloverSeason(g, g.season.endMs);
    expect(g.player!.divisionTier).toBe(1);
    expect(g.archive[0].trophies).toContain('Promoted to Silver');
    expect(g.archive[0].division?.outcome).toBe('promoted');
  });
});
