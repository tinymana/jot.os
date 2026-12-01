import { advance, createGame, registerCitizen, type GameState } from '../index';

/** Saturday 28 Nov 2026 12:00 UTC — mid-season, well clear of the cutoff. */
export const T0 = Date.UTC(2026, 10, 25, 20);

export function newGame(seed = 7, now = T0, warmupTicks = 600): GameState {
  return createGame(seed, now, { warmupTicks });
}

export function withCitizen(seed = 7, now = T0): GameState {
  const g = newGame(seed, now);
  registerCitizen(g, { displayName: 'Ada Test', avatar: { glyph: 'crown', color: '#d4af37' } }, now);
  return g;
}

export function tickOnce(g: GameState) {
  advance(g, g.market.lastTickAt + g.config.tickMs);
}

export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
