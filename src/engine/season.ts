import type { EconomyConfig } from './config';
import type { SeasonInfo } from './types';

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
    });
    fmtCache.set(tz, f);
  }
  return f;
}
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export interface ZonedParts { y: number; m: number; d: number; h: number; mi: number; s: number; weekday: number }

export function zonedParts(ms: number, tz: string): ZonedParts {
  const parts: Record<string, string> = {};
  for (const p of fmt(tz).formatToParts(new Date(ms))) parts[p.type] = p.value;
  return {
    y: +parts.year, m: +parts.month, d: +parts.day, h: +parts.hour % 24, mi: +parts.minute, s: +parts.second,
    weekday: WD[parts.weekday],
  };
}

/** Offset (ms) of `tz` from UTC at instant `ms`. */
export function tzOffsetMs(ms: number, tz: string): number {
  const p = zonedParts(ms, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return asUtc - (ms - (((ms % 1000) + 1000) % 1000));
}

/** Convert a wall-clock time in `tz` to a UTC instant (handles DST transitions). */
export function zonedToUtc(y: number, m: number, d: number, h: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, h);
  const off1 = tzOffsetMs(guess, tz);
  let t = guess - off1;
  const off2 = tzOffsetMs(t, tz);
  if (off2 !== off1) t = guess - off2;
  return t;
}

function addDays(y: number, m: number, d: number, days: number) {
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The competition week containing `nowMs`. Boundaries are the configured weekday/hour in the
 * configured time zone, stored as UTC instants.
 */
type SeasonCfg = Pick<EconomyConfig, 'seasonTimeZone' | 'seasonResetWeekday' | 'seasonResetHour'> & { seasonLength?: 'month' | 'week' };

/**
 * The competition round containing `nowMs`. Monthly rounds (default, A-015) run from the 1st of the month at
 * seasonResetHour in seasonTimeZone (America/Los_Angeles) to the 1st of the next month; ids look like "R2027-01".
 * Weekly rounds (legacy) end on seasonResetWeekday. Boundaries are stored as UTC instants and are DST-safe.
 */
export function seasonFor(nowMs: number, cfg: SeasonCfg): SeasonInfo {
  const tz = cfg.seasonTimeZone;
  const p = zonedParts(nowMs, tz);
  if ((cfg.seasonLength ?? 'month') === 'month') {
    let y = p.y, m = p.m;
    let startMs = zonedToUtc(y, m, 1, cfg.seasonResetHour, tz);
    if (startMs > nowMs) { m -= 1; if (m === 0) { m = 12; y -= 1; } startMs = zonedToUtc(y, m, 1, cfg.seasonResetHour, tz); }
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    return { id: `R${y}-${pad(m)}`, startMs, endMs: zonedToUtc(ny, nm, 1, cfg.seasonResetHour, tz) };
  }
  let back = (p.weekday - cfg.seasonResetWeekday + 7) % 7;
  let start = addDays(p.y, p.m, p.d, -back);
  let startMs = zonedToUtc(start.y, start.m, start.d, cfg.seasonResetHour, tz);
  if (startMs > nowMs) {
    back += 7;
    start = addDays(p.y, p.m, p.d, -back);
    startMs = zonedToUtc(start.y, start.m, start.d, cfg.seasonResetHour, tz);
  }
  const end = addDays(start.y, start.m, start.d, 7);
  const endMs = zonedToUtc(end.y, end.m, end.d, cfg.seasonResetHour, tz);
  return { id: `S${start.y}-${pad(start.m)}-${pad(start.d)}`, startMs, endMs };
}

/** Player-facing round name, e.g. "December 2026" — the month in which the round ends (handles the extended first round). */
export function roundLabel(season: Pick<SeasonInfo, 'endMs'>, tz = 'America/Los_Angeles'): string {
  return new Date(season.endMs - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: tz });
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '0m';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}
