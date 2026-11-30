import { describe, expect, it } from 'vitest';
import { advance, placeOrder, purchaseItem } from '../index';
import { withCitizen } from './helpers';

describe('Sunday reset: recap stats and weekly awards', () => {
  it('archives best trade and biggest purchase, crowns award winners and publishes a Times story', () => {
    const g = withCitizen();
    const t = g.market.lastTickAt;
    placeOrder(g, { ticker: 'CRUM', side: 'buy', qty: 1000, idempotencyKey: 'b1', expectedTick: g.market.tick }, t);
    purchaseItem(g, 'itm_watch_gold', 'w1', t);
    purchaseItem(g, 'itm_chain', 'c1', t);
    const seasonId = g.season.id;
    advance(g, g.season.endMs + 2 * 60_000);

    const a = g.archive[0];
    expect(a.seasonId).toBe(seasonId);
    expect(a.biggestPurchase?.itemId).toBe('itm_watch_gold');
    expect(a.bestTrade === null || a.bestTrade!.pnl > 0).toBe(true);

    const aw = g.awards?.[0];
    expect(aw?.seasonId).toBe(seasonId);
    const ids = aw!.awards.map((x) => x.id);
    expect(ids).toContain('tycoon');
    expect(ids).toContain('spender');
    for (const x of aw!.awards) expect(x.value).toBeGreaterThan(0);

    const story = g.news.find((n) => n.eventKind === 'season_awards');
    expect(story?.headline).toMatch(/Weekly Champion crowned/);
    expect(story?.body.join(' ')).toMatch(/Top Tycoon/);
  });

  it('a citizen who wins an award is told so', () => {
    const g = withCitizen();
    // ★400 + ★420 + ★260 = ★1,080 — beats Baroness Bling's ★770
    for (const id of ['itm_watch_gold', 'itm_coupe', 'itm_painting']) expect(purchaseItem(g, id, `k-${id}`, g.market.lastTickAt).ok).toBe(true);
    advance(g, g.season.endMs + 60_000);
    expect(g.notifications.some((n) => n.title === 'You won Most Famous!')).toBe(true);
  });
});

describe('daily market brief notification', () => {
  it('notifies once per market day, and can be switched off', () => {
    const g = withCitizen();
    const next = (Math.floor(g.market.tick / g.config.ticksPerDay) + 1) * g.config.ticksPerDay;
    advance(g, g.market.lastTickAt + (next - g.market.tick + 1) * g.config.tickMs);
    expect(g.notifications.filter((n) => n.title === 'Daily Market Brief').length).toBe(1);

    const h = withCitizen();
    h.player!.settings.notifyBrief = false;
    advance(h, h.market.lastTickAt + (next - h.market.tick + 1) * h.config.tickMs);
    expect(h.notifications.some((n) => n.title === 'Daily Market Brief')).toBe(false);
  });
});
