import { DEFAULT_CONFIG } from '../config';
import { describe, expect, it } from 'vitest';
import {
  addPriceAlert, advance, deserialize, removePriceAlert, serialize,
} from '../index';
import { T0, withCitizen } from './helpers';

describe('Phase 3: new listings (IPO)', () => {
  it('an old save without the new companies lists them at reference price with an IPO story, and keeps ticking', () => {
    const g = withCitizen();
    const old = JSON.parse(serialize(g));
    for (const t of ['HIVE', 'FZZN', 'YACH']) delete old.market.companies[t];
    const restored = deserialize(JSON.stringify(old))!;
    advance(restored, T0 + 5 * 60_000);
    for (const t of ['HIVE', 'FZZN', 'YACH']) {
      const c = restored.market.companies[t];
      expect(c).toBeDefined();
      expect(c.raw.length).toBeLessThanOrEqual(6); // history starts at the IPO — none invented
      expect(restored.news.some((a) => a.eventKind === 'ipo' && a.tickers.includes(t))).toBe(true);
    }
    expect(Object.keys(restored.market.companies).length).toBe(DEFAULT_CONFIG.universeSize);
  });
});

describe('Phase 3: price alerts', () => {
  it('fires once when the price crosses the threshold, then removes itself', () => {
    const g = withCitizen();
    const px = g.market.companies.PXVT.price;
    expect(addPriceAlert(g, 'PXVT', 'above', Math.floor(px / 2), T0).ok).toBe(true); // far below the price → fires next tick
    expect(addPriceAlert(g, 'PXVT', 'below', 1, T0).ok).toBe(true); // effectively never
    advance(g, T0 + 60_000);
    const alerts = g.notifications.filter((n) => n.kind === 'alert');
    expect(alerts.length).toBe(1);
    expect(alerts[0].title).toContain('PXVT');
    expect(g.player!.priceAlerts!.length).toBe(1);
    advance(g, T0 + 5 * 60_000);
    expect(g.notifications.filter((n) => n.kind === 'alert').length).toBe(1);
  });

  it('validates input and caps the number of alerts', () => {
    const g = withCitizen();
    expect(addPriceAlert(g, 'NOPE', 'above', 100, T0).error).toBe('unknown_ticker');
    expect(addPriceAlert(g, 'PXVT', 'above', 0, T0).error).toBe('invalid_price');
    expect(addPriceAlert(g, 'PXVT', 'above', 1.5, T0).error).toBe('invalid_price');
    for (let i = 0; i < 10; i++) expect(addPriceAlert(g, 'PXVT', 'above', 1e9 + i, T0).ok).toBe(true);
    expect(addPriceAlert(g, 'PXVT', 'above', 1e9, T0).error).toBe('too_many');
    removePriceAlert(g, g.player!.priceAlerts![0].id);
    expect(g.player!.priceAlerts!.length).toBe(9);
  });
});

describe('Phase 3: season reminder', () => {
  it('sends exactly one factual reminder in the final 24 hours', () => {
    const g = withCitizen();
    advance(g, g.season.endMs - 25 * 3600_000);
    expect(g.notifications.some((n) => n.title === 'Round ends in 24 hours')).toBe(false);
    advance(g, g.season.endMs - 23 * 3600_000);
    advance(g, g.season.endMs - 2 * 3600_000);
    expect(g.notifications.filter((n) => n.title === 'Round ends in 24 hours').length).toBe(1);
  });

  it('respects the opt-out', () => {
    const g = withCitizen();
    g.player!.settings.notifySeason = false;
    advance(g, g.season.endMs - 2 * 3600_000);
    expect(g.notifications.some((n) => n.title === 'Round ends in 24 hours')).toBe(false);
  });
});
