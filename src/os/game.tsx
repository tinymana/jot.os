import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { advance, createGame, deserialize, serialize, type GameState } from '../engine';

/**
 * LOCAL DEMO persistence + clock. The real game will run the same engine server-side (Phase 2);
 * here the browser is the "server", so this mode is clearly labelled noncompetitive.
 */
const STORAGE_KEY = 'jotos.local.v1';

function safeGet(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* storage unavailable: play continues in memory */ } }
function safeRemove(key: string) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

function randomSeed(): number {
  try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Date.now() % 2 ** 31) ^ 0x5bd1e995; }
}

function boot(): GameState {
  const saved = safeGet(STORAGE_KEY);
  const restored = saved ? deserialize(saved) : null;
  const state = restored ?? createGame(randomSeed(), Date.now());
  advance(state, Date.now()); // offline catch-up
  return state;
}

interface GameCtx {
  state: GameState;
  version: number;
  now: number;
  /** Run an engine action with the current time, then re-render and persist. */
  act: <T>(fn: (s: GameState, now: number) => T) => T;
  reset: () => void;
}

const Ctx = createContext<GameCtx | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const ref = useRef<GameState>(null as unknown as GameState);
  if (!ref.current) ref.current = boot();
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(Date.now());
  const saveTimer = useRef<number | undefined>(undefined);

  const persist = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => safeSet(STORAGE_KEY, serialize(ref.current)), 250);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      const r = advance(ref.current, t);
      if (r.ticks || r.rollovers) { setVersion((v) => v + 1); persist(); }
    }, 1000);
    const onHide = () => safeSet(STORAGE_KEY, serialize(ref.current));
    window.addEventListener('pagehide', onHide);
    return () => { window.clearInterval(id); window.removeEventListener('pagehide', onHide); };
  }, [persist]);

  const act = useCallback(<T,>(fn: (s: GameState, now: number) => T): T => {
    const t = Date.now();
    advance(ref.current, t);
    const out = fn(ref.current, t);
    setVersion((v) => v + 1);
    persist();
    return out;
  }, [persist]);

  const reset = useCallback(() => {
    safeRemove(STORAGE_KEY);
    ref.current = createGame(randomSeed(), Date.now());
    setVersion((v) => v + 1);
  }, []);

  const value = useMemo(() => ({ state: ref.current, version, now, act, reset }), [version, now, act, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame(): GameCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useGame outside GameProvider');
  return c;
}

/** Per-device UI preferences that exist before a citizen does. */
export const prefs = {
  get<T>(key: string, fallback: T): T {
    const raw = safeGet(`jotos.pref.${key}`);
    if (raw === null) return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  },
  set(key: string, v: unknown) { safeSet(`jotos.pref.${key}`, JSON.stringify(v)); },
};

export function idemKey(prefix: string) {
  try { return `${prefix}-${crypto.randomUUID()}`; } catch { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
}
