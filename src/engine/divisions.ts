/**
 * Divisions (retention pack). Each round every citizen competes in a division of up to 30 citizens
 * of similar standing. The top of each division is promoted for next round, the bottom relegated.
 * Purely competitive: divisions never change starting capital or anything money-related.
 */
export const DIVISIONS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Jottonia Elite'] as const;
export const DIVISION_SIZE = 30;
export const TOP_TIER = DIVISIONS.length - 1;

export const divisionName = (tier: number) => DIVISIONS[Math.max(0, Math.min(TOP_TIER, tier))];

/** Promotion and relegation places for a division of `size` citizens. */
export function divisionZones(size: number): { promote: number; relegate: number } {
  if (size < 2) return { promote: 0, relegate: 0 };
  const band = Math.min(5, Math.ceil(size * 0.2));
  return { promote: band, relegate: size >= 6 ? band : 0 };
}

export type DivisionOutcome = 'promoted' | 'relegated' | 'stayed';

/** Next round's tier. Inactive citizens (no trades, no possessions) slip one tier so active players hold the places. */
export function divisionOutcome(tier: number, rank: number, size: number, active: boolean): { tier: number; outcome: DivisionOutcome } {
  const z = divisionZones(size);
  if (!active) return tier > 0 ? { tier: tier - 1, outcome: 'relegated' } : { tier, outcome: 'stayed' };
  if (rank <= z.promote && tier < TOP_TIER) return { tier: tier + 1, outcome: 'promoted' };
  if (z.relegate && rank > size - z.relegate && tier > 0) return { tier: tier - 1, outcome: 'relegated' };
  return { tier, outcome: 'stayed' };
}

/**
 * Rank-change alert text, or null when the change isn't worth a notification.
 * Only climbs, losing #1, and crossing into/out of the promotion or relegation zone are announced.
 */
export function rankAlert(prev: number, next: number, size: number, passed?: string, overtakenBy?: string): { title: string; body: string } | null {
  if (prev === next || prev < 1 || next < 1) return null;
  const z = divisionZones(size);
  const inPromo = (r: number) => z.promote > 0 && r <= z.promote;
  const inReleg = (r: number) => z.relegate > 0 && r > size - z.relegate;
  if (next < prev) {
    if (next === 1) return { title: 'You\'re #1 in your division', body: passed ? `You overtook ${passed}. Hold it to the end of the round.` : 'Hold it to the end of the round.' };
    if (inPromo(next) && !inPromo(prev)) return { title: `Promotion zone: you\'re #${next}`, body: 'Finish here and you move up a division next round.' };
    if (inReleg(prev) && !inReleg(next)) return { title: `Out of the relegation zone (#${next})`, body: passed ? `You passed ${passed}.` : 'Keep climbing.' };
    if (prev - next >= 1 && next <= 10) return { title: `You climbed to #${next}`, body: passed ? `You passed ${passed}.` : `Up from #${prev}.` };
    return null;
  }
  if (prev === 1) return { title: 'You lost the #1 spot', body: overtakenBy ? `${overtakenBy} is now leading your division.` : `You're now #${next}.` };
  if (inPromo(prev) && !inPromo(next)) return { title: `Out of the promotion zone (#${next})`, body: overtakenBy ? `${overtakenBy} moved ahead of you.` : 'Climb back before the round ends.' };
  if (inReleg(next) && !inReleg(prev)) return { title: `Relegation zone: you\'re #${next}`, body: 'Climb out before the round ends to keep your division.' };
  return null;
}
