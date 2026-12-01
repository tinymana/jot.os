import { describe, expect, it } from 'vitest';
import {
  advance, balanceOf, cashAccount, DEFAULT_CONFIG, placeOrder, purchaseItem, reconcile, rolloverSeason, roundLabel, seasonFor, tzOffsetMs,
} from '../index';
import { withCitizen } from './helpers';

const LA = { ...DEFAULT_CONFIG, seasonLength: 'week' as const };
const iso = (ms: number) => new Date(ms).toISOString();

describe('monthly rounds (1st of the month 00:00 America/Los_Angeles)', () => {
  const M = DEFAULT_CONFIG;
  it('is the default and spans a calendar month', () => {
    const s = seasonFor(Date.UTC(2027, 0, 15, 12), M);
    expect(s.id).toBe('R2027-01');
    expect(iso(s.startMs)).toBe('2027-01-01T08:00:00.000Z');
    expect(iso(s.endMs)).toBe('2027-02-01T08:00:00.000Z');
  });
  it('handles DST: November 2026 starts in PDT and ends in PST', () => {
    const s = seasonFor(Date.UTC(2026, 10, 15, 12), M);
    expect(iso(s.startMs)).toBe('2026-11-01T07:00:00.000Z');
    expect(iso(s.endMs)).toBe('2026-12-01T08:00:00.000Z');
  });
  it('rolls over the year and is exact at the boundary', () => {
    const dec = seasonFor(Date.UTC(2026, 11, 31, 12), M);
    expect(dec.id).toBe('R2026-12');
    expect(seasonFor(dec.endMs, M).id).toBe('R2027-01');
    expect(seasonFor(dec.endMs - 1, M).id).toBe('R2026-12');
    // 1 Jan 03:00 UTC is still 31 Dec in Los Angeles
    expect(seasonFor(Date.UTC(2027, 0, 1, 3), M).id).toBe('R2026-12');
  });
  it('labels rounds by month', () => {
    expect(roundLabel(seasonFor(Date.UTC(2027, 1, 10), M))).toBe('February 2027');
  });
});

describe('weekly rounds (legacy: Sunday 00:00 America/Los_Angeles)', () => {
  it('computes the week containing a mid-week instant (PST, UTC-8)', () => {
    const s = seasonFor(Date.UTC(2026, 11, 2, 18), LA); // Wed 2 Dec 2026
    expect(s.id).toBe('S2026-11-29');
    expect(iso(s.startMs)).toBe('2026-11-29T08:00:00.000Z');
    expect(iso(s.endMs)).toBe('2026-12-06T08:00:00.000Z');
  });

  it('uses PDT (UTC-7) in summer', () => {
    const s = seasonFor(Date.UTC(2026, 6, 15, 12), LA); // Wed 15 Jul 2026
    expect(iso(s.startMs)).toBe('2026-07-12T07:00:00.000Z');
    expect(s.endMs - s.startMs).toBe(7 * 86_400_000);
  });

  it('handles the spring-forward week (8 Mar 2026): season is 1 hour shorter', () => {
    const s = seasonFor(Date.UTC(2026, 2, 10, 12), LA);
    expect(iso(s.startMs)).toBe('2026-03-08T08:00:00.000Z'); // midnight PST, before 2am switch
    expect(iso(s.endMs)).toBe('2026-03-15T07:00:00.000Z'); // midnight PDT
    expect(s.endMs - s.startMs).toBe(7 * 86_400_000 - 3_600_000);
  });

  it('handles the fall-back week (1 Nov 2026): season is 1 hour longer', () => {
    const s = seasonFor(Date.UTC(2026, 10, 3, 12), LA);
    expect(iso(s.startMs)).toBe('2026-11-01T07:00:00.000Z');
    expect(iso(s.endMs)).toBe('2026-11-08T08:00:00.000Z');
    expect(s.endMs - s.startMs).toBe(7 * 86_400_000 + 3_600_000);
  });

  it('is exact at the boundary: the cutoff instant belongs to the next season', () => {
    const s = seasonFor(Date.UTC(2026, 11, 2), LA);
    expect(seasonFor(s.endMs, LA).startMs).toBe(s.endMs);
    expect(seasonFor(s.endMs - 1, LA).id).toBe(s.id);
  });

  it('reports LA offsets', () => {
    expect(tzOffsetMs(Date.UTC(2026, 0, 1), 'America/Los_Angeles')).toBe(-8 * 3_600_000);
    expect(tzOffsetMs(Date.UTC(2026, 6, 1), 'America/Los_Angeles')).toBe(-7 * 3_600_000);
  });
});

describe('season rollover', () => {
  it('archives results, resets money/positions/items, keeps achievements, equal restart', () => {
    const g = withCitizen();
    const p = g.player!;
    placeOrder(g, { ticker: 'PXVT', side: 'buy', qty: 500, idempotencyKey: 'a', expectedTick: g.market.tick }, g.market.lastTickAt);
    purchaseItem(g, 'itm_chain', 'c', g.market.lastTickAt);
    const oldSeason = g.season;
    const achievementsBefore = { ...p.achievements };
    advance(g, oldSeason.endMs + 5 * g.config.tickMs);

    expect(g.season.startMs).toBe(oldSeason.endMs);
    expect(g.archive.length).toBe(1);
    const a = g.archive[0];
    expect(a.seasonId).toBe(oldSeason.id);
    expect(a.possessions.map((x) => x.itemId)).toEqual(['itm_chain']);
    expect(a.topHoldings[0].ticker).toBe('PXVT');
    expect(p.positions).toEqual({});
    expect(p.inventory).toEqual([]);
    expect(p.fame).toBe(0);
    expect(balanceOf(g.ledger, cashAccount(p.id))).toBe(g.config.startingCash);
    for (const k of Object.keys(achievementsBefore)) expect(p.achievements[k]).toBeDefined();
    expect(p.achievements.season_done).toBeDefined();
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('values the old season with prices from before the cutoff (no post-cutoff ticks)', () => {
    const g = withCitizen();
    placeOrder(g, { ticker: 'GLTR', side: 'buy', qty: 1000, idempotencyKey: 'g', expectedTick: g.market.tick }, g.market.lastTickAt);
    const end = g.season.endMs;
    // advance to just before the cutoff, snapshot price
    advance(g, end - 1);
    const pxAtCutoff = g.market.companies.GLTR.price;
    advance(g, end + 50 * g.config.tickMs);
    expect(g.archive[0].topHoldings[0].value).toBe(1000 * pxAtCutoff);
  });

  it('rollover is idempotent (a retried job cannot double-reset or double-grant)', () => {
    const g = withCitizen();
    placeOrder(g, { ticker: 'PXVT', side: 'buy', qty: 1, idempotencyKey: 'x', expectedTick: g.market.tick }, g.market.lastTickAt);
    const end = g.season.endMs;
    advance(g, end + g.config.tickMs);
    const snapshot = JSON.stringify(g);
    rolloverSeason(g, end); // retry with the old cutoff
    expect(JSON.stringify(g)).toBe(snapshot);
  });

  it('inactive seasons are not archived, and long absences catch up safely', () => {
    const g = withCitizen();
    advance(g, g.season.endMs + 3 * 7 * 86_400_000);
    expect(g.archive.length).toBe(0);
    expect(g.season.startMs).toBeLessThanOrEqual(g.market.lastTickAt);
    expect(balanceOf(g.ledger, cashAccount(g.player!.id))).toBe(g.config.startingCash);
  });

  it('orders placed after the cutoff land in the new season ledger', () => {
    const g = withCitizen();
    advance(g, g.season.endMs + 2 * g.config.tickMs);
    const r = placeOrder(g, { ticker: 'CRUM', side: 'buy', qty: 10, idempotencyKey: 'n', expectedTick: g.market.tick }, g.market.lastTickAt);
    expect(r.ok).toBe(true);
    expect(g.ledger.txs.map((t) => t.kind)).toEqual(['grant', 'trade_buy']);
  });
});
