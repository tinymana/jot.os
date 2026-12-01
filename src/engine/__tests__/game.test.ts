import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  advance, balanceOf, cashAccount, deserialize, leaderboard, markArticleRead, placeOrder, purchaseItem, rank,
  reconcile, registerCitizen, sanitizeName, serialize,
} from '../index';
import { newGame, T0, withCitizen } from './helpers';

describe('game orchestration', () => {
  it('two games with the same seed, time and actions are identical', () => {
    const play = () => {
      const g = withCitizen(77);
      advance(g, T0 + 30 * 60_000);
      placeOrder(g, { ticker: 'LUXL', side: 'buy', qty: 200, idempotencyKey: 'o1', expectedTick: g.market.tick }, T0 + 30 * 60_000);
      advance(g, T0 + 6 * 3_600_000);
      return g;
    };
    expect(serialize(play())).toBe(serialize(play()));
  });

  it('continues offline: prices and news advance with no client actions', () => {
    const g = withCitizen();
    const tick = g.market.tick;
    const news = g.news.length;
    const r = advance(g, T0 + 12 * 3_600_000);
    expect(r.ticks).toBe(720);
    expect(g.market.tick).toBe(tick + 720);
    expect(g.news.length).toBeGreaterThan(news);
  });

  it('pays dividends to holders through the ledger', () => {
    const g = withCitizen();
    placeOrder(g, { ticker: 'SPIL', side: 'buy', qty: 1000, idempotencyKey: 'd', expectedTick: g.market.tick }, T0);
    advance(g, T0 + 2 * 86_400_000);
    expect(g.player!.dividendsReceived).toBeGreaterThan(0);
    expect(g.ledger.txs.some((t) => t.kind === 'dividend')).toBe(true);
    expect(g.player!.achievements.dividend).toBeDefined();
    expect(reconcile(g.ledger).ok).toBe(true);
  });

  it('completes the vertical-slice loop: capital → news → trade → gold chain → fame & net worth', () => {
    const g = newGame();
    registerCitizen(g, { displayName: 'Loop Tester', avatar: { glyph: 'star', color: '#fff' } }, T0);
    const p = g.player!;
    expect(balanceOf(g.ledger, cashAccount(p.id))).toBe(100_000_000);
    const story = g.news.find((a) => a.tickers.length > 0)!;
    markArticleRead(g, story.id, T0);
    const ticker = story.tickers[0];
    expect(placeOrder(g, { ticker, side: 'buy', qty: 100, idempotencyKey: 'loop', expectedTick: g.market.tick }, T0).ok).toBe(true);
    expect(purchaseItem(g, 'itm_chain', 'chain', T0).ok).toBe(true);
    expect(p.fame).toBe(50);
    expect(p.tutorial).toMatchObject({ read_news: true, trade: true, buy_chain: true });
    const board = rank(leaderboard(g), 'fame');
    expect(board[0].isPlayer || board.some((r) => r.isPlayer)).toBe(true);
  });

  it('serializes and restores', () => {
    const g = withCitizen();
    const back = deserialize(serialize(g))!;
    expect(back.player!.displayName).toBe('Ada Test');
    expect(deserialize('{"nope":1}')).toBeNull();
    expect(deserialize('not json')).toBeNull();
  });

  it('sanitizes display names', () => {
    expect(sanitizeName('  Rich   Person ')).toBe('Rich Person');
    expect(sanitizeName('<script>x')).toBe('scriptx');
    expect(sanitizeName('a')).toBeNull();
    expect(sanitizeName('x'.repeat(21))).toBeNull();
  });

  it('demo rivals are flagged as demo and never move the market', () => {
    const g = withCitizen();
    const rows = leaderboard(g);
    expect(rows.filter((r) => !r.isPlayer).every((r) => r.isDemo)).toBe(true);
    for (const c of Object.values(g.market.companies)) expect(c.pendingImpact).toBe(0);
  });
});

describe('engine purity', () => {
  it('engine modules do not import UI, DOM or wall-clock time', () => {
    const dir = join(__dirname, '..');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/from ['"]react/);
      expect(src, f).not.toMatch(/\bwindow\.|\bdocument\.|localStorage/);
      expect(src, f).not.toMatch(/Date\.now\(\)|Math\.random\(\)/);
    }
  });
});
