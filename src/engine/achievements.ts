/** Lifetime achievements: persist across seasons, cosmetic only, never grant money. */
export interface AchievementDef { id: string; name: string; description: string; title?: string; icon: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'citizen', name: 'Naturalised', description: 'Received your Citizen ID.', icon: 'id' },
  { id: 'first_trade', name: 'Opening Bell', description: 'Placed your first trade on Robin U.', title: 'Trader', icon: 'chart' },
  { id: 'reader', name: 'Well Informed', description: 'Read 5 Jottonia Times stories.', title: 'Insider-ish', icon: 'news' },
  { id: 'first_bling', name: 'Bling Initiate', description: 'Bought your first item on Jotazon.', title: 'Shopper', icon: 'bag' },
  { id: 'gold_chain', name: 'Gold Standard', description: 'Wore a 24-Karat Gold Chain.', title: 'Golden', icon: 'chain' },
  { id: 'dividend', name: 'Passive Aggressive', description: 'Collected a dividend.', icon: 'coin' },
  { id: 'somebody', name: 'Somebody', description: 'Reached 100 fame in a season.', title: 'Somebody', icon: 'star' },
  { id: 'up10', name: 'Double Digits', description: 'Grew net worth 10% in a single season.', title: 'Mogul', icon: 'trend' },
  { id: 'season_done', name: 'Season Veteran', description: 'Completed a competition week.', title: 'Veteran', icon: 'calendar' },
  { id: 'champion', name: 'Weekly Champion', description: 'Finished a season #1 in net worth.', title: 'Champion', icon: 'trophy' },
];

export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
