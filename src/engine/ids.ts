import type { GameState } from './types';

export function nextId(state: GameState, prefix: string): string {
  state.idSeq += 1;
  return `${prefix}_${state.idSeq.toString(36)}`;
}

const IDEMPOTENCY_CAP = 300;

export function rememberResult(state: GameState, key: string, at: number, result: unknown) {
  state.idempotency[key] = { at, result };
  const keys = Object.keys(state.idempotency);
  if (keys.length > IDEMPOTENCY_CAP) {
    keys.sort((a, b) => state.idempotency[a].at - state.idempotency[b].at);
    for (const k of keys.slice(0, keys.length - IDEMPOTENCY_CAP)) delete state.idempotency[k];
  }
}
