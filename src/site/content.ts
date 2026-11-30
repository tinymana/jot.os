/** Website content. Edit freely — features, roadmap and FAQ live here; dev notes live in /devlog/*.md. */

export type Status = 'live' | 'building' | 'planned' | 'idea';

export const FEATURES: { title: string; body: string; icon: string; status: Status }[] = [
  { title: 'The phone is the game', body: 'JotOS is a complete fictional smartphone — home screen, widgets, notifications, app switching — built for portrait play on any device.', icon: 'id', status: 'live' },
  { title: 'Robin U trading', body: 'Research 12 satirical companies, read the chart, preview your order and trade on a living market that keeps moving while you are away.', icon: 'chart', status: 'live' },
  { title: 'News that moves markets', body: 'The Jottonia Times reports earnings, scandals, launches and rumors from the same timeline that drives prices.', icon: 'news', status: 'live' },
  { title: 'Buy ridiculous things', body: 'Gold chains, superyachts, private islands and a deed to the Moon. Fame or fortune — you rarely get both.', icon: 'bag', status: 'live' },
  { title: 'Weekly seasons', body: 'Every Sunday at midnight (Los Angeles time) the week is archived, trophies are awarded and everyone starts equal again.', icon: 'calendar', status: 'live' },
  { title: 'Rich List & Hall of Fame', body: 'Rank by net worth, return and fame. Lifetime achievements and titles persist forever.', icon: 'trophy', status: 'live' },
  { title: 'Online multiplayer', body: 'Real citizens in one shared market. Sign in with your email; every trade runs on the Republic’s servers.', icon: 'globe', status: 'live' },
  { title: 'Friend leagues', body: 'Start a private league, share the invite code and race your friends in the shared market.', icon: 'people', status: 'live' },
  { title: "Jotheby's, Jot Motors, Jotbnb", body: 'Auctions, cars and real estate — once the core economy is proven stable.', icon: 'crown', status: 'idea' },
];

export const ROADMAP: { phase: string; title: string; status: Status; items: string[] }[] = [
  { phase: 'Phase 0', title: 'Foundations', status: 'live', items: ['Game bible & design docs', 'Economy model & assumptions', 'Architecture & schema proposal'] },
  { phase: 'Phase 1', title: 'Local vertical slice', status: 'live', items: ['JotOS shell', 'Robin U, Bank, Times, Jotazon, Rich List, Citizen ID', 'Seeded market & ledger', 'Weekly reset'] },
  { phase: 'Phase 2', title: 'Online Republic', status: 'live', items: ['Email sign-in', 'Authoritative server ledger', 'Market ticks every minute', 'Real citizens, one market'] },
  { phase: 'Phase 3', title: 'Balance & polish', status: 'building', items: ['24 companies & 40 goods (more coming)', 'Friend leagues ✓', 'Price alerts ✓', 'Balance pass ✓', 'Hardening'] },
  { phase: 'Phase 4', title: 'The wider Republic', status: 'idea', items: ['Auctions', 'Property & vehicles', 'Moderated social apps'] },
];

export const FAQ: { q: string; a: string }[] = [
  { q: 'Is this real money?', a: 'No. Penn is entirely fictional. There is no cash-out, no real-money purchase of currency and no wagering. Nothing in JotOS is investment advice.' },
  { q: 'Can I play right now?', a: 'Yes. Tap Become a Citizen and sign in with your email to join the online season with real citizens. There is also an offline demo with simulated rivals that keeps everything on your device.' },
  { q: 'When does the week reset?', a: 'Proposed: Sunday 00:00 America/Los_Angeles. The game shows the exact countdown in your local time.' },
  { q: 'Do I have to stay online to earn?', a: 'No. Markets and news keep moving while you are away; a two-minute check-in is a perfectly good way to play.' },
  { q: 'Who makes JotOS?', a: 'Tiny Mana Studios. All names and branding are provisional.' },
];
