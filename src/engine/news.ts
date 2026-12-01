import { COMPANY_BY_TICKER, JOT12, RUMOR_TEMPLATES, SECTORS, TIERS, type Sector } from './companies';
import type { EconomyConfig } from './config';
import { listedDefs, REGIME_LABEL } from './market';
import { formatPct, formatPenn } from './money';
import { pickIndex, STREAM, strKey } from './rng';
import type { MarketEvent, MarketState, NewsArticle, NewsLabel } from './types';

type Tpl = { h: string; d: string; b: string[] };

const pick = <T,>(seed: number, arr: T[], ...keys: number[]) => arr[pickIndex(seed, arr.length, STREAM.newsTemplate, ...keys)];

function fill(s: string, v: Record<string, string>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);
}

const COMPANY_TPL: Partial<Record<MarketEvent['kind'], Tpl[]>> = {
  earnings_beat: [
    { h: '{name} smashes earnings forecasts', d: 'Quarterly profit beats analyst expectations; management raises guidance.', b: ['{name} ({ticker}) reported quarterly results well ahead of Penn Street estimates on the back of stronger-than-expected demand for {product}.', 'CEO {ceo} told analysts the company was "frankly embarrassed by how much money we made."'] },
    { h: '{ticker} beats on profit as {product} sales surge', d: 'Results top every estimate on the Jottonia Exchange.', b: ['Shares of {name} were in focus after the company posted results above consensus.', 'Analysts credited {product} and tight cost control.'] },
  ],
  earnings_miss: [
    { h: '{name} misses earnings, blames "the weather, mostly"', d: 'Profit falls short of forecasts; outlook trimmed.', b: ['{name} ({ticker}) reported quarterly profit below analyst estimates as sales of {product} disappointed.', '{ceo} said the company remained "cautiously confident about being confident again."'] },
    { h: '{ticker} stumbles as results disappoint', d: 'Earnings come in under forecasts.', b: ['{name} posted a weaker quarter than expected.', 'The company cited higher costs tied to {product}.'] },
  ],
  earnings_inline: [
    { h: '{name} reports results roughly in line', d: 'A quarter so average it made analysts yawn.', b: ['{name} ({ticker}) delivered quarterly numbers close to forecasts.', 'Investors are now looking ahead to updates on {product}.'] },
  ],
  product_launch: [
    { h: '{name} unveils {product} to rapturous applause', d: 'Early reviews call it "the most {name} thing ever made".', b: ['{name} launched {product} at a glitzy event at the Jottonia Convention Palace.', 'Pre-orders reportedly exceeded internal targets within hours.'] },
    { h: 'Queues form around the block for {product}', d: '{ticker} launch draws crowds across Jottonia City.', b: ['Citizens camped overnight outside stores ahead of the release of {product} from {name}.', 'One shopper described the experience as "worth every Spenn and several of my knees."'] },
  ],
  product_flop: [
    { h: '{product} flops; {name} "reviewing options"', d: 'Reviewers unimpressed by the company\'s latest release.', b: ['{name} ({ticker}) is facing an awkward week after {product} received widespread criticism.', 'A company spokesperson insisted the product was "misunderstood by people who used it."'] },
  ],
  scandal: [
    { h: 'Scandal at {name}: auditors find "creative" bookkeeping', d: 'Regulators open an inquiry; {ceo} declines to comment.', b: ['The Jottonian Securities Commission confirmed it is examining accounting practices at {name} ({ticker}).', 'Sources described a spreadsheet tab labelled "definitely not secret".'] },
    { h: '{ceo} spotted fleeing {name} HQ by jet-ski', d: 'Questions mount over the company\'s governance.', b: ['{name} ({ticker}) faced fresh questions after its chief executive was photographed leaving the harbour at speed.', 'The board said it has "full confidence" in its jet-ski policy.'] },
  ],
  contract_win: [
    { h: '{name} lands major government contract', d: 'Deal expected to boost revenue for years.', b: ['The Republic awarded {name} ({ticker}) a multi-year contract linked to {product}.', 'The Ministry of Lavish Infrastructure called the deal "a bargain at any price."'] },
  ],
  analyst_upgrade: [
    { h: 'Analysts upgrade {ticker} to "Buy Yesterday"', d: 'Penn Street research desk turns bullish on {name}.', b: ['A prominent broker raised its rating on {name}, citing momentum in {product}.', 'Analyst notes are opinions, not guarantees — even in Jottonia.'] },
  ],
  analyst_downgrade: [
    { h: 'Broker downgrades {ticker}, cites "vibes"', d: '{name} rating cut to "Hold Your Nose".', b: ['A major brokerage lowered its rating on {name}, pointing to slowing demand for {product}.', 'Analyst notes are opinions, not guarantees.'] },
  ],
  rumor: [
    { h: 'RUMOR: Whispers of {rumor} at {name}', d: 'Unconfirmed reports circulate on Penn Street. The company has not commented.', b: ['Traders are passing around unverified talk of {rumor} at {name} ({ticker}).', 'The Jottonia Times has not confirmed these reports. Rumors can be wrong.'] },
  ],
  rumor_confirmed: [
    { h: 'CONFIRMED: {name} confirms {rumor}', d: 'Earlier market chatter turns out to be true.', b: ['{name} ({ticker}) confirmed reports that first circulated as rumor earlier.', 'Much of the move may already be reflected in the share price.'] },
  ],
  rumor_denied: [
    { h: '{name} denies {rumor} reports', d: 'Company calls earlier chatter "pure fiction".', b: ['{name} ({ticker}) has formally denied rumors of {rumor}.', 'Shares moved as traders unwound earlier bets.'] },
  ],
  ipo: [
    { h: '{name} ({ticker}) lists on the Jottonia Exchange', d: 'Shares open at {price} as Penn Street welcomes a new listing.', b: ['{name} began trading today under the ticker {ticker}, opening at {price} a share.', 'CEO {ceo} rang the opening bell, promising investors "{tagline}"', 'New listings have no trading history yet. Prices can move sharply in the first days.'] },
  ],
  bankruptcy: [
    { h: '{name} ({ticker}) goes bust', d: 'The citizen-founded company is delisted; its shares are now worthless.', b: ['After its share price sank to the Exchange floor, {name} has been declared bankrupt and removed from the Jottonia Exchange.', 'Founder {ceo} was unavailable for comment. Shareholders were left holding certificates suitable for framing.'] },
  ],
  circuit_halt: [
    { h: 'Trading halted in {ticker} after sharp move', d: 'Circuit breaker pauses trading briefly.', b: ['The Jottonia Exchange paused trading in {name} ({ticker}) after a rapid price move.', 'Trading is expected to resume shortly. Orders cannot be placed during a halt.'] },
  ],
};

const PLAYER_IPO: Tpl = { h: 'Citizen {ceo} lists {name} ({ticker}) on the Exchange', d: 'A new citizen-founded company opens at {price} a share.', b: ['{ceo} has incorporated {name}, a {industry} company, and listed it on the Jottonia Exchange at {price} a share.', 'Founders hold the first block of shares. Citizen companies are small, thinly traded and can move fast — or go bust.', 'Like everything in Jottonia, the company closes when the round ends.'] };
const FOUNDER_TPL: Partial<Record<MarketEvent['kind'], Tpl>> = {
  product_launch: { h: '{name} founder unveils {product} — and it\'s a hit', d: '{ticker} jumps after a well-received announcement.', b: ['Founder {ceo} took the stage to announce {product}. Early reviews are glowing.', 'Shares of {name} rose on the news.'] },
  product_flop: { h: '{name} founder\'s big reveal falls flat', d: '{ticker} slides as {product} disappoints.', b: ['Founder {ceo} announced {product} to a room that went very quiet.', 'Shares of {name} fell as investors digested the reaction.'] },
};

const RUMOR_UP = ['a takeover bid', 'a record-breaking order', 'a secret celebrity endorsement', 'a breakthrough in {product}'];
const RUMOR_DOWN = ['a product recall', 'an accounting probe', 'the CEO\'s imminent resignation', 'delays to {product}'];

const SECTOR_TPL: Record<'sector_boom' | 'supply_disruption', Tpl[]> = {
  sector_boom: [
    { h: '{sector} stocks rally on sector-wide boom', d: 'Investors pile into the {sector} sector.', b: ['A wave of optimism swept the {sector} sector on the Jottonia Exchange.', 'Companies affected include {companies}.'] },
  ],
  supply_disruption: [
    { h: 'Supply disruption rattles {sector} sector', d: 'Shortages and shipping delays weigh on {sector} names.', b: ['A disruption at the Port of Jottonia has snarled supply chains for the {sector} sector.', 'Companies affected include {companies}.'] },
  ],
};

const MACRO_TPL: Record<string, Tpl> = {
  macro_rate_cut: { h: 'Central Bank of Jottonia cuts rates', d: 'Cheaper money lifts the broad market.', b: ['The Central Bank of Jottonia lowered its benchmark rate, citing "a general mood of wanting more yachts."', 'Rate-sensitive stocks typically react most to such moves.'] },
  macro_rate_hike: { h: 'Central Bank raises rates to cool exuberance', d: 'Markets wobble as borrowing costs climb.', b: ['The Central Bank of Jottonia raised rates, warning that "the Republic is having slightly too much fun."', 'Higher rates tend to pressure the broad market.'] },
  macro_gdp_beat: { h: 'Jottonian economy grows faster than expected', d: 'GDP figures beat forecasts.', b: ['The Ministry of Statistics reported growth ahead of expectations, driven by luxury spending.', 'Economists called the figures "suspiciously excellent."'] },
  macro_gdp_miss: { h: 'Growth slows as Jottonians tighten belts', d: 'GDP undershoots forecasts.', b: ['Economic growth came in below forecasts as citizens reportedly bought only one yacht each.', 'The broad market reacted to the softer data.'] },
  macro_tax_hike: { h: 'Senate passes surprise Luxury Tax', d: 'A new levy on yachts and moon deeds spooks the market.', b: ['The Jottonian Senate narrowly approved a tax on "excessive splendour", effective immediately.', 'Investors fear spending on superyachts and gold-plated everything could cool.'] },
  macro_gold_rush: { h: 'Gold hits record; Republic celebrates', d: 'In Gold We Trust — and today, gold trusted us back.', b: ['The price of gold reached a new high, buoying confidence across Jottonian markets.', 'The National Mint declared an unofficial holiday.'] },
};

export function articleFor(
  e: MarketEvent, seed: number, market: MarketState, config: EconomyConfig,
): NewsArticle | null {
  const id = `art_${e.id}`;
  const base = { id, tick: e.tick, at: e.at, eventKind: e.kind };
  const k = strKey(e.id);

  if (e.ticker) {
    const c = COMPANY_BY_TICKER[e.ticker];
    const tpls = COMPANY_TPL[e.kind];
    if (!tpls) return null;
    if (e.kind === 'rumor' && e.data?.citizen) {
      const tpl = RUMOR_TEMPLATES[Number(e.data.template)];
      const rumorText = fill(tpl?.text ?? 'big news', { product: pick(seed, c.products, k, 2) });
      const author = String(e.data.citizen);
      return {
        ...base, label: 'rumor', section: c.sector, tickers: [c.ticker], major: false,
        headline: `Jotter buzz: ${author} hears of ${rumorText} at ${c.name}`,
        dek: `Citizen-sourced and unverified. ${c.ticker} traders are reacting.`,
        body: [`Citizen ${author} posted on Jotter that ${c.name} (${c.ticker}) is facing ${rumorText}. The Jottonia Times has not verified the claim.`,
          'Citizen rumours move prices briefly and then fade. Trade on facts, not gossip — or at least on better gossip.'],
      };
    }
    const t = c.player && e.kind === 'ipo' ? PLAYER_IPO : c.player && e.data?.founder && FOUNDER_TPL[e.kind] ? FOUNDER_TPL[e.kind]! : pick(seed, tpls, k);
    const product = pick(seed, c.products, k, 2);
    const rumorKey = e.relatesTo ? strKey(e.relatesTo) : k;
    const up = (e.data?.direction ?? 'up') === 'up';
    const rumor = fill(pick(seed, up ? RUMOR_UP : RUMOR_DOWN, rumorKey, 3), { product: pick(seed, c.products, rumorKey, 2) });
    const v = { name: c.name, ticker: c.ticker, ceo: c.ceo, product, rumor, industry: c.industry.toLowerCase(), tagline: c.tagline.replace(/\.$/, ''), price: formatPenn(Number(e.data?.price ?? c.refPrice)) };
    const label: NewsLabel = e.kind === 'rumor' ? 'rumor' : e.kind === 'rumor_denied' ? 'denied' : e.kind === 'circuit_halt' || e.kind === 'ipo' || e.kind === 'bankruptcy' ? 'notice' : 'confirmed';
    const body = t.b.map((b) => fill(b, v));
    if (e.kind.startsWith('earnings') && typeof e.data?.eps === 'number' && typeof e.data?.expected === 'number') {
      const eps = Number(e.data.eps), exp = Number(e.data.expected);
      body.push(`Annualised earnings per share: ${formatPenn(eps)} against ${formatPenn(exp)} expected${eps < 0 ? ' — still loss-making' : ''}.`);
    }
    const big = c.tier === 'mega' || c.tier === 'large';
    return {
      ...base, label, section: c.sector,
      headline: fill(t.h, v), dek: fill(t.d, v), body, tickers: [c.ticker],
      major: big
        ? Math.abs(e.impact) >= 0.05 || e.kind === 'scandal' || e.kind.startsWith('earnings') || e.kind === 'circuit_halt' || e.kind === 'ipo'
        : Math.abs(e.impact) >= 0.09 || e.kind === 'scandal' || (!!c.player && (e.kind === 'ipo' || e.kind === 'bankruptcy' || !!e.data?.founder)),
    };
  }

  if (e.sector && (e.kind === 'sector_boom' || e.kind === 'supply_disruption')) {
    const t = pick(seed, SECTOR_TPL[e.kind], k);
    const tierRank = (x: string) => Object.keys(TIERS).indexOf(x);
    const members = listedDefs(market).filter((c) => c.sector === e.sector).sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
    const named = members.slice(0, 4).map((m) => `${m.name} (${m.ticker})`).join(', ');
    const v = { sector: SECTORS[e.sector as Sector].label, companies: members.length > 4 ? `${named} and ${members.length - 4} other listed companies` : named };
    return { ...base, label: 'confirmed', section: e.sector, headline: fill(t.h, v), dek: fill(t.d, v), body: t.b.map((b) => fill(b, v)), tickers: members.slice(0, 8).map((m) => m.ticker), major: true };
  }

  if (e.kind === 'listing_wave') {
    const count = Number(e.data?.count ?? 0);
    const tickers = String(e.data?.tickers ?? '').split(',').filter(Boolean);
    return {
      ...base, label: 'notice', section: 'markets',
      headline: `Jottonia Exchange welcomes ${count.toLocaleString('en-US')} new listings`,
      dek: 'The biggest listing day in the Republic\'s history. Every sector, every size — from mega caps to penny stocks.',
      body: [
        `${count.toLocaleString('en-US')} companies began trading today at their listing prices, across all eleven sectors of the exchange.`,
        'Smaller companies trade in thinner markets: expect wider spreads, more slippage and sharper moves. Larger companies report earnings weekly; smaller ones every four weeks.',
        'Browse them all in Robin U → Markets. New listings have no price history before today.',
      ],
      tickers: tickers.slice(0, 8), major: true,
    };
  }

  if (e.kind in MACRO_TPL) {
    const t = MACRO_TPL[e.kind];
    return { ...base, label: 'confirmed', section: 'economy', headline: t.h, dek: t.d, body: t.b, tickers: [], major: true };
  }

  if (e.kind === 'regime_change') {
    const to = String(e.data?.to);
    return {
      ...base, label: 'brief', section: 'markets',
      headline: `Market mood shifts: ${REGIME_LABEL(to as never)}`,
      dek: 'Penn Street strategists say the market has entered a new phase.',
      body: [`Trading desks across Jottonia City describe conditions as "${REGIME_LABEL(to as never).toLowerCase()}".`, 'Market phases change without warning. Diversification is the only free lunch in the Republic.'],
      tickers: [], major: false,
    };
  }

  if (e.kind === 'daily_brief') return dailyBrief(e, market, config);
  return null;
}

/** Day-over-day movers from candle history. */
export function dailyMovers(market: MarketState, config: EconomyConfig) {
  return listedDefs(market).map((c) => {
    const cm = market.companies[c.ticker];
    let base = cm.prevDayOpen;
    if (base == null) {
      const target = market.tick - config.ticksPerDay;
      const ref = [...cm.candles].reverse().find((cd) => cd.tick <= target) ?? cm.candles[0];
      base = ref ? ref.c : cm.raw[0];
    }
    return { ticker: c.ticker, name: c.name, pct: base ? cm.price / base - 1 : 0 };
  }).sort((a, b) => b.pct - a.pct);
}

function dailyBrief(e: MarketEvent, market: MarketState, config: EconomyConfig): NewsArticle {
  const movers = dailyMovers(market, config);
  const top = movers.slice(0, 3);
  const bottom = movers.slice(-3).reverse();
  const jot = movers.filter((m) => JOT12.includes(m.ticker));
  const avg = (jot.length ? jot : movers).reduce((s, m) => s + m.pct, 0) / Math.max(1, (jot.length ? jot : movers).length);
  const broad = movers.reduce((s, m) => s + m.pct, 0) / Math.max(1, movers.length);
  const advancers = movers.filter((m) => m.pct > 0).length;
  return {
    id: `art_${e.id}`, tick: e.tick, at: e.at, eventKind: 'daily_brief', label: 'brief', section: 'markets',
    headline: `Daily Market Brief: the Jot-12 ${avg >= 0 ? 'gains' : 'slips'} ${formatPct(Math.abs(avg), 1, false)}`,
    dek: `Mood: ${REGIME_LABEL(market.regime)}. Leaders: ${top.map((m) => m.ticker).join(', ')}.`,
    body: [
      `Best performers over the last market day: ${top.map((m) => `${m.name} (${formatPct(m.pct, 1)})`).join('; ')}.`,
      `Laggards: ${bottom.map((m) => `${m.name} (${formatPct(m.pct, 1)})`).join('; ')}.`,
      `Across all ${movers.length.toLocaleString('en-US')} listed companies the average move was ${formatPct(broad, 1)}, with ${advancers.toLocaleString('en-US')} advancing and ${(movers.length - advancers).toLocaleString('en-US')} declining.`,
      'Past performance is not a forecast. Even here.',
    ],
    tickers: [...top, ...bottom].map((m) => m.ticker),
    major: false,
  };
}
