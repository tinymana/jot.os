import { useEffect, useRef, useState } from 'react';
import { CATALOG_BY_ID, formatPct, formatPenn, roundLabel, type ArchivedSeason, type SeasonAwards } from '../engine';
import { Icon, PennEmblem } from '../ui/Icons';
import { badgeUrl, Medal, trophyKey } from '../ui/Badge';
import { prefs, useGame } from './game';
import { useNav } from './nav';

const SEEN = 'seenRecaps';

/** Shown once per finished round, the first time the citizen opens JotOS after the monthly reset. */
export function SeasonRecap() {
  const { state } = useGame();
  const nav = useNav();
  const latest: ArchivedSeason | undefined = state.archive[0];
  const [seen, setSeen] = useState<string[]>(() => prefs.get<string[]>(SEEN, []));
  const btn = useRef<HTMLButtonElement>(null);
  const show = !!latest && !seen.includes(latest.seasonId);
  useEffect(() => { if (show) btn.current?.focus(); }, [show]);
  if (!show || !latest) return null;

  const all: SeasonAwards[] = state.remote?.awards ?? state.awards ?? [];
  const awards = all.find((a) => a.seasonId === latest.seasonId)?.awards ?? [];
  const mine = awards.filter((a) => a.isPlayer);
  const close = (go?: string) => {
    const next = [...seen, latest.seasonId].slice(-20);
    prefs.set(SEEN, next);
    setSeen(next);
    if (go) nav.go(go);
  };
  const champion = latest.rankNetWorth === 1;
  const purchase = latest.biggestPurchase;

  return (
    <div className="overlay recap" role="dialog" aria-modal="true" aria-labelledby="recap-title">
      <div className="recap-inner">
        <PennEmblem size={52} />
        <p className="recap-eyebrow">{roundLabel(latest).toUpperCase()} ROUND · FINAL RESULTS</p>
        <h2 id="recap-title" className="recap-rank">{champion ? 'Round Champion!' : `#${latest.rankNetWorth} of ${latest.fieldSize}`}</h2>
        <div className="recap-nw num">{formatPenn(latest.finalNetWorth)}</div>
        <div className={`num ${latest.returnPct >= 0 ? 'up' : 'down'}`}>{formatPct(latest.returnPct)} for the round · ★ {latest.fame} fame</div>

        {(latest.trophies.length > 0 || mine.length > 0) && (
          <div className="recap-trophies">
            {[...new Set([...latest.trophies, ...mine.map((m) => m.title)])].map((t) => <span key={t} className="pill gold" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{badgeUrl(trophyKey(t)) ? <Medal k={trophyKey(t)} size={22} /> : <Icon name="trophy" size={14} />} {t}</span>)}
          </div>
        )}

        <dl className="recap-stats">
          <div><dt>Best trade</dt><dd>{latest.bestTrade ? <>{latest.bestTrade.ticker} <span className="up num">{formatPenn(latest.bestTrade.pnl, { sign: true })}</span></> : '—'}</dd></div>
          <div><dt>Biggest splurge</dt><dd>{purchase ? <>{CATALOG_BY_ID[purchase.itemId]?.name ?? purchase.name} <span className="num">{formatPenn(purchase.price, { compact: true })}</span></> : '—'}</dd></div>
          <div><dt>Top holding</dt><dd>{latest.topHoldings[0] ? <>{latest.topHoldings[0].ticker} <span className="num">{formatPenn(latest.topHoldings[0].value, { compact: true })}</span></> : '—'}</dd></div>
          <div><dt>Trades</dt><dd className="num">{latest.trades}</dd></div>
        </dl>

        {awards.length > 0 && (
          <div className="recap-awards">
            <p className="recap-eyebrow">THE REPUBLIC'S HONOURS</p>
            <ul>
              {awards.map((a) => (
                <li key={a.id} className={a.isPlayer ? 'me' : ''}><strong>{a.title}</strong><span>{a.winnerName}{a.isPlayer ? ' (you)' : ''}</span></li>
              ))}
            </ul>
          </div>
        )}

        <p className="note" style={{ color: 'var(--ink-2)' }}>A new round has begun. Everyone starts again with {formatPenn(state.config.startingCash, { whole: true })}. Your trophies and titles stay in the Hall of Fame forever.</p>
        <button ref={btn} className="btn-gold" onClick={() => close()}>Start the new round</button>
        <button className="link-btn" onClick={() => close('/app/richlist/archive')}>See the Hall of Fame</button>
      </div>
    </div>
  );
}
